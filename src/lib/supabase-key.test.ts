import { describe, expect, it } from "vitest";
import {
  CLIENT_KEY_VAR,
  envFileNames,
  EXPECTED_PUBLISHABLE_KEY,
  foreignKeys,
  keyAction,
  keyVerdict,
  keysInUse,
  layerEnvFiles,
  parseEnvFile,
  publishableKeysIn,
  SERVER_KEY_VAR,
  settingsUrl,
  withEnvValue,
  type KeySource,
} from "./supabase-key";

const LIVE = "sb_publishable_liveExampleKey000000000000000000";
const RETIRED = "sb_publishable_retiredExampleKey000000000000";

const fileKey = (key: string): KeySource => ({
  name: CLIENT_KEY_VAR,
  key,
  from: ".env",
  bundle: true,
});
const buildKey = (key: string): KeySource => ({
  name: CLIENT_KEY_VAR,
  key,
  from: "build environment",
  bundle: true,
});
const serverBuildKey = (key: string): KeySource => ({
  name: SERVER_KEY_VAR,
  key,
  from: "build environment",
  bundle: false,
});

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

describe("keysInUse", () => {
  const file = {
    [CLIENT_KEY_VAR]: LIVE,
    [SERVER_KEY_VAR]: LIVE,
    VITE_SUPABASE_URL: "https://wkdzqbkzcspkkkttwrpf.supabase.co",
  };

  it("reads both variables from the committed file when the build environment says nothing", () => {
    expect(keysInUse({}, file)).toEqual([
      { name: CLIENT_KEY_VAR, key: LIVE, from: ".env", bundle: true },
      { name: SERVER_KEY_VAR, key: LIVE, from: ".env", bundle: false },
    ]);
  });

  it("reports the file each variable came from", () => {
    const layered = layerEnvFiles([{ name: ".env.production", text: `${CLIENT_KEY_VAR}=${LIVE}` }]);
    expect(keysInUse({}, layered.values, layered.files)[0]?.from).toBe(".env.production");
  });

  it("lets a build variable win over .env, the way Vite does", () => {
    const sources = keysInUse({ [CLIENT_KEY_VAR]: RETIRED }, file);
    expect(sources).toHaveLength(2);
    expect(sources[0]).toEqual({
      name: CLIENT_KEY_VAR,
      key: RETIRED,
      from: "build environment",
      bundle: true,
    });
    expect(sources[1]).toEqual({
      name: SERVER_KEY_VAR,
      key: LIVE,
      from: ".env",
      bundle: false,
    });
  });

  it("falls back to the server variable for the client, like the app does", () => {
    const sources = keysInUse({}, { [SERVER_KEY_VAR]: LIVE });
    expect(sources).toEqual([{ name: SERVER_KEY_VAR, key: LIVE, from: ".env", bundle: true }]);
  });

  it("reports nothing when neither variable is set", () => {
    expect(keysInUse({}, {})).toEqual([]);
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

describe("keyAction", () => {
  it("keeps a key Supabase accepts, even one the pin has not caught up with", () => {
    expect(keyAction(fileKey(RETIRED), "live", "live")).toBe("keep");
  });

  it("repairs a rewritten file with the pinned key while that key is live", () => {
    expect(keyAction(fileKey(RETIRED), "retired", "live")).toBe("repair");
    expect(keyAction(fileKey(RETIRED), "unknown", "live")).toBe("repair");
  });

  it("stops a dead build variable the browser bundle would carry", () => {
    expect(keyAction(buildKey(RETIRED), "retired", "live")).toBe("fail");
  });

  it("only warns about a dead server copy, which no build here can reach", () => {
    expect(keyAction(serverBuildKey(RETIRED), "retired", "live")).toBe("warn");
    expect(keyAction(serverBuildKey(RETIRED), "unknown", "live")).toBe("keep");
  });

  it("does not stop the build for an unreachable project", () => {
    expect(keyAction(buildKey(RETIRED), "unknown", "live")).toBe("keep");
    expect(keyAction(fileKey(EXPECTED_PUBLISHABLE_KEY), "unknown", "unknown")).toBe("keep");
  });

  it("stops when the pinned key is retired too, since there is nothing safe to write", () => {
    expect(keyAction(fileKey(RETIRED), "retired", "retired")).toBe("fail");
    expect(keyAction(fileKey(RETIRED), "retired", "unknown")).toBe("fail");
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
