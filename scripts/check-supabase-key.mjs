#!/usr/bin/env node
/**
 * Fails the build when the Supabase publishable key it would bake in is one Supabase has retired.
 *
 *   npm run check:supabase-key            (run by `npm run build` before Vite, and on its own)
 *
 * Lovable's "Work in progress" save rewrote `.env` with the pre-rotation key on 2026-12-06 and again on
 * 2026-12-07. Supabase had retired that key, so every sign-in answered `401 Unregistered API key` while the
 * build itself succeeded and shipped — the founder found the same broken sign-in twice. This asks the
 * project's own auth settings with the exact key the build will carry, so a dead key stops the deploy instead
 * of reaching a member.
 *
 * The rules live in src/lib/supabase-key.ts with their test; this file only reads the files, asks and prints.
 * Exits 0 when the key is live or the project could not be reached (an outage is not this check's bug),
 * 1 when the key is retired, and 2 when the build has no key to check.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TIMEOUT_MS = 10_000;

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

function readEnvFile() {
  try {
    return readFileSync(`${ROOT}.env`, "utf8");
  } catch {
    return "";
  }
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

const { keyVerdict, keysInUse, parseEnvFile, settingsUrl } = await loadRules();

const file = parseEnvFile(readEnvFile());
const env = process.env;

const baseUrl =
  env.VITE_SUPABASE_URL?.trim() ||
  env.SUPABASE_URL?.trim() ||
  file.VITE_SUPABASE_URL?.trim() ||
  file.SUPABASE_URL?.trim();

const keys = keysInUse(env, file);

if (!baseUrl) {
  console.error(
    "[supabase-key] No Supabase URL to check against: set VITE_SUPABASE_URL or SUPABASE_URL, or add it to .env.",
  );
  process.exit(2);
}

if (keys.length === 0) {
  console.error(
    "[supabase-key] The build has no Supabase publishable key: set VITE_SUPABASE_PUBLISHABLE_KEY and SUPABASE_PUBLISHABLE_KEY in .env.",
  );
  process.exit(2);
}

const url = settingsUrl(baseUrl);
let retired = 0;

for (const source of keys) {
  const verdict = keyVerdict(await probe(url, source.key));
  if (verdict === "live") {
    console.log(`[supabase-key] ${source.name} (${source.from}) is live.`);
    continue;
  }
  if (verdict === "retired") {
    retired += 1;
    console.error(
      `[supabase-key] ${source.name} (${source.from}) is RETIRED: Supabase answers 401 for it, so every sign-in would fail with "Unregistered API key".`,
    );
    continue;
  }
  console.warn(
    `[supabase-key] Could not confirm ${source.name} (${source.from}) with ${url}; not treating an unreachable project as a dead key.`,
  );
}

if (retired > 0) {
  console.error(
    [
      "",
      "A retired key usually means an editor save rewrote .env with the pre-rotation value.",
      "Put the project's live publishable key (Supabase → Project Settings → API keys) in .env's",
      "VITE_SUPABASE_PUBLISHABLE_KEY and SUPABASE_PUBLISHABLE_KEY, and in Cloudflare → Settings → Build →",
      "Build variables and secrets if a VITE_SUPABASE_PUBLISHABLE_KEY is set there, then rebuild.",
    ].join("\n"),
  );
  process.exit(1);
}

process.exit(0);
