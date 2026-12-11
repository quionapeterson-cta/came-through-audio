import { describe, expect, it } from "vitest";
import {
  CLIENT_KEY_VAR,
  chooseShippedKey,
  envFileNames,
  EXPECTED_PUBLISHABLE_KEY,
  foreignKeys,
  keySources,
  keyRunBlocked,
  keyVerdict,
  keyWrites,
  layerEnvFiles,
  legacyServiceKeys,
  overrideFileName,
  parseEnvFile,
  publishableKeysIn,
  SERVER_KEY_VAR,
  SERVICE_KEY_VAR,
  serviceKeyKind,
  serverWrites,
  serviceKeySources,
  settingsUrl,
  sourceUrl,
  URL_VAR,
  withEnvValue,
  type KeySource,
  type KeySources,
  type KeyVerdict,
} from "./supabase-key";

describe("a build with a retired Supabase key", () => {
  it("stops only when Cloudflare's own browser key is the dead one", () => {
    // The build stopped before had a dead key in a file, not in Cloudflare's own variable: that is a warning.
    expect(keyRunBlocked("sb_publishable_retiredKey000000000000000000", "sb_publishable_qfJc0jgjIItQC3CdARakNQ_hb_eLkgD")).toBe(false);
    // Cloudflare's own browser key is the dead one, and it beats every file, so this build cannot ship a working one.
    expect(keyRunBlocked("sb_publishable_retiredKey000000000000000000", "sb_publishable_retiredKey000000000000000000")).toBe(true);
    expect(keyRunBlocked(undefined, "")).toBe(false);
  });
});

const LIVE = "sb_publishable_liveExampleKey000000000000000000";
const OTHER_LIVE = "sb_publishable_otherLiveKey000000000000000000";
const RETIRED = "sb_publishable_retiredExampleKey000000000000";

const envClient = (key: string): KeySource => ({
  name: CLIENT_KEY_VAR,
  key,
  from: "Cloudflare build environment",
});
const envServer = (key: string): KeySource => ({
  name: SERVER_KEY_VAR,
  key,
  from: "Cloudflare build environment",
});
const fileClient = (key: string): KeySource => ({ name: CLIENT_KEY_VAR, key, from: ".env" });
const fileServer = (key: string): KeySource => ({ name: SERVER_KEY_VAR, key, from: ".env" });

/** Every key the test names, answered from a map; a key it does not name is a retired one from Lovable. */
const verdicts =
  (answers: Record<string, KeyVerdict>) =>
  (key: string): KeyVerdict =>
    answers[key] ?? "retired";

describe("parseEnvFile", () => {
  it("reads plain, quoted and exported assignments and skips comments", () => {
    const values = parseEnvFile(
      [
        "# a comment",
        "",
        `SUPABASE_URL="https://wkdzqbkzcspkkkttwrpf.supabase.co"`,
        `VITE_SUPABASE_PUBLISHABLE_KEY=${LIVE}`,
        "export OTHER='value with spaces'",
        "TRAILING=value # a note",
      ].join("\n"),
    );
    expect(values["SUPABASE_URL"]).toBe("https://wkdzqbkzcspkkkttwrpf.supabase.co");
    expect(values[CLIENT_KEY_VAR]).toBe(LIVE);
    expect(values["OTHER"]).toBe("value with spaces");
    expect(values["TRAILING"]).toBe("value");
  });

  it("keeps a single quote that sits inside double quotes", () => {
    expect(parseEnvFile(`QUOTE="it's fine"`)["QUOTE"]).toBe("it's fine");
  });
});

describe("layerEnvFiles", () => {
  it("names the four files Vite layers for a production build, lowest precedence first", () => {
    expect(envFileNames("production")).toEqual([
      ".env",
      ".env.local",
      ".env.production",
      ".env.production.local",
    ]);
  });

  it("lets a later file win and remembers which file each value came from", () => {
    const layered = layerEnvFiles([
      { name: ".env", text: "A=base\nB=base\n" },
      { name: ".env.local", text: "B=local\n" },
      { name: ".env.production", text: `C=production\n${CLIENT_KEY_VAR}=${RETIRED}\n` },
    ]);
    expect(layered.values["A"]).toBe("base");
    expect(layered.values["B"]).toBe("local");
    expect(layered.values[CLIENT_KEY_VAR]).toBe(RETIRED);
    expect(layered.files).toEqual({
      A: ".env",
      B: ".env.local",
      C: ".env.production",
      [CLIENT_KEY_VAR]: ".env.production",
    });
  });
});

describe("keySources", () => {
  it("separates the Cloudflare variables from the file's, and names the file", () => {
    const sources = keySources(
      { [CLIENT_KEY_VAR]: LIVE, [SERVER_KEY_VAR]: RETIRED },
      { [CLIENT_KEY_VAR]: RETIRED, [SERVER_KEY_VAR]: LIVE },
      { [CLIENT_KEY_VAR]: ".env.production" },
    );
    expect(sources).toEqual({
      envClient: envClient(LIVE),
      envServer: envServer(RETIRED),
      fileClient: { name: CLIENT_KEY_VAR, key: RETIRED, from: ".env.production" },
      fileServer: { name: SERVER_KEY_VAR, key: LIVE, from: ".env" },
    });
  });

  it("reports nothing where nothing is set", () => {
    expect(keySources({}, {})).toEqual({
      envClient: undefined,
      envServer: undefined,
      fileClient: undefined,
      fileServer: undefined,
    });
  });
});

describe("chooseShippedKey", () => {
  it("takes Cloudflare's browser key even when the file has a working one", () => {
    const choice = chooseShippedKey(
      { envClient: envClient(LIVE), fileClient: fileClient(RETIRED) },
      verdicts({ [LIVE]: "live", [RETIRED]: "retired" }),
    );
    expect(choice).toEqual({ kind: "ship", key: LIVE, from: "Cloudflare build environment" });
  });

  it("stops when Cloudflare's browser key is retired, because no file can override it", () => {
    const choice = chooseShippedKey(
      { envClient: envClient(RETIRED), fileClient: fileClient(LIVE) },
      verdicts({ [LIVE]: "live", [RETIRED]: "retired" }),
    );
    expect(choice).toEqual({ kind: "blocked", key: RETIRED, from: "Cloudflare build environment" });
  });

  it("uses Cloudflare's server key for the bundle when it is the live one", () => {
    const choice = chooseShippedKey(
      {
        envServer: envServer(LIVE),
        fileClient: fileClient(RETIRED),
        fileServer: fileServer(RETIRED),
      },
      verdicts({ [LIVE]: "live", [RETIRED]: "retired" }),
    );
    expect(choice).toEqual({ kind: "ship", key: LIVE, from: "Cloudflare build environment" });
  });

  it("prefers a live file key over a retired Cloudflare one, so a stale setting cannot block a deploy", () => {
    const choice = chooseShippedKey(
      { envServer: envServer(RETIRED), fileClient: fileClient(LIVE) },
      verdicts({ [LIVE]: "live", [RETIRED]: "retired" }),
    );
    expect(choice).toEqual({ kind: "ship", key: LIVE, from: ".env" });
  });

  it("takes the server variable from the file when the browser's is dead", () => {
    const choice = chooseShippedKey(
      { fileClient: fileClient(RETIRED), fileServer: fileServer(LIVE) },
      verdicts({ [LIVE]: "live", [RETIRED]: "retired" }),
    );
    expect(choice).toEqual({ kind: "ship", key: LIVE, from: ".env" });
  });

  it("falls back to the pinned key when every other key is dead", () => {
    const choice = chooseShippedKey(
      { fileClient: fileClient(RETIRED), fileServer: fileServer("sb_publishable_olderRetired") },
      verdicts({ [EXPECTED_PUBLISHABLE_KEY]: "live" }),
    );
    expect(choice).toEqual({ kind: "ship", key: EXPECTED_PUBLISHABLE_KEY, from: "the pinned key" });
  });

  it("ships nothing when every key it can see is retired", () => {
    const choice = chooseShippedKey({ fileClient: fileClient(RETIRED) }, verdicts({}));
    expect(choice).toEqual({ kind: "none" });
  });

  it("does not treat an unreachable project as a dead key", () => {
    const choice = chooseShippedKey(
      { envClient: envClient(LIVE) },
      verdicts({ [LIVE]: "unknown" }),
    );
    expect(choice).toEqual({ kind: "ship", key: LIVE, from: "Cloudflare build environment" });
  });

  it("ships the most authoritative unconfirmed key when nothing can be confirmed", () => {
    const choice = chooseShippedKey(
      { envServer: envServer(RETIRED), fileClient: fileClient(LIVE) },
      verdicts({ [LIVE]: "unknown", [EXPECTED_PUBLISHABLE_KEY]: "unknown" }),
    );
    expect(choice).toEqual({ kind: "ship", key: LIVE, from: ".env" });
  });
});

describe("keyWrites", () => {
  const override = overrideFileName("production");

  it("names the gitignored file Vite reads last as the override", () => {
    expect(override).toBe(".env.production.local");
  });

  it("overrides a different live key instead of rewriting the tracked file", () => {
    const sources = { envClient: envClient(LIVE), fileClient: fileClient(OTHER_LIVE) };
    const answers: Record<string, KeyVerdict> = { [LIVE]: "live", [OTHER_LIVE]: "live" };
    const choice = chooseShippedKey(sources, verdicts(answers));
    expect(keyWrites(sources, verdicts(answers), choice, override)).toEqual([
      { file: override, name: CLIENT_KEY_VAR, key: LIVE, kind: "override" },
      { file: override, name: SERVER_KEY_VAR, key: LIVE, kind: "override" },
    ]);
  });

  it("repairs a retired key in the tracked file it lives in", () => {
    const sources = { envServer: envServer(LIVE), fileClient: fileClient(RETIRED) };
    const answers: Record<string, KeyVerdict> = { [LIVE]: "live", [RETIRED]: "retired" };
    const choice = chooseShippedKey(sources, verdicts(answers));
    expect(keyWrites(sources, verdicts(answers), choice, override)).toEqual([
      { file: ".env", name: CLIENT_KEY_VAR, key: LIVE, kind: "repair" },
    ]);
  });

  it("repairs a retired server line without touching the live browser line", () => {
    const sources = {
      envClient: envClient(LIVE),
      fileClient: fileClient(LIVE),
      fileServer: fileServer(RETIRED),
    };
    const answers: Record<string, KeyVerdict> = { [LIVE]: "live", [RETIRED]: "retired" };
    const choice = chooseShippedKey(sources, verdicts(answers));
    expect(keyWrites(sources, verdicts(answers), choice, override)).toEqual([
      { file: ".env", name: SERVER_KEY_VAR, key: LIVE, kind: "repair" },
      { file: override, name: SERVER_KEY_VAR, key: LIVE, kind: "override" },
    ]);
  });

  it("shadows an unconfirmed file key with Cloudflare's live one instead of trusting either", () => {
    const sources = { envClient: envClient(LIVE), fileClient: fileClient(OTHER_LIVE) };
    const answers: Record<string, KeyVerdict> = { [LIVE]: "live", [OTHER_LIVE]: "unknown" };
    const choice = chooseShippedKey(sources, verdicts(answers));
    expect(keyWrites(sources, verdicts(answers), choice, override)).toEqual([
      { file: override, name: CLIENT_KEY_VAR, key: LIVE, kind: "override" },
      { file: override, name: SERVER_KEY_VAR, key: LIVE, kind: "override" },
    ]);
  });

  it("writes nothing when the file already carries the key the bundle ships", () => {
    const sources = {
      envClient: envClient(LIVE),
      fileClient: fileClient(LIVE),
      fileServer: fileServer(LIVE),
    };
    const answers: Record<string, KeyVerdict> = { [LIVE]: "live" };
    const choice = chooseShippedKey(sources, verdicts(answers));
    // With no Cloudflare server copy, the server line is still stated: a runtime setting is not one a build can see.
    expect(keyWrites(sources, verdicts(answers), choice, override)).toEqual([
      { file: override, name: SERVER_KEY_VAR, key: LIVE, kind: "override" },
    ]);
  });

  it("states the server's key and URL for a build whose Cloudflare settings hold no server copy", () => {
    // 2026-12-11: the browser carried a live key while the server found none, so signing in worked and the next page
    // said "Missing Supabase environment variable(s)".
    const sources: KeySources = { fileClient: fileClient(LIVE) };
    const answers: Record<string, KeyVerdict> = { [LIVE]: "live" };
    const choice = chooseShippedKey(sources, verdicts(answers));
    expect(serverWrites(choice, sources.envServer, override, "https://example.supabase.co")).toEqual([
      { file: override, name: SERVER_KEY_VAR, key: LIVE, kind: "override" },
      { file: override, name: URL_VAR, key: "https://example.supabase.co", kind: "override" },
    ]);
    expect(sourceUrl("  ")).toBeUndefined();
  });

  it("does not override with a Cloudflare key Supabase could not confirm", () => {
    const sources = { envClient: envClient(OTHER_LIVE), fileClient: fileClient(LIVE) };
    const answers: Record<string, KeyVerdict> = { [LIVE]: "live", [OTHER_LIVE]: "unknown" };
    const choice = chooseShippedKey(sources, verdicts(answers));
    expect(choice).toEqual({ kind: "ship", key: OTHER_LIVE, from: "Cloudflare build environment" });
    // Cloudflare's browser key still ships, so the server is told the same one; no file line is rewritten.
    expect(keyWrites(sources, verdicts(answers), choice, override)).toEqual([
      { file: override, name: SERVER_KEY_VAR, key: OTHER_LIVE, kind: "override" },
    ]);
  });

  it("writes nothing for a blocked or empty build", () => {
    const blocked = chooseShippedKey(
      { envClient: envClient(RETIRED), fileClient: fileClient(LIVE) },
      verdicts({ [LIVE]: "live", [RETIRED]: "retired" }),
    );
    expect(keyWrites({}, () => "retired", blocked, override)).toEqual([]);
    expect(keyWrites({}, () => "retired", { kind: "none" }, override)).toEqual([]);
  });
});

describe("keyVerdict", () => {
  it("calls a 200 live and a 401 or 403 retired", () => {
    expect(keyVerdict({ status: 200 })).toBe("live");
    expect(keyVerdict({ status: 401 })).toBe("retired");
    expect(keyVerdict({ status: 403 })).toBe("retired");
  });

  it("never calls an outage or a rate limit either answer", () => {
    expect(keyVerdict({ unreachable: "fetch failed" })).toBe("unknown");
    expect(keyVerdict({ status: 429 })).toBe("unknown");
    expect(keyVerdict({ status: 503 })).toBe("unknown");
  });
});

describe("withEnvValue", () => {
  it("rewrites one variable and leaves every other line as it was", () => {
    const before = [
      "# Supabase",
      `SUPABASE_URL="https://wkdzqbkzcspkkkttwrpf.supabase.co"`,
      `${CLIENT_KEY_VAR}=${RETIRED}`,
      `VITE_PAYMENTS_CLIENT_TOKEN="pk_live_example"`,
    ].join("\n");
    const after = withEnvValue(before, CLIENT_KEY_VAR, LIVE);
    expect(after).toContain(`SUPABASE_URL="https://wkdzqbkzcspkkkttwrpf.supabase.co"`);
    expect(after).toContain(`VITE_PAYMENTS_CLIENT_TOKEN="pk_live_example"`);
    expect(after).toContain(`\n${CLIENT_KEY_VAR}=${LIVE}\n`);
    expect(after).not.toContain(RETIRED);
  });

  it("writes the variable even when it was wrapped in quotes or prefixed with export", () => {
    expect(withEnvValue(`export ${CLIENT_KEY_VAR}="${RETIRED}"\n`, CLIENT_KEY_VAR, LIVE)).toBe(
      `${CLIENT_KEY_VAR}=${LIVE}\n`,
    );
  });

  it("appends the variable when the file lost the line", () => {
    expect(withEnvValue("SUPABASE_URL=https://example.supabase.co", SERVER_KEY_VAR, LIVE)).toBe(
      `SUPABASE_URL=https://example.supabase.co\n${SERVER_KEY_VAR}=${LIVE}\n`,
    );
    expect(withEnvValue("", SERVER_KEY_VAR, LIVE)).toBe(`${SERVER_KEY_VAR}=${LIVE}\n`);
  });
});

describe("publishableKeysIn / foreignKeys", () => {
  it("finds every distinct publishable key in a bundle", () => {
    const bundle = `apikey:"${LIVE}",x:"${LIVE}",y:"${RETIRED}",url:"https://example.supabase.co"`;
    expect(publishableKeysIn(bundle)).toEqual([LIVE, RETIRED]);
    expect(publishableKeysIn("no key here")).toEqual([]);
  });

  it("names the keys the project does not use", () => {
    expect(foreignKeys([LIVE, RETIRED, RETIRED], LIVE)).toEqual([RETIRED]);
    expect(foreignKeys([LIVE], LIVE)).toEqual([]);
  });
});

describe("serviceKeyKind", () => {
  const secret = "sb_secret_example0000000000000000000000";
  const legacy =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c2lnbmF0dXJl";

  it("calls sb_secret_ the current secret key and a three-part eyJ the legacy JWT", () => {
    expect(serviceKeyKind(secret)).toBe("secret");
    expect(serviceKeyKind(legacy)).toBe("legacy-jwt");
    expect(serviceKeyKind(` ${legacy}\n`)).toBe("legacy-jwt");
  });

  it("calls anything else unknown instead of guessing", () => {
    expect(serviceKeyKind("")).toBe("unknown");
    expect(serviceKeyKind("eyJhbGciOiJIUzI1NiJ9")).toBe("unknown");
    expect(serviceKeyKind("not-a-key")).toBe("unknown");
  });
});

describe("serviceKeySources / legacyServiceKeys", () => {
  const legacy =
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c2lnbmF0dXJl";
  const secret = "sb_secret_example0000000000000000000000";

  it("names the build environment's copy and the env file's copy separately", () => {
    const sources = serviceKeySources(
      { [SERVICE_KEY_VAR]: legacy },
      { [SERVICE_KEY_VAR]: secret },
      { [SERVICE_KEY_VAR]: ".env.local" },
    );
    expect(sources).toEqual([
      { name: SERVICE_KEY_VAR, key: legacy, from: "Cloudflare build environment" },
      { name: SERVICE_KEY_VAR, key: secret, from: ".env.local" },
    ]);
  });

  it("reports nothing where no copy is set", () => {
    expect(serviceKeySources({}, {})).toEqual([]);
    expect(legacyServiceKeys([])).toEqual([]);
  });

  it("warns only about the copies that are the legacy JWT", () => {
    const sources = serviceKeySources(
      { [SERVICE_KEY_VAR]: legacy },
      { [SERVICE_KEY_VAR]: secret },
      { [SERVICE_KEY_VAR]: ".env.local" },
    );
    expect(legacyServiceKeys(sources)).toEqual([
      { name: SERVICE_KEY_VAR, key: legacy, from: "Cloudflare build environment" },
    ]);
    expect(legacyServiceKeys(serviceKeySources({}, { [SERVICE_KEY_VAR]: legacy }))).toEqual([
      { name: SERVICE_KEY_VAR, key: legacy, from: ".env" },
    ]);
  });
});

describe("settingsUrl", () => {
  it("asks the project's own auth settings, with or without a trailing slash", () => {
    expect(settingsUrl("https://wkdzqbkzcspkkkttwrpf.supabase.co")).toBe(
      "https://wkdzqbkzcspkkkttwrpf.supabase.co/auth/v1/settings",
    );
    expect(settingsUrl("https://wkdzqbkzcspkkkttwrpf.supabase.co/")).toBe(
      "https://wkdzqbkzcspkkkttwrpf.supabase.co/auth/v1/settings",
    );
  });
});
