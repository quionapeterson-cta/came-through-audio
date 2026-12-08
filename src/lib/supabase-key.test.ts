import { describe, expect, it } from "vitest";
import {
  CLIENT_KEY_VAR,
  keyVerdict,
  keysInUse,
  parseEnvFile,
  SERVER_KEY_VAR,
  settingsUrl,
} from "./supabase-key";

const LIVE = "sb_publishable_liveExampleKey000000000000000000";
const RETIRED = "sb_publishable_retiredExampleKey000000000000";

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

describe("keysInUse", () => {
  const file = {
    [CLIENT_KEY_VAR]: LIVE,
    [SERVER_KEY_VAR]: LIVE,
    VITE_SUPABASE_URL: "https://wkdzqbkzcspkkkttwrpf.supabase.co",
  };

  it("reads the committed file when the build environment says nothing", () => {
    const sources = keysInUse({}, file);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toEqual({ name: CLIENT_KEY_VAR, key: LIVE, from: ".env" });
  });

  it("lets a build variable win over .env, the way Vite does", () => {
    const sources = keysInUse({ [CLIENT_KEY_VAR]: RETIRED }, file);
    expect(sources).toHaveLength(2);
    expect(sources[0]).toEqual({ name: CLIENT_KEY_VAR, key: RETIRED, from: "build environment" });
    expect(sources[1]).toEqual({ name: SERVER_KEY_VAR, key: LIVE, from: ".env" });
  });

  it("falls back to the server variable for the client, like the app does", () => {
    const sources = keysInUse({}, { [SERVER_KEY_VAR]: LIVE });
    expect(sources).toEqual([{ name: SERVER_KEY_VAR, key: LIVE, from: ".env" }]);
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
