#!/usr/bin/env node
/**
 * Fails the build when the Supabase publishable key it would bake in is one Supabase has retired, and repairs an
 * env file that was rewritten with a dead one.
 *
 *   npm run check:supabase-key            (run by `npm run build` before Vite, and on its own)
 *   npm run check:supabase-key -- --verify-build   (run by `npm run build` after Vite)
 *
 * Lovable's "Work in progress" save rewrote `.env` with the pre-rotation key on 2026-12-06 and again on
 * 2026-12-07. Supabase had retired that key, so every sign-in answered `401 Unregistered API key` while the
 * build itself succeeded and shipped — the founder found the same broken sign-in twice.
 *
 * Three things this does, in the order they protect the deploy:
 *   1. It reads every env file Vite layers for a production build (`.env`, `.env.local`, `.env.production`,
 *      `.env.production.local`) and the real environment, so a rewrite of any of them is seen.
 *   2. A file carrying a key Supabase no longer accepts is rewritten in place with the project's pinned live
 *      key, so an editor save cannot take sign-in down again: the build ships the working key instead of
 *      failing, and says so. A dead **build variable** that the browser bundle would carry cannot be repaired
 *      from inside the build, so that one stops it; the Worker's own runtime copy only warns, because a build
 *      here can neither ship it nor change it.
 *   3. `--verify-build` scans the JavaScript Vite actually emitted for a publishable key that is not the
 *      project's, which is the last place a wrong key could hide.
 *
 * The rules live in src/lib/supabase-key.ts with their test; this file only reads, writes, asks and prints.
 * Exits 0 when every key is live or was repaired, 1 when a key is retired and cannot be repaired, and 2 when the
 * build has no key or no URL at all.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TIMEOUT_MS = 10_000;
const MODE = "production";
const VERIFY_BUILD = process.argv.includes("--verify-build");
const BUILD_DIRS = [
  ".output/public/assets",
  ".vercel/output/static/assets",
  ".vercel/output/public/assets",
];

async function loadRules() {
  let ts;
  try {
    ts = createRequire(import.meta.url)("typescript");
  } catch {
    console.error(
      "[supabase-key] This check needs TypeScript. Run npm install (or bun install), then retry.",
    );
    process.exit(2);
  }
  const file = fileURLToPath(new URL("../src/lib/supabase-key.ts", import.meta.url));
  const { outputText, diagnostics } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const errors = (diagnostics ?? []).filter((d) => d.category === ts.DiagnosticCategory.Error);
  if (errors.length) {
    console.error(
      `[supabase-key] Could not compile ${file}:\n${errors
        .map((d) => `  ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`)
        .join("\n")}`,
    );
    process.exit(2);
  }
  return import(
    `data:text/javascript;base64,${Buffer.from(outputText, "utf8").toString("base64")}`
  );
}

function readText(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

function javascriptUnder(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...javascriptUnder(path));
    else if (/\.m?js$/.test(entry.name) && statSync(path).size < 8_000_000) files.push(path);
  }
  return files;
}

async function probe(url, key) {
  try {
    const response = await fetch(url, {
      headers: { apikey: key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: response.status };
  } catch (error) {
    return { unreachable: error instanceof Error ? error.message : String(error) };
  }
}

const {
  EXPECTED_PUBLISHABLE_KEY,
  SERVER_KEY_VAR,
  envFileNames,
  foreignKeys,
  keyAction,
  keyVerdict,
  keysInUse,
  layerEnvFiles,
  publishableKeysIn,
  settingsUrl,
  withEnvValue,
} = await loadRules();

if (VERIFY_BUILD) {
  const found = new Set(
    BUILD_DIRS.flatMap((dir) =>
      javascriptUnder(join(ROOT, dir)).flatMap((file) => publishableKeysIn(readText(file) ?? "")),
    ),
  );
  const foreign = foreignKeys([...found], EXPECTED_PUBLISHABLE_KEY);
  if (found.size > 0 && foreign.length === 0) {
    console.log("[supabase-key] The built JavaScript carries only the project's publishable key.");
    process.exit(0);
  }
  if (found.size === 0) {
    console.error(
      `[supabase-key] The built JavaScript carries no Supabase publishable key at all, so the browser cannot sign in. Looked in ${BUILD_DIRS.join(", ")}.`,
    );
    process.exit(1);
  }
  console.error(
    [
      `[supabase-key] The built JavaScript carries a publishable key the project does not use: ${foreign.join(", ")}`,
      `The project's key is ${EXPECTED_PUBLISHABLE_KEY}. A build variable (Cloudflare → Settings → Build) or a Vite`,
      "config change is overriding the env files; fix that and rebuild.",
    ].join("\n"),
  );
  process.exit(1);
}

const env = process.env;
const readEnvChain = () =>
  envFileNames(MODE)
    .map((name) => ({ name, text: readText(join(ROOT, name)) }))
    .filter((file) => file.text !== undefined);

let chain = readEnvChain();
let layered = layerEnvFiles(chain);

const baseUrl =
  env.VITE_SUPABASE_URL?.trim() ||
  env.SUPABASE_URL?.trim() ||
  layered.values.VITE_SUPABASE_URL?.trim() ||
  layered.values.SUPABASE_URL?.trim();

if (!baseUrl) {
  console.error(
    "[supabase-key] No Supabase URL to check against: set VITE_SUPABASE_URL or SUPABASE_URL, or add it to .env.",
  );
  process.exit(2);
}

const url = settingsUrl(baseUrl);

let sources = keysInUse(env, layered.values, layered.files);

if (sources.length === 0) {
  console.error(
    "[supabase-key] The build has no Supabase publishable key: set VITE_SUPABASE_PUBLISHABLE_KEY and SUPABASE_PUBLISHABLE_KEY in .env.",
  );
  process.exit(2);
}

let pinnedVerdict;
const pinned = async () => {
  if (!pinnedVerdict) pinnedVerdict = keyVerdict(await probe(url, EXPECTED_PUBLISHABLE_KEY));
  return pinnedVerdict;
};

const repairs = [];
const failures = [];

for (const source of sources) {
  const verdict = keyVerdict(await probe(url, source.key));
  const action = verdict === "live" ? "keep" : keyAction(source, verdict, await pinned());

  if (action === "keep") {
    if (verdict === "live" && source.key !== EXPECTED_PUBLISHABLE_KEY) {
      console.warn(
        `[supabase-key] ${source.name} (${source.from}) is live but is not the pinned key; if this is a rotation, put it in EXPECTED_PUBLISHABLE_KEY (src/lib/supabase-key.ts).`,
      );
    } else if (verdict === "live") {
      console.log(`[supabase-key] ${source.name} (${source.from}) is live.`);
    } else {
      console.warn(
        `[supabase-key] Could not confirm ${source.name} (${source.from}) with ${url}; not treating an unreachable project as a dead key.`,
      );
    }
    continue;
  }

  if (action === "repair") {
    console.log(
      `[supabase-key] ${source.name} (${source.from}) is RETIRED: Supabase answers 401 for it, so every sign-in would fail with "Unregistered API key".`,
    );
    repairs.push({ file: source.from, name: source.name });
    continue;
  }

  if (action === "warn") {
    console.warn(
      [
        `[supabase-key] ${source.name} (${source.from}) is RETIRED, but the browser bundle does not carry it:`,
        "sign-in in a page still works, and this deploy is not held back.",
        "Server-side sign-in reads the Worker's own copy, which only the dashboard holds:",
        "  Workers & Pages → came-through-audio → Settings → Variables and Secrets",
        `  replace ${source.name} with ${EXPECTED_PUBLISHABLE_KEY}, then Deploy once.`,
      ].join("\n"),
    );
    continue;
  }

  failures.push(
    [
      `[supabase-key] ${source.name} (${source.from}) is RETIRED and this build cannot rewrite it: Supabase answers 401 for it, so every sign-in would fail with "Unregistered API key".`,
      source.from === "build environment"
        ? [
            "It is a Cloudflare build variable that the browser bundle would carry, so the deploy is stopped.",
            "  Workers & Pages → came-through-audio → Settings → Build → Build variables and secrets",
            `  replace ${source.name} with ${EXPECTED_PUBLISHABLE_KEY}`,
            "  Settings → Variables and Secrets (the Worker's runtime copy, which server-side sign-in reads)",
            "  replace it there too, then Deployments → this failed build → Retry.",
          ].join("\n")
        : `Supabase does not accept the pinned key either, so there is nothing safe to write into ${source.from}. Update EXPECTED_PUBLISHABLE_KEY in src/lib/supabase-key.ts.`,
      "",
    ].join("\n"),
  );
}

if (repairs.length > 0) {
  const byFile = new Map();
  for (const repair of repairs) {
    const before = byFile.get(repair.file) ?? readText(join(ROOT, repair.file)) ?? "";
    byFile.set(repair.file, withEnvValue(before, repair.name, EXPECTED_PUBLISHABLE_KEY));
  }
  for (const [file, text] of byFile) writeFileSync(join(ROOT, file), text);

  const repairedNames = new Set(repairs.map((repair) => repair.name));
  chain = readEnvChain();
  layered = layerEnvFiles(chain);
  sources = keysInUse(env, layered.values, layered.files);

  for (const source of sources.filter((entry) => repairedNames.has(entry.name))) {
    const verdict = keyVerdict(await probe(url, source.key));
    if (verdict !== "live") {
      failures.push(
        `[supabase-key] ${source.name} (${source.from}) is still not live after the repair, so the build will not ship it.`,
      );
    }
  }

  if (failures.length === 0) {
    console.log(
      [
        `[supabase-key] Repaired ${[...byFile.keys()].join(", ")} with the project's pinned live publishable key.`,
        'This build carries the working key. An editor save (Lovable\'s "Work in progress") rewrote the file,',
        "so commit the repaired one — otherwise the next clone starts from the dead value again.",
      ].join("\n"),
    );
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}

// The repair wrote the key into an env file; say which variable the worker's runtime copy should match.
if (repairs.length > 0) {
  console.log(
    `[supabase-key] The Worker's runtime ${SERVER_KEY_VAR} should carry the same key: Cloudflare → Settings → Variables and Secrets.`,
  );
}

process.exit(0);
