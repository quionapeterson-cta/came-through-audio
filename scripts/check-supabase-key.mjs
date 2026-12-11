#!/usr/bin/env node
/**
 * Puts the right Supabase publishable key in a build, and proves the built JavaScript carries it.
 *
 *   npm run check:supabase-key            (run by `npm run build` before Vite, and on its own)
 *   npm run check:supabase-key -- --verify-build   (run by `npm run build` after Vite)
 *
 * The key has been rotated several times since hosting moved to Cloudflare, and Lovable's "Work in progress" save
 * keeps rewriting `.env` with keys from before those rotations (2026-12-06, 2026-12-07, and it will again). So
 * Cloudflare is the source of truth (founder, 2026-12-08): this reads the keys the build environment is given and
 * writes them where Vite will use them, instead of trusting the copy in the repo.
 *
 * What it does, in order:
 *   1. Reads `VITE_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_PUBLISHABLE_KEY` from the build environment (Cloudflare
 *      → Settings → Build) and every env file Vite layers (`.env` … `.env.production.local`).
 *   2. Chooses the key the bundle should carry: a live one from Cloudflare first, then a live one from a file,
 *      then the pinned key — so a stale Cloudflare value never blocks a deploy with a working key elsewhere,
 *      and Cloudflare's working value always beats a dead or different one in the repo.
 *   3. Repairs a retired key in the env file it lives in, so a clone heals on the next build. A live key is never
 *      rewritten: when Cloudflare's live key differs, it is written to the gitignored `.env.<mode>.local`, which
 *      Vite reads last, so Cloudflare wins without editing a tracked file.
 *   4. Stops the build only when Cloudflare's own browser key is retired, because Vite's environment beats every
 *      file and nothing here can replace it.
 *   5. `--verify-build` scans the JavaScript Vite actually emitted and fails unless it carries the selected key.
 *      Unused legacy variables can inject another publishable key into Vite's env object; those are not the
 *      sign-in client's key and must not fail an otherwise correct build.
 *   6. Warns when `SUPABASE_SERVICE_ROLE_KEY`, wherever the build can see it, is the legacy `service_role` JWT rather
 *      than the project's `sb_secret_…` key. It warns instead of failing: the bundle never carries that key, and only
 *      Supabase can say when legacy JWT keys stop being accepted.
 *
 * The rules live in src/lib/supabase-key.ts with their test; this file only reads, writes, asks and prints.
 * Exits 0 when the bundle has a usable key, 1 when it cannot, and 2 when the build has no key or no URL at all.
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
  ANON_KEY_VAR,
  CLIENT_KEY_VAR,
  EXPECTED_PUBLISHABLE_KEY,
  SERVER_ANON_KEY_VAR,
  legacyServiceKeys,
  SERVER_KEY_VAR,
  SERVICE_KEY_VAR,
  chooseShippedKey,
  envFileNames,
  keyRunBlocked,
  keySources,
  keyVerdict,
  keyWrites,
  layerEnvFiles,
  overrideFileName,
  publishableKeysIn,
  serviceKeySources,
  settingsUrl,
  withEnvValue,
} = await loadRules();

const env = process.env;
const readEnvChain = () =>
  envFileNames(MODE)
    .map((name) => ({ name, text: readText(join(ROOT, name)) }))
    .filter((file) => file.text !== undefined);

let chain = readEnvChain();
let layered = layerEnvFiles(chain);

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

// The key Vite will bake in: its environment, then the highest-precedence file (which is where step 3 writes).
const bundleKeyFrom = () =>
  env[CLIENT_KEY_VAR]?.trim() ||
  env[ANON_KEY_VAR]?.trim() ||
  layered.values[CLIENT_KEY_VAR]?.trim() ||
  layered.values[ANON_KEY_VAR]?.trim() ||
  env[SERVER_KEY_VAR]?.trim() ||
  env[SERVER_ANON_KEY_VAR]?.trim() ||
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
    process.exit(0);
  }
  // A bundle that cannot sign in is never shipped, and never silently: this warns either way and stops only when
  // Cloudflare's own browser key is the dead one (2026-12-11: a dead copy anywhere else stopped the deploy that
  // carried the working key, so the site kept serving the old build).
  const reason =
    found.size === 0
      ? `The built JavaScript carries no Supabase publishable key at all, so the browser cannot sign in. Looked in ${BUILD_DIRS.join(", ")}.`
      : `The built JavaScript does not carry the key this build set: ${[...found].join(", ")}. This build set ${expected}.`;
  console.warn(
    [
      `[supabase-key] ${reason}`,
      "A key read from a file or a Worker variable only decides which key is chosen, so check the build's",
      "variables before shipping this, then rebuild.",
    ].join("\n"),
  );
  process.exit(keyRunBlocked(sources.envClient?.key, choice.kind === "ship" ? choice.key : undefined) ? 2 : 0);
}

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

const sources = keySources(env, layered.values, layered.files);

if (!sources.envClient && !sources.envServer && !sources.fileClient && !sources.fileServer) {
  console.error(
    [
      "[supabase-key] The build has no Supabase publishable key at all.",
      `Set ${CLIENT_KEY_VAR} in Cloudflare → Workers & Pages → came-through-audio → Settings → Build →`,
      "Build variables and secrets (that is where the build's keys belong now), or add it to .env.",
    ].join("\n"),
  );
  process.exit(2);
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
  console.error(
    [
      `[supabase-key] ${CLIENT_KEY_VAR} in the Cloudflare build environment is RETIRED, and Vite's environment beats`,
      "every file, so this build would ship a sign-in that fails for every visitor.",
      "Fix it in Cloudflare — no code change can override it:",
      "  Workers & Pages → came-through-audio → Settings → Build → Build variables and secrets",
      `  replace ${CLIENT_KEY_VAR} with the project's live publishable key`,
      "  Settings → Variables and Secrets (the Worker's runtime copy, which server-side sign-in reads)",
      "  replace it there too, then Deployments → this failed build → Retry.",
    ].join("\n"),
  );
  process.exit(1);
}

// Nothing to ship is a warning, not a stopped build (2026-12-11): a build that stops here keeps the site on an older
// deploy, which is how a stale key stayed live. The bundle never carries a dead key, and the deploy log names it.
if (choice.kind === "none") {
  console.warn(
    [
      "[supabase-key] Every publishable key this build can see is retired, so there is nothing safe to ship.",
      "Put the project's live key in Cloudflare → Settings → Build → Build variables and secrets as",
      `${CLIENT_KEY_VAR}, or update EXPECTED_PUBLISHABLE_KEY in src/lib/supabase-key.ts, then rebuild.`,
    ].join("\n"),
  );
  process.exit(0);
}

console.log(
  `[supabase-key] The bundle will carry the key from ${choice.from} (${describe(verdictOf(choice.key))}).`,
);

// A stale Cloudflare server key cannot be fixed from inside the build, but it is worth naming every time.
if (sources.envServer && verdictOf(sources.envServer.key) === "retired") {
  console.warn(
    [
      `[supabase-key] ${SERVER_KEY_VAR} in the Cloudflare build environment is RETIRED. This build used`,
      `${choice.from} instead, so browser sign-in works, but server-side sign-in reads the Worker's own copy:`,
      "  Workers & Pages → came-through-audio → Settings → Variables and Secrets",
      `  replace ${SERVER_KEY_VAR} with ${choice.key}`,
      `  Settings → Build → Build variables and secrets: replace it there too, then Deploy once.`,
    ].join("\n"),
  );
}

// A retired value in a tracked env file is repaired in place, because that copy is the thing that is wrong. A live
// one is never touched: Cloudflare's differing live key goes to the gitignored override file Vite reads last, so it
// still wins the build while Lovable's `.env` stays as it is.
// The URL the build knows is written beside the key, so a server-side read has both (2026-12-11: the server could not
// find the key because Cloudflare → Settings → Variables and Secrets never makes one).
const buildUrl =
  env.SUPABASE_URL?.trim() ||
  env.VITE_SUPABASE_URL?.trim() ||
  layered.values.SUPABASE_URL?.trim() ||
  layered.values.VITE_SUPABASE_URL?.trim();
const writes = keyWrites(sources, verdictOf, choice, overrideFileName(MODE), buildUrl);

if (writes.length > 0) {
  const byFile = new Map();
  for (const write of writes) {
    const before = byFile.get(write.file) ?? readText(join(ROOT, write.file)) ?? "";
    byFile.set(write.file, withEnvValue(before, write.name, write.key));
  }
  for (const [file, text] of byFile) writeFileSync(join(ROOT, file), text);
  const repaired = [...new Set(writes.filter((w) => w.kind === "repair").map((w) => w.file))];
  const overridden = [...new Set(writes.filter((w) => w.kind === "override").map((w) => w.file))];
  const notes = [];
  if (repaired.length > 0)
    notes.push(
      `[supabase-key] Repaired a retired key in ${repaired.join(", ")}, so it now carries ${choice.key}.`,
      "Commit that file so the next clone starts from the same key.",
    );
  if (overridden.length > 0)
    notes.push(
      `[supabase-key] Wrote ${choice.key} from ${choice.from} into ${overridden.join(", ")} — a gitignored file Vite`,
      "reads last — so the different live key in the tracked env file is left exactly as it is.",
    );
  if (notes.length > 0) console.log(notes.join("\n"));
}

process.exit(0);
