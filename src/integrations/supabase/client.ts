// LOCKED: ENV-ONLY SUPABASE CLIENT (sb_publishable_*) - DO NOT HARDCODE KEYS
// The one browser Supabase client (founder, 2026-12-11). Its URL and its public key come from the build's environment
// only — `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (`VITE_SUPABASE_ANON_KEY` is read as a second name for
// the same key). No key value is written in this file or anywhere else in the repo: Cloudflare's build variables are the
// one copy, and the server's secret key (`sb_secret_…`) must never reach anything this file builds.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { brokeredPreviewStorage } from "./previewAuthStorage";

/** The browser's public key. `anon` is the older name for the same rotation, so either variable may hold it. */
function browserKey(env: Record<string, string | undefined>): string | undefined {
  const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"]?.trim() || env["VITE_SUPABASE_ANON_KEY"]?.trim();
  return key || undefined;
}

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

/** A key this client must refuse: a retired `eyJ…` JWT, or the secret key that belongs on the server alone. */
function keyProblem(key: string): string | undefined {
  if (key.startsWith("sb_secret_")) return "this browser was given the secret key; put the publishable key here";
  if (key.startsWith("sb_publishable_")) return undefined;
  if (key.startsWith("eyJ") && key.split(".").length === 3)
    return "this browser was given a legacy eyJ key, which Supabase is retiring; use the sb_publishable_ key";
  return "the key is not an sb_publishable_ key";
}

// The public URL can be reachable only from the browser, so server requests go to the runtime URL of the same backend.
function serverSupabaseUrl(publicUrl: string, supabaseKey: string): string | undefined {
  if (typeof window !== "undefined" || typeof process === "undefined") return undefined;
  const serverUrl = process.env["SUPABASE_URL"]?.replace(/\/+$/, "");
  const serverKey = process.env["SUPABASE_PUBLISHABLE_KEY"]?.trim();
  if (!serverUrl || serverUrl === publicUrl || serverKey !== supabaseKey) return undefined;
  return serverUrl;
}

function createSupabaseFetch(supabaseUrl: string, supabaseKey: string): typeof fetch {
  const publicUrl = supabaseUrl.replace(/\/+$/, "");
  const serverUrl = serverSupabaseUrl(publicUrl, supabaseKey);
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );

    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    // New Supabase API keys are opaque strings, not bearer JWTs.
    if (
      isNewSupabaseApiKey(supabaseKey) &&
      headers.get("Authorization") === `Bearer ${supabaseKey}`
    ) {
      headers.delete("Authorization");
    }

    headers.set("apikey", supabaseKey);
    if (serverUrl) {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.startsWith(`${publicUrl}/`)) {
        const target = serverUrl + url.slice(publicUrl.length);
        const request =
          typeof input === "string" || input instanceof URL ? target : new Request(target, input);
        return fetch(request, { ...init, headers }).then(sessionGuard);
      }
    }
    return fetch(input, { ...init, headers }).then(sessionGuard);
  };
}

/** Called by the client once it exists, after the fetch above has already been built. */
let sessionGuard: (response: Response) => Promise<Response> = (response) => Promise.resolve(response);

/**
 * Supabase's own storage keys all start with `sb-`, so the ones a retired key or a dead refresh token leaves behind are
 * the ones cleared here. Everything the app keeps in this browser is `cta.*` and stays (`cta.loginEmail`, the sticker
 * bar, the journal cover), so a reset never throws away a member's own choices.
 */
export const STALE_AUTH_PREFIX = "sb-";

/** The `sb-` keys in one storage, or none when the browser blocks storage. */
export function staleAuthKeys(storage: Pick<Storage, "length" | "key"> | undefined): string[] {
  if (!storage) return [];
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(STALE_AUTH_PREFIX)) keys.push(key);
  }
  return keys;
}

function clearStaleAuth(storage: Pick<Storage, "length" | "key" | "removeItem"> | undefined): number {
  const keys = staleAuthKeys(storage);
  for (const key of keys) {
    try {
      storage?.removeItem(key);
    } catch {
      /* the browser refused; nothing else can be done from here */
    }
  }
  return keys.length;
}

/**
 * An answer that means this browser's session is no longer accepted: a key Supabase does not know, or a session, refresh
 * token or JWT it has retired. The refresh call answers **400** with `Invalid Refresh Token` (2026-12-11: a real stale
 * session came back 400 and only 401 was checked, so the reset never fired), so the wording is what decides it, not the
 * status. A wrong password is also 400 but says `invalid_credentials`, and must never match.
 */
export function isDeadKeyFailure(status: number | undefined, text: string): boolean {
  if (/invalid api key|unregistered api key|no api key found/i.test(text)) return true;
  if (/invalid jwt|jwt expired|invalid refresh token|refresh token not found|refresh_token_not_found/i.test(text))
    return true;
  return status === 401 && /token|expired|revoked|session/i.test(text) && !/invalid_credentials/i.test(text);
}

/** Marks "this has run", so the reload below happens once per page load rather than on every failed request. */
let reloadedAfterPurge = false;

/**
 * Clears a session this browser can no longer use and empties the client's own copy of it, so the next request starts
 * clean and the member sees the sign-in form instead of a sign-in that fails forever (founder, 2026-12-11: rotating from
 * a legacy JWT key to `sb_publishable_` leaves a session Supabase no longer accepts in the browser).
 */
async function purgeStaleSession(
  client: ReturnType<typeof createSupabaseClient>,
  reason: string,
): Promise<void> {
  console.warn(`[auth] Cleared a stale session in this browser: ${reason}`);
  try {
    await client.auth.signOut({ scope: "local" });
  } catch {
    /* the session is already unusable; the removal below is the real reset */
  }
  if (typeof window === "undefined") return;
  const local = clearStaleAuth(safeStorage(() => window.localStorage));
  const session = clearStaleAuth(safeStorage(() => window.sessionStorage));
  if (local + session > 0 && !reloadedAfterPurge) {
    reloadedAfterPurge = true;
    // The pages that read a session before they render take it again once, so the form is the first thing shown.
    if (window.location.pathname !== "/login") window.location.reload();
  }
}

function safeStorage<T extends Storage>(storage: () => T): T | undefined {
  try {
    return storage();
  } catch {
    return undefined;
  }
}

function createSupabaseClient() {
  // Use import.meta.env for client-side (Vite build-time replacement)
  // Fall back to process.env for SSR (server-side rendering)
  const SUPABASE_URL = (import.meta.env["VITE_SUPABASE_URL"] || process.env["SUPABASE_URL"])?.trim();
  const SUPABASE_PUBLISHABLE_KEY =
    browserKey(import.meta.env as Record<string, string | undefined>) ||
    browserKey(process.env as Record<string, string | undefined>);

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    const missing = [
      ...(!SUPABASE_URL ? ["VITE_SUPABASE_URL"] : []),
      ...(!SUPABASE_PUBLISHABLE_KEY ? ["VITE_SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    // The diagnostic names the missing variable for an engineer; the message a visitor could see never does.
    console.error(`[config] Missing environment variable(s): ${missing.join(", ")}`);
    throw new Error("The service isn't configured yet. Please try again later.");
  }

  const problem = keyProblem(SUPABASE_PUBLISHABLE_KEY);
  if (problem) {
    // A key of the wrong kind is a configuration fault, not a member's fault: name it in the log and say nothing on screen.
    console.error(
      `[config] VITE_SUPABASE_PUBLISHABLE_KEY is not usable: ${problem}. No sign-in can work until the build's ` +
        "variable holds the project's sb_publishable_ key (Cloudflare → Settings → Build).",
    );
    if (SUPABASE_PUBLISHABLE_KEY.startsWith("eyJ")) {
      // A retired JWT cannot sign in, so the page fails the same way on every try; say so once and stop.
      throw new Error("The service isn't configured yet. Please try again later.");
    }
  }

  const client = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY),
    },
    auth: {
      storage: brokeredPreviewStorage(),
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  if (typeof window !== "undefined") {
    // A key this build no longer holds, or a refresh token Supabase has already rotated away, arrives as a failed request:
    // the session is dropped and the member signs in again rather than meeting a form that can never work.
    // Every failed answer is read, a 400 included: the refresh call that hands back a retired token answers 400.
    sessionGuard = async (response) => {
      if (!response.ok) {
        const text = await response
          .clone()
          .text()
          .catch(() => "");
        if (isDeadKeyFailure(response.status, text)) {
          await purgeStaleSession(client, `refused with ${response.status}`);
        }
      }
      return response;
    };
    client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" && !session) void purgeStaleSession(client, "signed out");
    });
  }

  return client;
}

let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    if (!_supabase) _supabase = createSupabaseClient();
    return Reflect.get(_supabase, prop, receiver);
  },
});
