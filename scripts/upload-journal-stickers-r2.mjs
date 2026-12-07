#!/usr/bin/env node
/**
 * Put every Songwriter Journal sticker in one bucket folder, `journal stickers`, under its final name.
 *
 *   CLOUDFLARE_API_TOKEN=... node scripts/upload-journal-stickers-r2.mjs --dry-run
 *   CLOUDFLARE_API_TOKEN=... node scripts/upload-journal-stickers-r2.mjs
 *
 * The founder dropped 129 files in the bucket across `songwriter journal/` (two drops) and had one older folder,
 * `icons/playful/songwriter journal/`. They hold 123 pictures: duplicates were dropped, and every picture was renamed to
 * what it actually shows, because several of the dropped filenames described a different object than the art (`03_iced_private_jet_airplane.webp`
 * held headphones, `02_floating_gold_crown.webp` held a money bag). The clean set is in `public/journal stickers/`, one
 * 512 × 512 transparent WebP under 120 KB per picture, and `src/lib/journal-stickers.ts` lists them.
 *
 * This script makes the bucket match that one folder: it uploads each sticker to `journal stickers/<slug>.webp`, verifies
 * every key holds the bytes it sent, and only then deletes the two older folders, so all the art lives in one place and
 * nothing is served from a stale copy.
 *
 * It is not a badge upload and it awards nothing: the journal stickers are listed in `src/lib/journal-stickers.ts` and
 * nothing in the app earns one. Only the founder runs this, with her own token, exactly like the other art scripts.
 *
 * What it checks, in order:
 *
 *   1. Reads every local WebP and its MD5, and refuses to run unless each one is a 512 × 512 WebP under 120 KB.
 *   2. Lists `journal stickers/`, plus the two old folders, and prints exactly what it will upload, replace and delete.
 *   3. Uploads only the keys that are missing or hold different bytes, then lists again and fails unless every key holds
 *      the bytes it sent (the ETag is the MD5). Nothing is deleted before that passes.
 *   4. Deletes `songwriter journal/` and `icons/playful/songwriter journal/`, the folders it just replaced, so nothing
 *      is left holding an older name or an older copy. The one file there that is not sticker art — `IMG_2273.png`, a
 *      1179 × 2556 phone screenshot with no transparency — is left alone and named in the output.
 *
 * `--dry-run` prints the plan and writes nothing. Every object request is signed for R2's S3-compatible endpoint
 * (`<account>.r2.cloudflarestorage.com`), because Cloudflare refuses a bucket-scoped R2 token on the REST API with
 * HTTP 403 "Authentication error" — that refusal only covers object requests, so it is expected and not a bad token.
 *
 * Credentials come from one of two places, and neither is ever printed, logged or written to a file:
 *
 *   1. `R2_ACCESS_KEY_ID` + `R2_SECRET_ACCESS_KEY` — the Access Key ID / Secret Access Key pair the R2 dashboard shows
 *      once when the token is created (Storage & databases → R2 → Manage API tokens). This is the preferred route: it
 *      is the exact S3 pair, so no REST call is needed and a bucket-scoped token cannot be misjudged.
 *   2. `CLOUDFLARE_API_TOKEN` — an R2 API token is also an S3 credential pair: its token id is the Access Key ID and the
 *      SHA-256 of its value is the Secret Access Key, so the script asks `/tokens/verify` for the id and derives the
 *      rest. If that check is refused (a bucket-scoped token may be), the script says which variables to set instead.
 */

import { createHash, createHmac } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const API = "https://api.cloudflare.com/client/v4";
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "30954c45d89a84c4345bef619973ffee";
const BUCKET = process.env.R2_BUCKET || "came-through-audio-badges";
const PREFIX = (process.env.R2_PREFIX || "journal stickers").replace(/\/+$/, "");
const LOCAL_DIR = path.join("public", "journal stickers");
const OLD_PREFIXES = ["songwriter journal", "icons/playful/songwriter journal"];
const DRY_RUN = process.argv.includes("--dry-run");
const TOKEN = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
const ACCESS_KEY_ID = (process.env.R2_ACCESS_KEY_ID || "").trim();
const SECRET_ACCESS_KEY = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
const MAX_BYTES = 120 * 1024;
const SIZE = 512;

const S3_HOST = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
const S3_REGION = "auto";
const EMPTY = Buffer.alloc(0);
const CREDENTIAL_HINT =
  `Give the script R2 rights one of two ways:\n` +
  `  1. R2_ACCESS_KEY_ID + R2_SECRET_ACCESS_KEY — the Access Key ID and Secret Access Key shown when the R2 API\n` +
  `     token is created (Storage & databases → R2 → Manage API tokens). Preferred: no REST check is involved.\n` +
  `  2. CLOUDFLARE_API_TOKEN — the token must belong to account ${ACCOUNT_ID} and hold Object Read & Write scoped to\n` +
  `     ${BUCKET}, or Admin Read & Write.\n` +
  `Set them in the environment, never in a file that git tracks and never in chat.`;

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

/** The canvas size of a WebP, from its VP8X header, or null for the older lossy/lossless layouts. */
function canvasOf(bytes) {
  if (bytes.length < 30 || bytes.toString("ascii", 0, 4) !== "RIFF") return null;
  if (bytes.toString("ascii", 8, 12) !== "WEBP") return null;
  if (bytes.toString("ascii", 12, 16) !== "VP8X") return null;
  return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
}

async function resolveCredentials() {
  // The exact S3 pair wins, because it needs no REST call and cannot be refused by /tokens/verify.
  if (ACCESS_KEY_ID || SECRET_ACCESS_KEY) {
    if (!ACCESS_KEY_ID || !SECRET_ACCESS_KEY) {
      bail(
        `Set both R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY, or neither of them.\n\n${CREDENTIAL_HINT}\n\nNothing was changed.`,
      );
    }
    credentials = { accessKeyId: ACCESS_KEY_ID, secretAccessKey: SECRET_ACCESS_KEY };
    return "R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY";
  }
  if (!TOKEN) {
    bail(`No R2 credentials are set.\n\n${CREDENTIAL_HINT}\n\nNothing was changed.`);
  }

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
      `Cloudflare's token check refused CLOUDFLARE_API_TOKEN for account ${ACCOUNT_ID}.\n` +
        `It said: HTTP ${response.status} — ${why}\n\n` +
        `This check is a REST call, and a token scoped to specific buckets can be refused here even though its S3\n` +
        `credentials work — so this is not proof the token is bad. If it is an R2 key pair, set R2_ACCESS_KEY_ID and\n` +
        `R2_SECRET_ACCESS_KEY to the Access Key ID and Secret Access Key and this check is skipped entirely.\n\n` +
        `${CREDENTIAL_HINT}\n\nNothing was changed.`,
    );
  }
  credentials = { accessKeyId: String(id), secretAccessKey: sha256(TOKEN) };
  return "CLOUDFLARE_API_TOKEN (its id is the Access Key ID)";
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
    let why;
    if (response.status === 401 || response.status === 403) {
      why =
        `R2 refused these credentials for the bucket ${BUCKET} (${text.slice(0, 200) || "AccessDenied"}).\n` +
        `${CREDENTIAL_HINT}`;
    } else if (/NoSuchBucket/i.test(text)) {
      why =
        `the bucket ${BUCKET} does not exist on account ${ACCOUNT_ID}.\n` +
        `Check R2_BUCKET and CLOUDFLARE_ACCOUNT_ID.`;
    } else {
      why = text.slice(0, 300) || response.statusText;
    }
    throw new Error(
      `${method} ${key === null ? `${BUCKET} (list)` : key} — HTTP ${response.status} — ${why}`,
    );
  }
  return { text, headers: response.headers };
}

/** Every object under a prefix. */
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
  const names = entries.filter((name) => name.toLowerCase().endsWith(".webp")).sort();
  if (!names.length) bail(`${LOCAL_DIR} holds no WebPs. Nothing was changed.`);

  const files = [];
  const problems = [];
  for (const name of names) {
    const bytes = await readFile(path.join(LOCAL_DIR, name));
    const canvas = canvasOf(bytes);
    if (bytes.length > MAX_BYTES)
      problems.push(`${name} is ${bytes.length} bytes, over ${MAX_BYTES}.`);
    if (!canvas) problems.push(`${name} has no VP8X header to read a canvas size from.`);
    else if (canvas.width !== SIZE || canvas.height !== SIZE) {
      problems.push(`${name} is ${canvas.width} × ${canvas.height}, not ${SIZE} × ${SIZE}.`);
    }
    files.push({ name, md5: md5(bytes), bytes });
  }
  if (problems.length) bail(`Nothing was changed.\n\n  - ${problems.join("\n  - ")}`);
  return files;
}

async function main() {
  const route = await resolveCredentials();
  const files = await readLocalFiles();
  const existing = await listObjects(`${PREFIX}/`);
  const remote = new Map(existing.map((object) => [object.key, object]));
  const old = [];
  for (const prefix of OLD_PREFIXES) old.push(...(await listObjects(prefix)));

  const plan = files.map((file) => {
    const key = `${PREFIX}/${file.name}`;
    const there = remote.get(key);
    const state = !there ? "new" : etagOf(there) === file.md5 ? "in place" : "replaced";
    return { ...file, key, state };
  });

  const counts = { new: 0, "in place": 0, replaced: 0 };
  for (const item of plan) counts[item.state] += 1;

  console.log(`Bucket:   ${BUCKET}  (${S3_HOST})`);
  console.log(`Signing:  ${route}`);
  console.log(
    `Folder:   ${PREFIX}/  (${existing.length} object${existing.length === 1 ? "" : "s"})`,
  );
  console.log(`Local:    ${files.length} stickers in ${LOCAL_DIR}/`);
  console.log(
    `Plan:     ${counts.new} to upload, ${counts.replaced} to replace, ${counts["in place"]} already in place`,
  );
  for (const prefix of OLD_PREFIXES) {
    const objects = old.filter(
      (object) => object.key.startsWith(`${prefix}/`) || object.key === prefix,
    );
    console.log(
      `Old:      ${prefix}/  (${objects.length} object${objects.length === 1 ? "" : "s"}${objects.length ? ", deleted once the new folder verifies" : ""})`,
    );
  }

  const stray = existing
    .filter((object) => !plan.some((item) => item.key === object.key))
    .map((object) => object.key);
  if (stray.length) {
    console.log(
      `\nNote: ${PREFIX}/ holds ${stray.length} object(s) this repo does not have, left alone:`,
    );
    for (const key of stray) console.log(`  ${nameOf(key)}`);
  }

  /** Everything the old folders hold is superseded by the stickers in `public/journal stickers/`, except the one
   * file that is not art. */
  const NOT_ART = new Set(["IMG_2273.png"]);
  const legacy = (object) => !NOT_ART.has(nameOf(object.key));
  const keepers = old.filter((object) => !legacy(object));
  if (keepers.length) {
    console.log(`\nKept in the old folders (not sticker art, so not deleted):`);
    for (const object of keepers) console.log(`  ${object.key}  (${object.size} bytes)`);
  }

  if (DRY_RUN) {
    for (const item of plan.filter((i) => i.state !== "in place"))
      console.log(`  ${item.state.padEnd(9)} ${item.name}`);
    console.log(`\n--dry-run: nothing was written.`);
    return;
  }

  const uploads = plan.filter((item) => item.state !== "in place");
  for (const item of uploads) {
    await s3("PUT", item.key, { body: item.bytes, contentType: "image/webp" });
    console.log(`  ${item.state === "new" ? "uploaded " : "replaced "} ${item.name}`);
  }
  if (!uploads.length) console.log(`  all ${files.length} stickers were already in place`);

  const after = await listObjects(`${PREFIX}/`);
  const wrong = plan.filter(
    (item) => !after.some((object) => object.key === item.key && etagOf(object) === item.md5),
  );
  if (wrong.length) {
    bail(
      `The upload could not be verified for ${wrong.map((item) => item.name).join(", ")}.\n` +
        `Nothing was deleted. Re-run to finish it.`,
    );
  }
  console.log(
    `\n✔ ${PREFIX}/ holds all ${files.length} stickers, each holding the bytes it was given.`,
  );

  // Only now: the folders this one replaces.
  for (const object of old) {
    if (!legacy(object)) continue;
    await s3("DELETE", object.key);
    console.log(`  deleted   ${object.key}`);
  }

  const left = [];
  for (const prefix of OLD_PREFIXES) left.push(...(await listObjects(prefix)));
  const stillThere = left.map((object) => object.key);

  console.log(`\n${PREFIX}/ now holds ${after.length} object${after.length === 1 ? "" : "s"}.`);
  if (stillThere.length) {
    console.log(`Left in the old folders: ${stillThere.join(", ")}`);
  } else {
    console.log("Both old folders are gone: the art lives in one place.");
  }
}

main().catch((error) => bail(error.message));
