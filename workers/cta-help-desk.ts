/**
 * Came Through Audio Help Desk — a standalone Cloudflare Worker.
 *
 * It is not one of the email routing workers and shares nothing with them: its own name (`cta-help-desk`) and its own
 * config (`workers/wrangler.toml`). Deploying it changes no Email Routing rule.
 *
 * Deploy (from the repo root):
 *   npx wrangler deploy -c workers/wrangler.toml
 *   npx wrangler secret put GROQ_API_KEY -c workers/wrangler.toml     # once, to switch the main brain on
 *
 * The answer order (founder, 2026-11-29):
 *   1. Groq — `openai/gpt-oss-120b` on Groq's free plan, asked with the Help Desk's own instructions. This answers
 *      almost everything.
 *   2. The help centre — when Groq cannot answer (no key, rate limited, down, a bad reply), the widget answers from its
 *      own knowledge base instead of spending anything. That happens in the app, not here; the Worker only says why in
 *      `reason` (`rate-limited` or `unavailable`) so the widget can name the right one.
 * There is no third stage: the Workers AI fallback was retired on 2026-11-29, so this Worker has no `AI` binding and
 * Cloudflare's neurons stay for contract generation. A question the help centre has nothing for ends at the support
 * ticket.
 *
 * What protects it, in the order it happens:
 *   1. Origin lock   — only camethroughaudio.com (and our preview hosts / a loopback dev server) may call it.
 *   2. Method + size — POST only, one question of at most 500 characters (see src/lib/help-desk-worker.ts).
 *   3. Rate limit    — 20 messages an hour per visitor IP, counted in the Cache API, so one bot cannot spend the day's
 *                      Groq allowance.
 *   4. Answer cache  — a question already answered on that page is served from the Cache API for an hour, so a repeat
 *                      spends nothing. Groq's free plan allows 8,000 tokens a minute and one prompt is about 5,500, so
 *                      repeats are what used to cost the desk its second question in a minute.
 *
 * The rules themselves live in src/lib/help-desk-worker.ts so they are unit-tested alongside the app.
 */
import {
  allowedOrigin,
  ANSWER_CACHE_TTL_SECONDS,
  answerCacheInput,
  answerCacheUrl,
  answerDigest,
  buildMessages,
  GROQ_CHAT_URL,
  GROQ_MODEL,
  groqFailureReason,
  type GroqFailure,
  MAX_MESSAGE_CHARS,
  normaliseHistory,
  normaliseMessage,
  RATE_LIMIT_PER_HOUR,
  rateLimitKey,
  rateLimitVerdict,
  secondsUntilNextWindow,
} from "../src/lib/help-desk-worker";

type Env = { GROQ_API_KEY?: string };

/** Long enough for a real answer, short enough that a stalled provider hands over to the help centre. */
const GROQ_TIMEOUT_MS = 12_000;

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
});

function reply(
  body: unknown,
  status: number,
  origin: string | null,
  extra: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...(origin ? corsHeaders(origin) : {}),
      ...extra,
    },
  });
}

type GroqAnswer = { text: string } | { failure: GroqFailure };

/**
 * Ask Groq, and return its answer or why it could not give one. A failure here is not an error for the member: the app
 * moves on to the help centre. `failure` says whether the free plan's rate limit hit, so the app knows a busy desk from
 * a missing one.
 */
async function askGroq(
  key: string,
  messages: { role: "system" | "user" | "assistant"; content: string }[],
): Promise<GroqAnswer> {
  try {
    const res = await fetch(GROQ_CHAT_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages,
        max_completion_tokens: 500,
        temperature: 0.25,
      }),
      signal: AbortSignal.timeout(GROQ_TIMEOUT_MS),
    });
    if (!res.ok) {
      // Logged for `wrangler tail`. 429 means the free plan's tokens-per-minute allowance is spent for now.
      console.error("help-desk groq failed", res.status, (await res.text()).slice(0, 300));
      return { failure: groqFailureReason(res.status) };
    }
    const data = (await res.json()) as { choices?: { message?: { content?: unknown } }[] };
    const text = data.choices?.[0]?.message?.content;
    return typeof text === "string" && text.trim()
      ? { text: text.trim() }
      : { failure: "unavailable" };
  } catch (error) {
    console.error("help-desk groq failed", error instanceof Error ? error.message : String(error));
    return { failure: "unavailable" };
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin");
    const referer = request.headers.get("Referer");

    // 1. Origin lock. Refused before anything is counted or any Groq request is spent. Pass no origin on the refusal:
    //    an Access-Control-Allow-Origin header on a 403 would echo a domain we just rejected.
    if (!allowedOrigin(origin, referer)) return reply({ error: "Forbidden" }, 403, null);
    const allowed = origin as string;

    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: corsHeaders(allowed) });
    if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405, allowed);

    // 2. One question at a time, within the length cap.
    let body: { message?: unknown; currentRoute?: unknown; history?: unknown };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return reply({ error: "Send a JSON body with a message." }, 400, allowed);
    }
    const message = normaliseMessage(body.message);
    if (!message) {
      return reply(
        { error: `Send a question of up to ${MAX_MESSAGE_CHARS} characters.` },
        400,
        allowed,
      );
    }

    // 3. Per-IP, per-hour cap in the Cache API. A cache miss or a cold colo starts that IP at zero for the window.
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const now = Date.now();
    const cache = caches.default;
    const key = new Request(rateLimitKey(ip, now), { method: "GET" });
    const hit = await cache.match(key);
    const used = hit ? Number.parseInt(await hit.text(), 10) || 0 : 0;
    const verdict = rateLimitVerdict(used);
    if (!verdict.allowed) {
      return reply({ error: "Too many messages. Try again later." }, 429, allowed, {
        "Retry-After": String(secondsUntilNextWindow(now)),
        "X-RateLimit-Limit": String(RATE_LIMIT_PER_HOUR),
        "X-RateLimit-Remaining": "0",
      });
    }
    await cache.put(
      key,
      new Response(String(used + 1), {
        headers: { "cache-control": "max-age=3600", "content-type": "text/plain" },
      }),
    );

    const currentRoute = typeof body.currentRoute === "string" ? body.currentRoute : "";
    const history = normaliseHistory(body.history);
    const messages = buildMessages({ message, currentRoute, history });
    // The verdict was read before this message was counted, so the visitor has one fewer left than it says.
    const remaining = { "X-RateLimit-Remaining": String(Math.max(verdict.remaining - 1, 0)) };

    // 4. A question already answered on this page is answered again for free: the free plan's 8,000 tokens a minute are
    //    for questions nobody has asked yet. The reply is byte-for-byte the shape a Groq answer has.
    const cacheKey = new Request(
      answerCacheUrl(await answerDigest(answerCacheInput({ message, currentRoute, history }))),
      { method: "GET" },
    );
    const answered = await cache.match(cacheKey);
    if (answered) {
      const stored = (await answered.json()) as { reply?: unknown };
      if (typeof stored.reply === "string" && stored.reply.trim())
        return reply({ reply: stored.reply, source: "groq" }, 200, allowed, {
          ...remaining,
          "X-Help-Desk-Answer": "cached",
        });
    }

    // 5. The main brain: Groq. No key yet, or a busy day, is answered with an honest 503 — the app then uses the help
    //    centre, so nothing the member sees ever breaks. A rate limit carries its own reason, so the app can answer from
    //    the help centre and say the desk is at its limit instead of telling the visitor it is gone.
    const groqKey = (env.GROQ_API_KEY ?? "").trim();
    if (!groqKey) {
      return reply(
        { error: "The Help Desk is not configured yet.", reason: "unconfigured" },
        503,
        allowed,
      );
    }
    const groq = await askGroq(groqKey, messages);
    if ("failure" in groq) {
      return reply(
        {
          error:
            groq.failure === "rate-limited"
              ? "The Help Desk has hit its limit for now."
              : "The Help Desk is unavailable right now.",
          reason: groq.failure,
        },
        503,
        allowed,
      );
    }
    await cache.put(
      cacheKey,
      new Response(JSON.stringify({ reply: groq.text }), {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": `max-age=${ANSWER_CACHE_TTL_SECONDS}`,
        },
      }),
    );
    return reply({ reply: groq.text, source: "groq" }, 200, allowed, {
      ...remaining,
      "X-Help-Desk-Answer": "groq",
    });
  },
};
