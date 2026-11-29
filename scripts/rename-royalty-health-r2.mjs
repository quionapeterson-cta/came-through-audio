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
 * The token is read from CLOUDFLARE_API_TOKEN and is never printed, logged or
 * written to a file. Nothing else is needed: the account, bucket and folder can be
 * overridden with CLOUDFLARE_ACCOUNT_ID, R2_BUCKET and R2_PREFIX if they ever move.
 */

import { createHash } from "node:crypto";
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

const script = "node scripts/rename-royalty-health-r2.mjs";

function bail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function encodeKey(key) {
  return key.split("/").map(encodeURIComponent).join("/");
}

function etagOf(object) {
  return String(object.etag || "")
    .replace(/^"|"$/g, "")
    .toLowerCase();
}

function nameOf(key) {
  return key.split("/").pop();
}

/** One Cloudflare API call. The token travels in the header only. */
async function request(pathname, init = {}) {
  const url = `${API}/accounts/${ACCOUNT_ID}/r2/buckets/${encodeURIComponent(BUCKET)}${pathname}`;
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, ...(init.headers || {}) },
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.success) {
    const why =
      payload?.errors?.map((error) => `${error.code}: ${error.message}`).join("; ") ||
      text.slice(0, 300) ||
      response.statusText;
    throw new Error(`${init.method || "GET"} ${pathname} — HTTP ${response.status} — ${why}`);
  }
  return payload;
}

async function listObjects() {
  const objects = [];
  let cursor = null;
  for (let page = 0; page < 50; page += 1) {
    const query = new URLSearchParams({ prefix: `${PREFIX}/`, per_page: "1000" });
    if (cursor) query.set("cursor", cursor);
    const payload = await request(`/objects?${query.toString()}`);
    objects.push(...(payload.result || []));
    cursor = payload.result_info?.cursor || null;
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
    await request(`/objects/${encodeKey(file.key)}`, {
      method: "PUT",
      headers: { "Content-Type": "image/webp" },
      body: file.bytes,
    });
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
    await request(`/objects/${encodeKey(object.key)}`, { method: "DELETE" });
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
