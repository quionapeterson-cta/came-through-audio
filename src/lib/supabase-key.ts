/**
 * Which Supabase publishable key a build carries, and whether Supabase still accepts it.
 *
 * Lovable's "Work in progress" save rewrote `.env` with a pre-rotation key on 2026-12-06 and again on 2026-12-07,
 * and it will keep doing it: the key has been rotated several times since hosting moved to Cloudflare, so the
 * copy in Lovable's `.env` is the least trustworthy one in the system. Cloudflare's build environment is the
 * source of truth (founder, 2026-12-08) — the build reads the keys it is given there, writes them where Vite
 * will find them, and refuses a dead key only when the browser would actually get it.
 *
 * The order a build resolves a key in:
 *   1. `VITE_SUPABASE_PUBLISHABLE_KEY` (or its older name `VITE_SUPABASE_ANON_KEY`) from the build environment
 *      (Cloudflare → Settings → Build). It wins over every file in Vite, so a dead one is the only case that stops
 *      the build.
 *   2. `SUPABASE_PUBLISHABLE_KEY` (or `SUPABASE_ANON_KEY`) from the build environment, written into the gitignored
 *      override as the browser key, so one Cloudflare setting drives both the bundle and the server.
 *   3. A live key from the env files Vite layers (`.env` … `.env.production.local`), which is Lovable's copy.
 *   4. `EXPECTED_PUBLISHABLE_KEY` below, the last resort for a build with no network and no Cloudflare value, and for
 *      the build guard's comparison only: the browser client reads its key from the environment and holds no literal.
 *
 * A live key always wins over a dead one, whatever the source order, so a stale Cloudflare value cannot block a
 * deploy that has a working key elsewhere — and a working Cloudflare value cannot be overridden by Lovable's
 * `.env`. A build never rewrites a live key either: a retired value in a tracked env file is repaired in place,
 * and a differing live key from Cloudflare goes to the gitignored override (`.env.<mode>.local`), which Vite reads
 * last. The rules live here with their test; `scripts/check-supabase-key.mjs` reads, writes and prints.
 *
 * The Worker's `SUPABASE_SERVICE_ROLE_KEY` never reaches the bundle, so it can never fail a build — but a legacy
 * `service_role` JWT copy stops working the day Supabase retires legacy JWT keys, and every server-side read that uses
 * the service role answers 401. `serviceKeyKind` / `legacyServiceKeys` below name every copy a build can see, and the
 * script warns about each one instead of waiting for that 401.
 */

export type EnvRecord = Record<string, string | undefined>;

/** The variable the browser bundle carries: Vite replaces `import.meta.env.VITE_…` at build time. */
export const CLIENT_KEY_VAR = "VITE_SUPABASE_PUBLISHABLE_KEY";

/** The variable server-side rendering reads. */
export const SERVER_KEY_VAR = "SUPABASE_PUBLISHABLE_KEY";

/** The older name of the same public key, accepted from the build environment and from a file. */
export const ANON_KEY_VAR = "VITE_SUPABASE_ANON_KEY";

/** The server's older name for the same public key. */
export const SERVER_ANON_KEY_VAR = "SUPABASE_ANON_KEY";

/**
 * The project's live publishable key, as a last resort for a build that has no Cloudflare value and cannot reach
 * Supabase. A publishable key is public — it ships in every page's JavaScript — so pinning it is safe. It is not
 * the source of truth: a live key from Cloudflare or a file always wins, so a rotation only makes this stale
 * (which warns), never wrong.
 */
export const EXPECTED_PUBLISHABLE_KEY = "sb_publishable_qfJc0jgjIItQC3CdARakNQ_hb_eLkgD";

export type KeySource = {
  /** The variable to point at when this key is wrong. */
  name: string;
  key: string;
  /** `"Cloudflare build environment"`, or the env file the value came from. */
  from: string;
};

export type KeyProbe = { status: number } | { unreachable: string };

export type KeyVerdict = "live" | "retired" | "unknown";

/** What Supabase says about one key. */
export type VerdictOf = (key: string) => KeyVerdict;

/** Every place a build could take its key from, most authoritative first. */
export type KeySources = {
  /** Cloudflare's browser key: it beats every file in Vite, so it is the only one that can stop a build. */
  envClient?: KeySource | undefined;
  /** Cloudflare's server key, which can be written into the browser's variable for the build. */
  envServer?: KeySource | undefined;
  /** The merged file value for the browser key (Lovable's copy, unless it was repaired). */
  fileClient?: KeySource | undefined;
  /** The merged file value for the server key. */
  fileServer?: KeySource | undefined;
};

export type KeyChoice =
  /** The bundle should carry this key. */
  | { kind: "ship"; key: string; from: string }
  /** Cloudflare's browser key is dead and wins over every file, so nothing can be done inside the build. */
  | { kind: "blocked"; key: string; from: string }
  /** There is no key anywhere, or none Supabase accepts. */
  | { kind: "none" };

export type EnvFileContents = { name: string; text: string };

/**
 * Where a build writes a key it chose.
 *
 * `repair` rewrites a retired value in the tracked file it lives in — the one case where that file is the thing
 * that is wrong. `override` shadows a live value from the gitignored file Vite reads last, so Cloudflare's key
 * wins without a tracked file being touched.
 */
export type KeyWrite = {
  file: string;
  name: string;
  key: string;
  kind: "repair" | "override";
};

/** The gitignored file a build writes an override into: Vite reads it last, and `*.local` keeps it out of git. */
export function overrideFileName(mode: string): string {
  return `.env.${mode}.local`;
}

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
 * `.env.production.local` wins. A real environment variable still beats all of them, which `keySources` applies.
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

/**
 * The key variables a build can see, split by where they came from rather than pre-merged: joining them is
 * `chooseShippedKey`'s job, because a live file key must be able to beat a stale Cloudflare one.
 */
export function keySources(
  env: EnvRecord,
  file: EnvRecord,
  files: Record<string, string> = {},
): KeySources {
  const fromEnvironment = (name: string): KeySource | undefined => {
    const key = env[name]?.trim();
    return key ? { name, key, from: "Cloudflare build environment" } : undefined;
  };
  const fromFile = (name: string): KeySource | undefined => {
    const key = file[name]?.trim();
    return key ? { name, key, from: files[name] ?? ".env" } : undefined;
  };
  return {
    envClient: fromEnvironment(CLIENT_KEY_VAR) ?? fromEnvironment(ANON_KEY_VAR),
    envServer: fromEnvironment(SERVER_KEY_VAR) ?? fromEnvironment(SERVER_ANON_KEY_VAR),
    fileClient: fromFile(CLIENT_KEY_VAR) ?? fromFile(ANON_KEY_VAR),
    fileServer: fromFile(SERVER_KEY_VAR) ?? fromFile(SERVER_ANON_KEY_VAR),
  };
}

/**
 * Whether a retired key should stop the build. Only Cloudflare's own browser key can: Vite's environment beats every
 * file, so no file, override or pinned key can replace it. A key read from a file or a Worker variable only
 * decides which key is *chosen*, and a choice that is not blocked always ships a live one — which is why a build
 * must never exit non-zero over a retired key anywhere else (fixing that on 2026-12-11: a dead copy in a file
 * stopped the deploy that carried a working key, so the site kept serving the old build).
 */
export function keyRunBlocked(
  envClientKey: string | undefined | null,
  shippedKey: string | undefined | null,
): boolean {
  return !!envClientKey && envClientKey === shippedKey;
}

/**
 * The key this build should carry.
 *
 * Cloudflare's browser key comes first and is absolute: Vite's environment beats every file, so a dead one is
 * `blocked` — nothing the build does can replace it. Everything after that is chosen by liveness, not by
 * precedence, so a stale Cloudflare value never stops a deploy that has a working key in a file, and that working
 * key in a file never beats a live one from Cloudflare. `EXPECTED_PUBLISHABLE_KEY` is the last resort, and an
 * unreachable project falls back to the same order rather than failing: an outage is not a dead key.
 */
export function chooseShippedKey(sources: KeySources, verdictOf: VerdictOf): KeyChoice {
  const { envClient, envServer, fileClient, fileServer } = sources;

  if (envClient) {
    return verdictOf(envClient.key) === "retired"
      ? { kind: "blocked", key: envClient.key, from: envClient.from }
      : { kind: "ship", key: envClient.key, from: envClient.from };
  }

  const candidates = [envServer, fileClient, fileServer];
  for (const source of candidates) {
    if (source && verdictOf(source.key) === "live")
      return { kind: "ship", key: source.key, from: source.from };
  }

  if (verdictOf(EXPECTED_PUBLISHABLE_KEY) === "live")
    return { kind: "ship", key: EXPECTED_PUBLISHABLE_KEY, from: "the pinned key" };

  for (const source of candidates) {
    if (source && verdictOf(source.key) === "unknown")
      return { kind: "ship", key: source.key, from: source.from };
  }

  if (verdictOf(EXPECTED_PUBLISHABLE_KEY) === "unknown")
    return { kind: "ship", key: EXPECTED_PUBLISHABLE_KEY, from: "the pinned key" };

  return { kind: "none" };
}

/**
 * Where a build has to write the key it chose.
 *
 * A tracked file is rewritten only when its key is retired: that is a repair, and it is the one case where the
 * repo's own copy is the thing that is wrong. A live key in a file is never touched — when Cloudflare ships a
 * different live key, that key goes into the gitignored override, which Vite reads last, so Cloudflare wins the
 * build and Lovable's file stays exactly as it is. Nothing is written when the build is blocked or has no key.
 */
export function keyWrites(
  sources: KeySources,
  verdictOf: VerdictOf,
  choice: KeyChoice,
  overrideFile: string,
  sourceUrlValue?: string,
): KeyWrite[] {
  if (choice.kind !== "ship") return [];
  const writes: KeyWrite[] = [];

  for (const source of [sources.fileClient, sources.fileServer]) {
    if (!source) continue;
    if (source.key === choice.key) continue;
    if (verdictOf(source.key) === "retired")
      writes.push({ file: source.from, name: source.name, key: choice.key, kind: "repair" });
  }

  const fileClient = sources.fileClient;
  if (
    fileClient &&
    fileClient.key !== choice.key &&
    verdictOf(fileClient.key) !== "retired" &&
    verdictOf(choice.key) === "live" &&
    choice.from === "Cloudflare build environment"
  ) {
    writes.push({ file: overrideFile, name: CLIENT_KEY_VAR, key: choice.key, kind: "override" });
  }

  // Cloudflare → Settings → Variables and Secrets carries no Build variables, so the browser can hold a working key
  // while the server reads none (2026-12-11: a tester saw "Missing Supabase environment variable(s):
  // SUPABASE_PUBLISHABLE_KEY" with a good key shipped). The build writes the key it chose — and the project URL —
  // into the gitignored `.env.<mode>.local`, which Vite reads last, so every server-side process this build makes
  // reads the same key the browser has.
  const url = sourceUrl(sourceUrlValue);
  for (const write of serverWrites(choice, sources.envServer, overrideFile, url)) {
    if (!writes.some((w) => w.file === write.file && w.name === write.name)) writes.push(write);
  }

  return writes;
}

/** The project URL a server-side process reads when no `VITE_SUPABASE_URL` file value stands in for it. */
export function sourceUrl(value: string | undefined | null): string | undefined {
  const url = value?.trim();
  return url || undefined;
}

/**
 * The two lines that let a server-side read find Supabase at all: the key this build chose and the project URL. The
 * server reads `process.env` (TanStack Start), and a Worker's runtime copy is not something a build can see, so the
 * build states them where every process it makes will read them.
 */
export function serverWrites(
  choice: KeyChoice,
  envServer: KeySource | undefined,
  overrideFile: string,
  url: string | undefined,
): KeyWrite[] {
  if (choice.kind !== "ship") return [];
  const writes: KeyWrite[] = [];
  if (envServer?.key !== choice.key)
    writes.push({ file: overrideFile, name: SERVER_KEY_VAR, key: choice.key, kind: "override" });
  if (url) writes.push({ file: overrideFile, name: URL_VAR, key: url, kind: "override" });
  return writes;
}

/** The project URL the browser bundle uses, and the one a server-side read falls back to. */
export const URL_VAR = "SUPABASE_URL";

/** The Worker's service-role variable: server-side reads only, never in the browser bundle. */
export const SERVICE_KEY_VAR = "SUPABASE_SERVICE_ROLE_KEY";

/** How a service-role key is spelled right now. */
export type ServiceKeyKind = "secret" | "legacy-jwt" | "unknown";

/**
 * `sb_secret_…` is the project's current secret key; a three-part `eyJ…` is the legacy `service_role` JWT, which
 * Supabase still accepts today and stops accepting when legacy JWT keys are retired. Anything else is not guessed at.
 */
export function serviceKeyKind(key: string): ServiceKeyKind {
  const value = key.trim();
  if (value.startsWith("sb_secret_")) return "secret";
  if (value.startsWith("eyJ") && value.split(".").length === 3) return "legacy-jwt";
  return "unknown";
}

/** Every service-role key a build can see, with the dashboard or env file each copy came from. */
export function serviceKeySources(
  env: EnvRecord,
  file: EnvRecord,
  files: Record<string, string> = {},
): KeySource[] {
  const sources: KeySource[] = [];
  const fromEnvironment = env[SERVICE_KEY_VAR]?.trim();
  if (fromEnvironment)
    sources.push({
      name: SERVICE_KEY_VAR,
      key: fromEnvironment,
      from: "Cloudflare build environment",
    });
  const fromFile = file[SERVICE_KEY_VAR]?.trim();
  if (fromFile)
    sources.push({ name: SERVICE_KEY_VAR, key: fromFile, from: files[SERVICE_KEY_VAR] ?? ".env" });
  return sources;
}

/** The copies that die when Supabase retires legacy JWT keys, in the order a build should name them. */
export function legacyServiceKeys(sources: KeySource[]): KeySource[] {
  return sources.filter((source) => serviceKeyKind(source.key) === "legacy-jwt");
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
