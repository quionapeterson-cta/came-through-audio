#!/usr/bin/env node
/**
 * Stops a deploy that would hand anon or authenticated a read on a server-only table.
 *
 * `npm run build` runs this before Vite, and Cloudflare's Workers Builds runs that build command on every push to
 * `main`, so a deploy cannot publish a Worker whose migrations re-grant the read — GitHub Actions is not the only
 * place the check has to hold. The rule itself lives in scripts/build-db-check.py (`SERVER_ONLY_TABLES`), which also
 * writes db-check.sql for the founder; this file only finds the interpreter and passes its exit code through.
 *
 * Cloudflare's Workers Builds image ships Python 3 next to Node (developers.cloudflare.com/workers/ci-cd/builds/
 * build-image), so `python3` is the normal path here. A missing interpreter fails the build on purpose: a guard that
 * cannot run is not a pass, and the fix is in the build image, not a quiet deploy.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const GUARD = fileURLToPath(new URL("build-db-check.py", import.meta.url));
const CANDIDATES = [process.env.PYTHON, "python3", "python"].filter(Boolean);

/** The first candidate that answers `--version`, or null. */
function findPython() {
  for (const cmd of CANDIDATES) {
    const probe = spawnSync(cmd, ["--version"], { stdio: "ignore" });
    if (!probe.error && probe.status === 0) return cmd;
  }
  return null;
}

const python = findPython();
if (!python) {
  console.error(
    `[server-only-tables] No Python interpreter found (tried: ${CANDIDATES.join(", ")}). ` +
      "The migration guard cannot run, so this build stops.",
  );
  process.exit(1);
}

const run = spawnSync(python, [GUARD], { stdio: "inherit" });
if (run.error) {
  console.error(`[server-only-tables] Could not run ${python}: ${run.error.message}`);
  process.exit(1);
}
process.exit(run.status ?? 1);
