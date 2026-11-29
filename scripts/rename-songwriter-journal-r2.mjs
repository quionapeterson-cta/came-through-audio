#!/usr/bin/env node
/**
 * Move the Songwriter Journal art in Cloudflare R2 to its clean names.
 *
 *   CLOUDFLARE_API_TOKEN=... node scripts/rename-songwriter-journal-r2.mjs --dry-run
 *   CLOUDFLARE_API_TOKEN=... node scripts/rename-songwriter-journal-r2.mjs
 *
 * The founder dropped 21 files in the bucket's `songwriter journal/` folder. They hold 17 pictures — five `IMG_*`
 * WebPs are the same art as five `cta_*.png` masters — and every one is now a 512 × 512 transparent WebP under
 * `public/art/journal/`. This script puts those 17 in the bucket at `art/journal/<slug>.webp`, the key that mirrors the
 * repo, and only then deletes the 21 files they came from, so the folder stops carrying iPhone and download names.
 *
 * The 17 are journal stickers, not badges: nothing in the app awards them. They sit in the playful icon tree because
 * that is where the founder keeps them, not because a badge shelf can earn one.
 *
 * What it checks, in order:
 *
 *   1. Reads the 17 local WebPs and their MD5s, and refuses to run unless they are exactly the set below.
 *   2. Lists `songwriter journal/` and refuses to run if the folder holds any file this script does not name, or if a
 *      named file no longer holds the bytes that were converted (the ETag is the MD5). Nothing is deleted on a guess.
 *   3. Uploads each new key, then lists `icons/playful/songwriter journal/` again and checks every upload holds the same bytes.
 *   4. Only then deletes the old keys and the empty `songwriter journal` folder marker.
 *   5. Lists both folders a last time and fails unless `songwriter journal` is gone and `icons/playful/songwriter journal/` holds the 17.
 *
 * `--dry-run` prints the plan and writes nothing. Object requests are signed for R2's S3-compatible endpoint, because
 * Cloudflare rejects the ordinary R2 API token on the REST API with HTTP 403; an R2 API token already carries S3
 * credentials (its token id is the Access Key ID, the SHA-256 of its value is the Secret Access Key). The token is read
 * from CLOUDFLARE_API_TOKEN and is never printed, logged or written to a file.
 */

import { createHash, createHmac } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const API = "https://api.cloudflare.com/client/v4";
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "30954c45d89a84c4345bef619973ffee";
const BUCKET = process.env.R2_BUCKET || "came-through-audio-badges";
const OLD_PREFIX = (process.env.R2_OLD_PREFIX || "songwriter journal").replace(/\/+$/, "");
const NEW_PREFIX = (process.env.R2_NEW_PREFIX || "icons/playful/songwriter journal").replace(
  /\/+$/,
  "",
);
const LOCAL_DIR = path.join("public", "icons", "playful", "songwriter journal");
const DRY_RUN = process.argv.includes("--dry-run");
const TOKEN = (process.env.CLOUDFLARE_API_TOKEN || "").trim();

/**
 * Every file in the old folder, its MD5 in the bucket today, and the sticker it became. A file whose bytes no longer
 * match is not deleted: that means the picture was replaced after it was converted, and a person has to look.
 */
const MOVES = [
  { old: "IMG_2151.webp", md5: "53333afe1419f44fd57c8c38959cb9ab", slug: "royalty-health" },
  { old: "IMG_2152.webp", md5: "ccc124c957c433dea59002ad122bb5d3", slug: "agreement-signed" },
  { old: "IMG_2153.webp", md5: "3ac25debfcae10a9339c511e601d9ece", slug: "splits-verified" },
  { old: "IMG_2154.webp", md5: "8cfdf52db6c27eae7471aab9b95686bb", slug: "crowned-soundproof" },
  { old: "IMG_2155.webp", md5: "19b314b57bfee97aff51a1835bb07ee1", slug: "first-draft" },
  {
    old: "crowned_writer_transparent_512.png",
    md5: "61ef941ae479b64b790ceedb73bc9a29",
    slug: "crowned-writer",
  },
  {
    old: "cta_01_first_draft_transparent_512x512.png",
    md5: "f5174fd6331e00dc2ad5e8cd51d66e80",
    slug: "first-draft",
  },
  {
    old: "cta_02_lyrics_embedded_transparent_512x512.png",
    md5: "732fb343c9af373be8b2a2405397c6d5",
    slug: "lyrics-embedded",
  },
  {
    old: "cta_03_splits_verified_transparent_512x512.png",
    md5: "6f66c66cc9ee2c1f8e342de4ed0d1375",
    slug: "splits-verified",
  },
  {
    old: "cta_04_agreement_signed_transparent_512x512.png",
    md5: "7e0f2418958c559295510c178aea4f24",
    slug: "agreement-signed",
  },
  {
    old: "cta_05_royalty_health_transparent_512x512.png",
    md5: "1bce6fef1dcc46bf61a3d04a93daff4c",
    slug: "royalty-health",
  },
  {
    old: "image_20261129_104227_1_512.webp",
    md5: "d386df95d00ea4cf0c41e06f4193e812",
    slug: "two-songs-one-day",
  },
  {
    old: "image_20261129_104227_512.webp",
    md5: "c61394518efcf12812b637c567093e7a",
    slug: "on-schedule",
  },
  {
    old: "image_20261129_104231_512.webp",
    md5: "86c1cbe185b89c426acadd0d293f77c3",
    slug: "offer-accepted",
  },
  {
    old: "image_20261129_104232_512.webp",
    md5: "bc292957340297c8ca9390c7886bfa6f",
    slug: "invited-the-team",
  },
  {
    old: "image_20261129_104234_512.webp",
    md5: "dfd83a7f411e542f71e48e2b7b082dfc",
    slug: "finished-a-song",
  },
  {
    old: "image_20261129_104433_512.webp",
    md5: "860a54f344eb1e3477005a149318ec77",
    slug: "from-the-heart",
  },
  {
    old: "image_20261129_104434_1_512.webp",
    md5: "b6dd86c1bd1c25decac1ca280cd29339",
    slug: "platinum-pen",
  },
  {
    old: "image_20261129_104434_2_512.webp",
    md5: "de4378b14c2ee9279637e430b1673bf4",
    slug: "i-soar-the-highest",
  },
  {
    old: "image_20261129_104434_512.webp",
    md5: "83c1af4060f40b275a5ea769a3f686a3",
    slug: "hit-maker",
  },
  {
    old: "image_20261129_104439_512.webp",
    md5: "4e33a6a5c50c97c6083bd3d746e31e49",
    slug: "lyric-fire",
  },
];

const S3_HOST = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
const S3_REGION = "auto";
const EMPTY = Buffer.alloc(0);
const TOKEN_HINT =
  `It needs an R2 API token with Object Read & Write (scoped to ${BUCKET}) or Admin Read & Write,\n` +
  `saved as CLOUDFLARE_API_TOKEN (never in a file that git tracks).`;

let credentials = null;

function bail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

const sha256 = (payload) => createHash("sha256").update(payload).digest("hex");
const hmac = (key, payload) => createHmac("sha256", key).update(payload).digest();
const md5 = (bytes) => createHash("md5").update(bytes).digest("hex");

/** RFC 3986 escaping, which SigV4 requires on both sides of a signature. */
function escapeComponent(value) {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => `%${character.codePointAt(0).toString(16).toUpperCase()}`,
  );
}

const encodeKey = (key) => key.split("/").map(escapeComponent).join("/");

function decodeXml(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

const etagOf = (object) =>
  String(object.etag || "")
    .replace(/^"|"$/g, "")
    .toLowerCase();
const nameOf = (key) => key.split("/").pop();
/** A folder created through the dashboard arrives as a zero-byte object named `prefix/`, sometimes as `prefix`. */
const isFolderMarker = (key, prefix) => key === prefix || key === `${prefix}/`;

async function resolveCredentials() {
  let payload = null;
  let response;
  try {
    response = await fetch(`${API}/accounts/${ACCOUNT_ID}/tokens/verify`, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
  } catch (error) {
    bail(`Cloudflare could not be reached: ${error.message}\n\nNothing was changed.`);
  }
  const text = await response.text();
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  const id = payload?.result?.id;
  if (!response.ok || !id) {
    const why =
      payload?.errors?.map((error) => `${error.code}: ${error.message}`).join("; ") ||
      text.slice(0, 200) ||
      response.statusText;
    bail(
      `CLOUDFLARE_API_TOKEN is not a usable Cloudflare API token for account ${ACCOUNT_ID}.\n` +
        `Cloudflare said: HTTP ${response.status} — ${why}\n\n${TOKEN_HINT}\n\nNothing was changed.`,
    );
  }
  credentials = { accessKeyId: String(id), secretAccessKey: sha256(TOKEN) };
}

/** One signed S3 request against the bucket. Credentials live in memory only. */
async function s3(method, key, { query = {}, body, contentType } = {}) {
  const payload = body ? Buffer.from(body) : EMPTY;
  const payloadHash = sha256(payload);
  const canonicalUri = key === null ? `/${BUCKET}` : `/${BUCKET}/${encodeKey(key)}`;
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((name) => `${escapeComponent(name)}=${escapeComponent(query[name])}`)
    .join("&");
  const amzDate = new Date()
    .toISOString()
    .replace(/[:-]/g, "")
    .replace(/\.\d{3}/, "");
  const dateStamp = amzDate.slice(0, 8);
  const headers = {
    host: S3_HOST,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  const signedHeaders = Object.keys(headers).sort().join(";");
  const canonicalHeaders = Object.keys(headers)
    .sort()
    .map((name) => `${name}:${headers[name]}\n`)
    .join("");
  const scope = `${dateStamp}/${S3_REGION}/s3/aws4_request`;
  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
  let signingKey = Buffer.from(`AWS4${credentials.secretAccessKey}`, "utf8");
  for (const part of [dateStamp, S3_REGION, "s3", "aws4_request"])
    signingKey = hmac(signingKey, part);
  const signature = createHmac("sha256", signingKey).update(stringToSign).digest("hex");
  const authorization =
    `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const url = `https://${S3_HOST}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ""}`;
  const response = await fetch(url, {
    method,
    headers: {
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      authorization,
      ...(contentType ? { "Content-Type": contentType } : {}),
    },
    body: body ? payload : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    const why =
      response.status === 401 || response.status === 403
        ? `the token was refused for this bucket (${text.slice(0, 200) || "AccessDenied"}).\n${TOKEN_HINT}`
        : text.slice(0, 300) || response.statusText;
    throw new Error(
      `${method} ${key === null ? `${NEW_PREFIX}/` : nameOf(key)} — HTTP ${response.status} — ${why}`,
    );
  }
  return { text, headers: response.headers };
}

/** Every object under a prefix, or under the bare prefix itself when it is a folder marker. */
async function listObjects(prefix) {
  const objects = [];
  let cursor = null;
  for (let page = 0; page < 50; page += 1) {
    const query = { "list-type": "2", "max-keys": "1000", prefix };
    if (cursor) query["continuation-token"] = cursor;
    const { text } = await s3("GET", null, { query });
    for (const block of text.split("<Contents>").slice(1)) {
      const key = /<Key>([\s\S]*?)<\/Key>/.exec(block)?.[1];
      if (!key) continue;
      const etag = (/<ETag>&quot;([^&<]+)&quot;<\/ETag>/.exec(block) ||
        /<ETag>"([^"]+)"<\/ETag>/.exec(block) ||
        [])[1];
      const size = Number(/<Size>(\d+)<\/Size>/.exec(block)?.[1] ?? NaN);
      objects.push({ key: decodeXml(key), etag: etag || "", size });
    }
    cursor = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(text)?.[1] || null;
    if (!cursor) break;
  }
  return objects;
}

async function readLocalFiles() {
  let entries;
  try {
    entries = await readdir(LOCAL_DIR);
  } catch {
    bail(`Cannot read ${LOCAL_DIR}. Run this from the repo root. Nothing was changed.`);
  }
  const files = new Map();
  for (const name of entries.filter((n) => n.toLowerCase().endsWith(".webp")).sort()) {
    const bytes = await readFile(path.join(LOCAL_DIR, name));
    files.set(name, { name, md5: md5(bytes), bytes });
  }
  const wanted = [...new Set(MOVES.map((move) => `${move.slug}.webp`))].sort();
  const found = [...files.keys()].sort();
  if (wanted.join("|") !== found.join("|")) {
    bail(
      `The local set does not match this script.\n` +
        `  expected: ${wanted.join(", ")}\n` +
        `  found:    ${found.join(", ") || "(none)"}\n` +
        `Nothing was changed.`,
    );
  }
  return MOVES.map((move) => ({
    ...move,
    oldKey: `${OLD_PREFIX}/${move.old}`,
    newKey: `${NEW_PREFIX}/${move.slug}.webp`,
    file: files.get(`${move.slug}.webp`),
  }));
}

async function main() {
  if (!TOKEN) {
    bail(
      `CLOUDFLARE_API_TOKEN is not set.\n\n` +
        `Save the token under Settings → Project settings → Secrets (never in a file or in chat),\n` +
        `then run this from the repo root:\n\n  bun run r2:journal-stickers\n`,
    );
  }

  await resolveCredentials();
  const moves = await readLocalFiles();
  const oldObjects = await listObjects(OLD_PREFIX);
  const newObjects = await listObjects(`${NEW_PREFIX}/`);

  console.log(`Bucket:  ${BUCKET}`);
  console.log(
    `From:    ${OLD_PREFIX}/  (${oldObjects.length} object${oldObjects.length === 1 ? "" : "s"})`,
  );
  console.log(
    `To:      ${NEW_PREFIX}/  (${newObjects.length} object${newObjects.length === 1 ? "" : "s"})`,
  );

  // Nothing is touched unless the old folder holds exactly the files that were converted, with the same bytes.
  const already = new Map(newObjects.map((object) => [object.key, object]));
  const wanted = new Set(moves.map((move) => move.oldKey));
  const problems = [];
  const strays = oldObjects
    .filter((object) => !isFolderMarker(object.key, OLD_PREFIX) && !wanted.has(object.key))
    .map((object) => object.key);
  if (strays.length) {
    problems.push(`The old folder holds files this script does not name: ${strays.join(", ")}`);
  }
  for (const move of moves) {
    const current = oldObjects.find((object) => object.key === move.oldKey);
    if (!current) {
      problems.push(`${move.old} is not in ${OLD_PREFIX}/ any more.`);
      continue;
    }
    if (etagOf(current) !== move.md5) {
      problems.push(
        `${move.old} no longer holds the bytes that were converted (${etagOf(current)}), so it is not deleted.`,
      );
    }
    const there = already.get(move.newKey);
    if (there && etagOf(there) !== move.file.md5) {
      problems.push(`${NEW_PREFIX}/${move.slug}.webp already exists with different bytes.`);
    }
  }
  if (newObjects.length && !problems.length) {
    const expected = new Set(moves.map((move) => move.newKey));
    const extra = newObjects
      .filter((object) => !isFolderMarker(object.key, NEW_PREFIX) && !expected.has(object.key))
      .map((object) => object.key);
    if (extra.length) problems.push(`${NEW_PREFIX}/ holds other files: ${extra.join(", ")}`);
  }

  if (problems.length) bail(`Nothing was changed.\n\n  - ${problems.join("\n  - ")}`);

  for (const move of moves) {
    console.log(
      `  ${move.old.padEnd(44)} → ${nameOf(move.newKey)}` +
        (already.has(move.newKey) ? "  (already in place)" : ""),
    );
  }

  if (DRY_RUN) {
    console.log(`\n--dry-run: nothing was written.`);
    return;
  }

  const uploads = moves.filter((move) => !already.has(move.newKey));
  for (const move of uploads) {
    await s3("PUT", move.newKey, { body: move.file.bytes, contentType: "image/webp" });
    console.log(`  uploaded  ${nameOf(move.newKey)}`);
  }

  // Old files are only deleted once the new keys are listed with the same bytes.
  const afterUpload = await listObjects(`${NEW_PREFIX}/`);
  const missing = moves.filter(
    (move) =>
      !afterUpload.some((object) => object.key === move.newKey && etagOf(object) === move.file.md5),
  );
  if (missing.length) {
    bail(
      `The upload could not be verified for ${missing.map((move) => nameOf(move.newKey)).join(", ")}.\n` +
        `Nothing was deleted. Re-run to finish the move.`,
    );
  }
  console.log(`  verified  all ${moves.length} keys hold the same bytes`);

  for (const move of moves) {
    await s3("DELETE", move.oldKey);
    console.log(`  deleted   ${move.old}`);
  }
  // The empty object the folder itself was created as, so the old folder really disappears.
  for (const marker of [OLD_PREFIX, `${OLD_PREFIX}/`]) {
    if (!oldObjects.some((object) => object.key === marker)) continue;
    await s3("DELETE", marker);
    console.log(`  deleted   ${marker} (folder marker)`);
  }

  const oldAfter = await listObjects(OLD_PREFIX);
  const newAfter = await listObjects(`${NEW_PREFIX}/`);
  const expectedKeys = moves.map((move) => move.newKey).sort();
  const presentKeys = newAfter
    .filter((object) => !isFolderMarker(object.key, NEW_PREFIX))
    .map((object) => object.key)
    .sort();

  console.log(
    `\n${NEW_PREFIX}/ now holds ${newAfter.length} object${newAfter.length === 1 ? "" : "s"}:`,
  );
  for (const object of [...newAfter].sort((a, b) => a.key.localeCompare(b.key))) {
    console.log(`  ${nameOf(object.key).padEnd(26)} ${String(object.size).padStart(7)} bytes`);
  }

  if (oldAfter.length) {
    bail(
      `${OLD_PREFIX} still holds ${oldAfter.length} object${oldAfter.length === 1 ? "" : "s"}: ` +
        oldAfter.map((object) => object.key).join(", "),
    );
  }
  if (expectedKeys.join("|") !== presentKeys.join("|")) {
    bail(
      `${NEW_PREFIX}/ is not the expected set.\n  expected: ${expectedKeys.map(nameOf).join(", ")}\n` +
        `  found:    ${presentKeys.map(nameOf).join(", ") || "(none)"}`,
    );
  }

  console.log(`\n✔ 17 journal stickers in ${NEW_PREFIX}/, and ${OLD_PREFIX}/ is gone.`);
}

main().catch((error) => bail(error.message));
