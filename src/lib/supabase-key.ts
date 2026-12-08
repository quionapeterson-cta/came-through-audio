/**
 * The Supabase publishable key a build will carry, and whether Supabase still accepts it.
 *
 * Lovable's "Work in progress" save rewrote `.env` with the pre-rotation key on 2026-12-06 and again on
 * 2026-12-07, and the founder hit the same sign-in failure both times. Supabase had retired that key, so every
 * sign-in answered `401 Unregistered API key` while the build itself succeeded — the one place a dead key is
 * invisible. The rules live here with their test; `scripts/check-supabase-key.mjs` reads the files, asks the
 * project and prints.
 */

export type EnvRecord = Record<string, string | undefined>;

/** The variable the browser bundle carries: Vite replaces `import.meta.env.VITE_…` at build time. */
export const CLIENT_KEY_VAR = "VITE_SUPABASE_PUBLISHABLE_KEY";

/** The variable server-side rendering reads. */
export const SERVER_KEY_VAR = "SUPABASE_PUBLISHABLE_KEY";

export type KeySource = {
  /** The variable to point at when this key is wrong. */
  name: string;
  key: string;
  /**
   * Where the value came from. A real environment variable wins over `.env` in Vite, so a Cloudflare build
   * variable is how a dead key gets in even when the committed file is correct.
   */
  from: "build environment" | ".env";
};

export type KeyProbe = { status: number } | { unreachable: string };

export type KeyVerdict = "live" | "retired" | "unknown";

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

function pick(
  env: EnvRecord,
  file: EnvRecord,
  name: string,
  serverFallback: boolean,
): KeySource | undefined {
  const fromEnvironment = env[name]?.trim();
  if (fromEnvironment) return { name, key: fromEnvironment, from: "build environment" };
  const fromFile = file[name]?.trim();
  if (fromFile) return { name, key: fromFile, from: ".env" };
  if (!serverFallback) return undefined;
  const fallbackEnvironment = env[SERVER_KEY_VAR]?.trim();
  if (fallbackEnvironment)
    return { name: SERVER_KEY_VAR, key: fallbackEnvironment, from: "build environment" };
  const fallbackFile = file[SERVER_KEY_VAR]?.trim();
  if (fallbackFile) return { name: SERVER_KEY_VAR, key: fallbackFile, from: ".env" };
  return undefined;
}

/**
 * The keys the build will use, read exactly as the app reads them: a real environment variable beats `.env`,
 * and the client falls back to the server's variable the way `src/integrations/supabase/client.ts` does. Each
 * distinct key appears once, so one request answers for both.
 */
export function keysInUse(env: EnvRecord, file: EnvRecord): KeySource[] {
  const sources: KeySource[] = [];
  const client = pick(env, file, CLIENT_KEY_VAR, true);
  if (client) sources.push(client);
  const server = pick(env, file, SERVER_KEY_VAR, false);
  if (server && !sources.some((source) => source.key === server.key)) sources.push(server);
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
