/**
 * The Supabase publishable key a build will carry, and whether Supabase still accepts it.
 *
 * Lovable's "Work in progress" save rewrote `.env` with the pre-rotation key on 2026-12-06 and again on
 * 2026-12-07, and the founder hit the same sign-in failure both times. Supabase had retired that key, so every
 * sign-in answered `401 Unregistered API key` while the build itself succeeded — the one place a dead key is
 * invisible. The rules live here with their test; `scripts/check-supabase-key.mjs` reads the files, asks the
 * project and prints.
 *
 * Since 2026-12-08 the check also pins the live key (`EXPECTED_PUBLISHABLE_KEY`) and reads Vite's whole env
 * chain, so a rewritten file is repaired inside the build instead of only stopping it, and the built
 * JavaScript is scanned afterwards for anything the input checks could not see.
 */

export type EnvRecord = Record<string, string | undefined>;

/** The variable the browser bundle carries: Vite replaces `import.meta.env.VITE_…` at build time. */
export const CLIENT_KEY_VAR = "VITE_SUPABASE_PUBLISHABLE_KEY";

/** The variable server-side rendering reads. */
export const SERVER_KEY_VAR = "SUPABASE_PUBLISHABLE_KEY";

/**
 * The project's live publishable key. A publishable key is public — it ships in every page's JavaScript — so
 * pinning it here is safe, and it is what lets a build repair an env file an editor rewrote without asking
 * Supabase anything first. Update it in the same commit as a real key rotation; a rotation it does not know
 * about only warns, it never fails.
 */
export const EXPECTED_PUBLISHABLE_KEY = "sb_publishable_qfJc0jgjIItQC3CdARakNQ_hb_eLkgD";

export type KeySource = {
  /** The variable to point at when this key is wrong. */
  name: string;
  key: string;
  /**
   * `"build environment"` for a real environment variable — a Cloudflare build variable is how a dead key
   * gets in even when the committed file is correct — or the env file the value came from.
   */
  from: string;
  /**
   * Whether the browser bundle carries this value. Only a key that would be baked into the JavaScript can make
   * sign-in fail for a visitor; the server's own copy is read by the Worker at runtime, from the dashboard.
   */
  bundle: boolean;
};

export type KeyProbe = { status: number } | { unreachable: string };

export type KeyVerdict = "live" | "retired" | "unknown";

/** What the build should do about one key: ship it, rewrite it, warn about it, or stop. */
export type KeyAction = "keep" | "repair" | "warn" | "fail";

export type EnvFileContents = { name: string; text: string };

export type LayeredEnv = {
  /** What the build reads, with later files winning. */
  values: EnvRecord;
  /** The file each variable came from. */
  files: Record<string, string>;
};

/**
 * `.env` as the build reads it: quotes, a leading `export`, comments and blank lines included. Only the shape a
 * `.env` file actually has is handled — this is not a shell parser.
 */
export function parseEnvFile(text: string): EnvRecord {
  const values: EnvRecord = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, name = "", assigned = ""] = match;
    let value = assigned.trim();
    const quote = value.charAt(0);
    if (quote === '"' || quote === "'") {
      const close = value.lastIndexOf(quote);
      value = close > 0 ? value.slice(1, close) : value.slice(1);
    } else {
      const comment = value.search(/\s#/);
      if (comment >= 0) value = value.slice(0, comment);
    }
    values[name] = value.trim();
  }
  return values;
}

/** The env files Vite layers for a build of `mode`, lowest precedence first. */
export function envFileNames(mode: string): string[] {
  return [".env", ".env.local", `.env.${mode}`, `.env.${mode}.local`];
}

/**
 * Vite's own layering, in one place: `.env.local` beats `.env`, `.env.production` beats both, and
 * `.env.production.local` wins. A real environment variable still beats all of them (`keysInUse` applies that),
 * which is why a Cloudflare build variable can override a correct committed file.
 */
export function layerEnvFiles(files: EnvFileContents[]): LayeredEnv {
  const values: EnvRecord = {};
  const origin: Record<string, string> = {};
  for (const file of files) {
    for (const [name, value] of Object.entries(parseEnvFile(file.text))) {
      values[name] = value;
      origin[name] = file.name;
    }
  }
  return { values, files: origin };
}

function pick(
  env: EnvRecord,
  file: EnvRecord,
  name: string,
  serverFallback: boolean,
  files: Record<string, string>,
): Omit<KeySource, "bundle"> | undefined {
  const fromEnvironment = env[name]?.trim();
  if (fromEnvironment) return { name, key: fromEnvironment, from: "build environment" };
  const fromFile = file[name]?.trim();
  if (fromFile) return { name, key: fromFile, from: files[name] ?? ".env" };
  if (!serverFallback) return undefined;
  const fallbackEnvironment = env[SERVER_KEY_VAR]?.trim();
  if (fallbackEnvironment)
    return { name: SERVER_KEY_VAR, key: fallbackEnvironment, from: "build environment" };
  const fallbackFile = file[SERVER_KEY_VAR]?.trim();
  if (fallbackFile)
    return { name: SERVER_KEY_VAR, key: fallbackFile, from: files[SERVER_KEY_VAR] ?? ".env" };
  return undefined;
}

/**
 * The keys the build will use, read exactly as the app reads them: a real environment variable beats `.env`,
 * and the client falls back to the server's variable the way `src/integrations/supabase/client.ts` does. Each
 * variable appears once, so a file that lost both lines has both repaired rather than one hiding the other.
 */
export function keysInUse(
  env: EnvRecord,
  file: EnvRecord,
  files: Record<string, string> = {},
): KeySource[] {
  const sources: KeySource[] = [];
  const client = pick(env, file, CLIENT_KEY_VAR, true, files);
  if (client) sources.push({ ...client, bundle: true });
  const server = pick(env, file, SERVER_KEY_VAR, false, files);
  if (server && !sources.some((source) => source.name === server.name))
    sources.push({ ...server, bundle: false });
  return sources;
}

/** The project's own auth settings: one request that answers whether a publishable key is still live. */
export function settingsUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/auth/v1/settings`;
}

/**
 * `200` is live; `401`/`403` is retired, which is what a member sees as a failed sign-in; anything else,
 * including no answer at all, is unknown and must not be reported as either.
 */
export function keyVerdict(probe: KeyProbe): KeyVerdict {
  if ("unreachable" in probe) return "unknown";
  if (probe.status === 200) return "live";
  if (probe.status === 401 || probe.status === 403) return "retired";
  return "unknown";
}

/**
 * Keep a key that works, repair a file that carries a dead one, warn about one this build cannot reach, and stop
 * only when a key that would reach the browser is dead.
 *
 * The distinction that matters is the bundle: `VITE_SUPABASE_PUBLISHABLE_KEY` is baked into the JavaScript, so a
 * dead one fails sign-in for every visitor and has to stop the build. The Worker's own
 * `SUPABASE_PUBLISHABLE_KEY` is a runtime secret set in the dashboard — a build here can neither ship it nor change
 * it, so a dead copy warns and names the setting instead of holding the deploy back (which is exactly how commit
 * `c6ae9642` went unpublished while the bundle it would have shipped carried a working key).
 *
 * A file is ours to rewrite: when the pinned key is live, the build writes it over a dead value, so an editor save
 * cannot take sign-in down again. `pinned` is what Supabase answered for `EXPECTED_PUBLISHABLE_KEY`.
 */
export function keyAction(source: KeySource, verdict: KeyVerdict, pinned: KeyVerdict): KeyAction {
  if (verdict === "live") return "keep";

  // Nothing this build does reaches the Worker's runtime copy, and the browser never sees it either.
  if (!source.bundle && source.from === "build environment")
    return verdict === "retired" ? "warn" : "keep";

  if (source.from !== "build environment") {
    if (verdict === "unknown" && source.key === EXPECTED_PUBLISHABLE_KEY) return "keep";
    if (pinned === "live") return "repair";
  }

  return verdict === "retired" ? "fail" : "keep";
}

/**
 * One variable rewritten in an env file's text, every other line left exactly as it was. A missing variable is
 * appended, so a file that lost the line gets it back too.
 */
export function withEnvValue(text: string, name: string, value: string): string {
  const line = `${name}=${value}`;
  const pattern = new RegExp(`^(?:export\\s+)?${name}\\s*=.*$`, "m");
  if (pattern.test(text)) return text.replace(pattern, line);
  if (!text) return `${line}\n`;
  const separator = text.endsWith("\n") ? "" : "\n";
  return `${text}${separator}${line}\n`;
}

/** Every publishable key a piece of the built JavaScript carries. */
export function publishableKeysIn(text: string): string[] {
  return [...new Set(text.match(/sb_publishable_[A-Za-z0-9_-]+/g) ?? [])];
}

/** The keys a bundle carries that are not the one the project uses. */
export function foreignKeys(found: string[], expected: string): string[] {
  return [...new Set(found)].filter((key) => key !== expected);
}
