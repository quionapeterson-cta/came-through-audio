#!/usr/bin/env node
/**
 * Rename the Royalty Health badge art in Cloudflare R2, in place.
 *
 *   CLOUDFLARE_API_TOKEN=... node scripts/rename-royalty-health-r2.mjs
 *
 * One run does the whole rename:
 *
 *   1. Reads the 12 clean-named WebPs in
 *      public/icons/serious/royalty health badges/ and finds each one's object in
 *      the bucket by MD5 (an object's R2 ETag is the MD5 of its bytes), so the
 *      IMG_*.webp key it replaces is chosen by the picture, never by upload order
 *      or filename.
 *   2. Uploads every clean-named key.
 *   3. Lists the folder again and checks each uploaded key holds those same bytes.
 *   4. Only then deletes the IMG_*.webp keys it replaced.
 *   5. Lists the folder a last time and fails unless it holds exactly the 12 clean
 *      names and nothing else.
 *
 * Nothing is written until every check above passes, so an abort leaves the folder
 * exactly as it was. `--dry-run` prints the plan and stops.
 *
 * Object requests are signed for R2's S3-compatible endpoint, because Cloudflare
 * rejects the ordinary R2 API token (the "Object Read & Write" one the R2 page
 * issues) on the REST API with HTTP 403 "Authentication error". An R2 API token
 * already carries S3 credentials: its token id is the Access Key ID and the
 * SHA-256 of its value is the Secret Access Key, so the script asks
 * /accounts/:id/tokens/verify for the id and derives the rest. Those credentials
 * are used once, in memory, and are never printed or written down.
 *
 * The token is read from CLOUDFLARE_API_TOKEN and is never printed, logged or
 * written to a file. Nothing else is needed: the account, bucket and folder can be
 * overridden with CLOUDFLARE_ACCOUNT_ID, R2_BUCKET and R2_PREFIX if they ever move.
 */

import { createHash, createHmac } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const API = "https://api.cloudflare.com/client/v4";
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || "30954c45d89a84c4345bef619973ffee";
const BUCKET = process.env.R2_BUCKET || "came-through-audio-badges";
const PREFIX = (process.env.R2_PREFIX || "icons/serious/royalty health badges").replace(/\/+$/, "");
const LOCAL_DIR = path.join("public", "icons", "serious", "royalty health badges");
const EXPECTED_COUNT = 12;
const DRY_RUN = process.argv.includes("--dry-run");
const TOKEN = (process.env.CLOUDFLARE_API_TOKEN || "").trim();

const S3_HOST = `${ACCOUNT_ID}.r2.cloudflarestorage.com`;
const S3_REGION = "auto";
const EMPTY = Buffer.alloc(0);
const TOKEN_HINT =
  `It needs an R2 API token with Object Read & Write (scoped to ${BUCKET}) or Admin Read & Write.\n` +
  `Create one under R2 → Manage API Tokens, then save its value as CLOUDFLARE_API_TOKEN remotely ` +
  `(never in a file that git tracks).`;

const script = "node scripts/rename-royalty-health-r2.mjs";

let credentials = null;

function bail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

const sha256 = (payload) => createHash("sha256").update(payload).digest("hex");
const hmac = (key, payload) => createHmac("sha256", key).update(payload).digest();

/** RFC 3986 escaping, which SigV4 requires on both sides of a signature. */
function escapeComponent(value) {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => `%${character.codePointAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeKey(key) {
  return key.split("/").map(escapeComponent).join("/");
}

function decodeXml(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function etagOf(object) {
  return String(object.etag || "")
    .replace(/^"|"$/g, "")
    .toLowerCase();
}

function nameOf(key) {
  return key.split("/").pop();
}

/**
 * An R2 API token *is* an S3 credential pair. The verify endpoint only returns the
 * id (the Access Key ID); the secret is the SHA-256 of the token value.
 */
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
  for (const part of [dateStamp, S3_REGION, "s3", "aws4_request"]) {
    signingKey = hmac(signingKey, part);
  }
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
      `${method} ${key === null ? `${PREFIX}/` : nameOf(key)} — HTTP ${response.status} — ${why}`,
    );
  }
  return { text, headers: response.headers };
}

async function listObjects() {
  const objects = [];
  let cursor = null;
  for (let page = 0; page < 50; page += 1) {
    const query = { "list-type": "2", "max-keys": "1000", prefix: `${PREFIX}/` };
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
    bail(`Cannot read ${LOCAL_DIR}.\nRun this from the repo root. Nothing was changed.`);
  }
  const names = entries.filter((name) => name.toLowerCase().endsWith(".webp")).sort();
  if (names.length !== EXPECTED_COUNT) {
    bail(
      `${LOCAL_DIR} holds ${names.length} WebP${names.length === 1 ? "" : "s"}, expected ${EXPECTED_COUNT}.\n` +
        `Nothing was changed — this does not look like the checkout you meant.`,
    );
  }
  const files = [];
  for (const name of names) {
    const bytes = await readFile(path.join(LOCAL_DIR, name));
    files.push({
      name,
      key: `${PREFIX}/${name}`,
      md5: createHash("md5").update(bytes).digest("hex"),
      bytes,
    });
  }
  return files;
}

/** Works out what to upload and what it replaces, without writing anything. */
function planRename(files, before) {
  const cleanKeys = new Set(files.map((file) => file.key));
  const byEtag = new Map();
  for (const object of before) {
    const etag = etagOf(object);
    if (!etag) continue;
    if (!byEtag.has(etag)) byEtag.set(etag, []);
    byEtag.get(etag).push(object);
  }

  const toUpload = [];
  const toDelete = [];
  const problems = [];

  for (const file of files) {
    const current = before.find((object) => object.key === file.key);
    if (current && etagOf(current) === file.md5) {
      file.state = "already in place";
      continue;
    }
    if (current) {
      problems.push(
        `${file.name} already exists in the bucket with different bytes — refusing to overwrite it.`,
      );
      continue;
    }
    const matches = (byEtag.get(file.md5) || []).filter((object) => !cleanKeys.has(object.key));
    if (matches.length === 0) {
      problems.push(`No object in ${PREFIX}/ holds the bytes of ${file.name}.`);
      continue;
    }
    if (matches.length > 1) {
      problems.push(
        `${file.name} matches ${matches.length} objects (${matches
          .map((object) => nameOf(object.key))
          .join(", ")}) — refusing to guess which one it replaces.`,
      );
      continue;
    }
    file.state = "rename";
    file.oldKey = matches[0].key;
    toUpload.push(file);
    toDelete.push(matches[0]);
  }

  return { toUpload, toDelete, problems };
}

async function main() {
  if (!TOKEN) {
    bail(
      `CLOUDFLARE_API_TOKEN is not set.\n\n` +
        `Save the token under Settings → Project settings → Secrets (never in a file or in chat),\n` +
        `then run this from the repo root:\n\n  bun run r2:royalty-health-rename\n\n` +
        `(or: ${script})`,
    );
  }

  console.log(`Bucket:   ${BUCKET}`);
  console.log(`Folder:   ${PREFIX}/`);
  console.log(`Local:    ${LOCAL_DIR}\n`);

  await resolveCredentials();
  const files = await readLocalFiles();
  const before = await listObjects();
  const { toUpload, toDelete, problems } = planRename(files, before);

  if (problems.length) {
    bail(`Nothing was changed.\n\n  - ${problems.join("\n  - ")}`);
  }

  const settled = files.filter((file) => file.state === "already in place").length;
  console.log(
    `${files.length} local WebPs; ${settled} already in the bucket under their clean name.`,
  );
  if (toUpload.length) {
    console.log(
      `\nUpload ${toUpload.length}, then delete ${toDelete.length} old key${toDelete.length === 1 ? "" : "s"}:`,
    );
    for (const file of toUpload) console.log(`  ${nameOf(file.oldKey).padEnd(44)} → ${file.name}`);
  } else {
    console.log(`\nNothing to rename — the folder already holds the 12 clean names.`);
  }

  if (DRY_RUN) {
    console.log(`\n--dry-run: nothing was written.`);
    return;
  }

  for (const file of toUpload) {
    await s3("PUT", file.key, { body: file.bytes, contentType: "image/webp" });
    console.log(`  uploaded  ${file.name}`);
  }

  // The old keys are only deleted once the new ones are listed with the same bytes.
  if (toUpload.length) {
    const afterUpload = await listObjects();
    const missing = toUpload.filter(
      (file) =>
        !afterUpload.some((object) => object.key === file.key && etagOf(object) === file.md5),
    );
    if (missing.length) {
      bail(
        `The upload could not be verified for ${missing.map((file) => file.name).join(", ")}.\n` +
          `No old IMG_* object was deleted. Re-run to finish the rename.`,
      );
    }
    console.log(`  verified  all ${toUpload.length} uploads hold the same bytes`);
  }

  for (const object of toDelete) {
    await s3("DELETE", object.key);
    console.log(`  deleted   ${nameOf(object.key)}`);
  }

  const after = await listObjects();
  const expected = files.map((file) => file.key).sort();
  const present = after.map((object) => object.key).sort();
  const absent = expected.filter((key) => !present.includes(key));
  const leftover = present.filter((key) => !expected.includes(key));

  console.log(`\n${PREFIX}/ now holds ${after.length} object${after.length === 1 ? "" : "s"}:`);
  for (const object of [...after].sort((a, b) => a.key.localeCompare(b.key))) {
    console.log(
      `  ${nameOf(object.key).padEnd(38)} ${String(object.size).padStart(8)} bytes  ${etagOf(object)}`,
    );
  }

  if (absent.length || leftover.length) {
    bail(
      `The folder is not in its expected state.\n` +
        (absent.length ? `  missing:  ${absent.map(nameOf).join(", ")}\n` : "") +
        (leftover.length ? `  leftover: ${leftover.map(nameOf).join(", ")}\n` : ""),
    );
  }

  console.log(`\n✔ ${present.length} clean-named WebPs, no IMG_* keys left. The rename is done.`);
}

main().catch((error) => bail(error.message));
