#!/usr/bin/env node
/**
 * Reports which Supabase publishable key a build carries, and never changes a file or stops the build.
 *
 *   npm run check:supabase-key                  (run by `npm run build` before Vite, and on its own)
 *   npm run check:supabase-key -- --verify-build   (run by `npm run build` after Vite)
 *
 * The key has been rotated several times since hosting moved to Cloudflare, and Lovable's "Work in progress" save
 * keeps rewriting `.env` with keys from before those rotations (2026-12-06, 2026-12-07, and it will again). An earlier
 * version repaired `.env` in place on every build, which broke the founder's rule that `.env` belongs to her and
 * changed a tracked file behind her back (founder, 2026-12-11). It now only reads and warns.
 *
 * What it does, in order:
 *   1. Reads `VITE_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_PUBLISHABLE_KEY` from the build environment (Cloudflare
 *      → Settings → Build) and every env file Vite layers (`.env` … `.env.production.local`).
 *   2. Chooses the key the bundle should carry: a live one from Cloudflare first, then a live one from a file,
 *      then the pinned key — so a stale Cloudflare value never blocks a deploy with a working key elsewhere.
 *   3. Warns, and names the file or setting to fix, when a key it can see is retired, when Cloudflare's own browser
 *      key is retired, or when every key is retired.
 *   4. `--verify-build` scans the JavaScript Vite actually emitted and warns unless it carries the selected key.
 *      Unused legacy variables can inject another publishable key into Vite's env object; those are not the
 *      sign-in client's key and are not reported as a miss.
 *   5. Warns when `SUPABASE_SERVICE_ROLE_KEY`, wherever the build can see it, is the legacy `service_role` JWT rather
 *      than the project's `sb_secret_…` key. The bundle never carries that key, and only Supabase can say when legacy
 *      JWT keys stop being accepted.
 *
 * The rules live in src/lib/supabase-key.ts with their test; this file only reads and prints.
 * Every outcome exits 0: a warning never stops a deploy, because the founder reads it and fixes the setting.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TIMEOUT_MS = 10_000;
const MODE = "production";
const VERIFY_BUILD = process.argv.includes("--verify-build");
const BUILD_DIRS = [
  // Vite 8 + Nitro's Cloudflare build emits the browser bundle here.
  "dist/client/assets",
  ".output/public/assets",
  ".vercel/output/static/assets",
  ".vercel/output/public/assets",
];

async function loadRules() {
  let ts;
  try {
    ts = createRequire(import.meta.url)("typescript");
  } catch {
    console.warn(
      "[supabase-key] This check needs TypeScript and could not read the rules, so no key was checked. Run npm install (or bun install).",
    );
    process.exit(0);
  }
  const file = fileURLToPath(new URL("../src/lib/supabase-key.ts", import.meta.url));
  const { outputText, diagnostics } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  });
  const errors = (diagnostics ?? []).filter((d) => d.category === ts.DiagnosticCategory.Error);
  if (errors.length) {
    console.warn(
      `[supabase-key] Could not compile ${file}, so no key was checked:\n${errors
        .map((d) => `  ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`)
        .join("\n")}`,
    );
    process.exit(0);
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
  CLIENT_KEY_VAR,
  EXPECTED_PUBLISHABLE_KEY,
  legacyServiceKeys,
  SERVER_KEY_VAR,
  SERVICE_KEY_VAR,
  chooseShippedKey,
  envFileNames,
  keySources,
  keyVerdict,
  layerEnvFiles,
  publishableKeysIn,
  serviceKeySources,
  settingsUrl,
} = await loadRules();

const env = process.env;
const readEnvChain = () =>
  envFileNames(MODE)
    .map((name) => ({ name, text: readText(join(ROOT, name)) }))
    .filter((file) => file.text !== undefined);

const chain = readEnvChain();
const layered = layerEnvFiles(chain);

/** A warning that names the problem and never stops the build. */
function warn(lines) {
  console.warn(["[supabase-key]", ...lines].join("\n"));
}

// The service-role key is never in the bundle, so a legacy copy cannot break the build — it breaks the Worker the day
// Supabase retires legacy JWT keys. `--verify-build` runs after Vite and says nothing about configuration, so this
// warning belongs to the pass before it.
if (!VERIFY_BUILD) {
  for (const source of legacyServiceKeys(serviceKeySources(env, layered.values, layered.files))) {
    // Name the copy that was actually found. A build reads the environment and the env files, never the Worker's
    // runtime secret, so sending someone to Cloudflare over a legacy `.env.local` points them at a setting that may
    // already be right.
    const where =
      source.from === "Cloudflare build environment"
        ? "the build environment this build reads — Cloudflare → Workers & Pages → came-through-audio → Settings → Build → Build variables and secrets, or whichever environment ran this build"
        : `${source.from} on this machine, so the next build starts from the secret key too`;
    console.warn(
      [
        `[supabase-key] ${SERVICE_KEY_VAR} (${source.from}) is the legacy service_role JWT, not the project's secret key.`,
        "Supabase still accepts it today, but it stops working when legacy JWT keys are retired — then every catalog",
        "read, webhook and server-side sign-in check answers 401. The browser bundle never carries this key, so this",
        "warning does not block the build.",
        "Replace it with the project's Secret key (Supabase → Project Settings → API keys → Secret keys, sb_secret_…)",
        `in ${where}.`,
        "The Worker's runtime secret (Settings → Variables and Secrets) has to carry the same key, but a build cannot",
        "read it, so this warning is not about that copy.",
      ].join("\n"),
    );
  }
}

// The key Vite will bake in: its environment first, then the highest-precedence env file.
const bundleKeyFrom = () =>
  env[CLIENT_KEY_VAR]?.trim() ||
  layered.values[CLIENT_KEY_VAR]?.trim() ||
  env[SERVER_KEY_VAR]?.trim() ||
  EXPECTED_PUBLISHABLE_KEY;

if (VERIFY_BUILD) {
  const expected = bundleKeyFrom();
  const found = new Set(
    BUILD_DIRS.flatMap((dir) =>
      javascriptUnder(join(ROOT, dir)).flatMap((file) => publishableKeysIn(readText(file) ?? "")),
    ),
  );
  if (found.has(expected)) {
    console.log("[supabase-key] The built JavaScript carries the key this build set.");
  } else if (found.size === 0) {
    warn([
      `The built JavaScript carries no Supabase publishable key at all, so the browser cannot sign in. Looked in ${BUILD_DIRS.join(", ")}.`,
      "Check that the build ran Vite and that this check ran after it.",
    ]);
  } else {
    warn([
      `The built JavaScript does not carry the key this build set: ${[...found].join(", ")}.`,
      `This build set ${expected}. Something is overriding the env files — a Vite config change, or a`,
      "build command that skipped this check. Check sign-in on the deployed site, then fix it and rebuild.",
    ]);
  }
  process.exit(0);
}

const baseUrl =
  env.VITE_SUPABASE_URL?.trim() ||
  env.SUPABASE_URL?.trim() ||
  layered.values.VITE_SUPABASE_URL?.trim() ||
  layered.values.SUPABASE_URL?.trim();

if (!baseUrl) {
  warn([
    "There is no Supabase URL to check the key against, so no key was checked.",
    "Set VITE_SUPABASE_URL or SUPABASE_URL in the Cloudflare build settings.",
  ]);
  process.exit(0);
}

const url = settingsUrl(baseUrl);

const sources = keySources(env, layered.values, layered.files);

if (!sources.envClient && !sources.envServer && !sources.fileClient && !sources.fileServer) {
  warn([
    "The build has no Supabase publishable key at all, so browser sign-in will fail.",
    `Set ${CLIENT_KEY_VAR} in Cloudflare → Workers & Pages → came-through-audio → Settings → Build →`,
    "Build variables and secrets (that is where the build's keys belong now).",
  ]);
  process.exit(0);
}

const verdicts = new Map();
const keysToProbe = new Set(
  [
    sources.envClient,
    sources.envServer,
    sources.fileClient,
    sources.fileServer,
    { key: EXPECTED_PUBLISHABLE_KEY },
  ]
    .filter(Boolean)
    .map((source) => source.key),
);
for (const key of keysToProbe) verdicts.set(key, keyVerdict(await probe(url, key)));
const verdictOf = (key) => verdicts.get(key) ?? "unknown";

const describe = (verdict) =>
  verdict === "live"
    ? "is live"
    : verdict === "retired"
      ? 'is RETIRED (Supabase answers 401, so a page signing in with it fails with "Unregistered API key")'
      : "could not be confirmed with the project";

for (const source of [
  sources.envClient,
  sources.envServer,
  sources.fileClient,
  sources.fileServer,
]) {
  if (source)
    console.log(
      `[supabase-key] ${source.name} (${source.from}) ${describe(verdictOf(source.key))}.`,
    );
}

const choice = chooseShippedKey(sources, verdictOf);

if (choice.kind === "blocked") {
  warn([
    `${CLIENT_KEY_VAR} in the Cloudflare build environment is RETIRED, and Vite's environment beats`,
    "every file, so this build ships a sign-in that fails for every visitor.",
    "Fix it in Cloudflare — no code change can override it:",
    "  Workers & Pages → came-through-audio → Settings → Build → Build variables and secrets",
    `  replace ${CLIENT_KEY_VAR} with the project's live publishable key`,
    "  Settings → Variables and Secrets (the Worker's runtime copy, which server-side sign-in reads)",
    "  replace it there too, then redeploy.",
  ]);
  process.exit(0);
}

if (choice.kind === "none") {
  warn([
    "Every publishable key this build can see is retired, so browser sign-in will fail.",
    "Put the project's live key in Cloudflare → Settings → Build → Build variables and secrets as",
    `${CLIENT_KEY_VAR}, or update EXPECTED_PUBLISHABLE_KEY in src/lib/supabase-key.ts.`,
  ]);
  process.exit(0);
}

console.log(
  `[supabase-key] The bundle will carry the key from ${choice.from} (${describe(verdictOf(choice.key))}).`,
);

// A stale Cloudflare server key cannot be fixed from inside the build, but it is worth naming every time.
if (sources.envServer && verdictOf(sources.envServer.key) === "retired") {
  warn([
    `${SERVER_KEY_VAR} in the Cloudflare build environment is RETIRED. This build uses`,
    `${choice.from} instead, so browser sign-in works, but server-side sign-in reads the Worker's own copy:`,
    "  Workers & Pages → came-through-audio → Settings → Variables and Secrets",
    `  replace ${SERVER_KEY_VAR} with ${choice.key}`,
    "  Settings → Build → Build variables and secrets: replace it there too, then Deploy once.",
  ]);
}

// A retired key in an env file is named, never repaired: the founder writes those files (AGENTS.md), and a build that
// edits one changes a tracked file behind her back. A clone that still carries an old key is fixed by her, or by the
// Cloudflare build settings, which Vite reads first.
for (const source of [sources.fileClient, sources.fileServer]) {
  if (source && verdictOf(source.key) === "retired")
    warn([
      `${source.name} in ${source.from} is RETIRED. This build uses ${choice.from} instead.`,
      `Replace ${source.name} in ${source.from} with ${choice.key} when you next edit that file; this check will not`, 
      "change any env file.",
    ]);
}

process.exit(0);
