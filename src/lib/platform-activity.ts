import { supabase } from "@/integrations/supabase/client";

/**
 * Platform Insights activity logger (founder, 2026-12-06).
 *
 * The log is a side note, never part of the work: every write is fire-and-forget and swallowed, so a missing table, a
 * refused insert or an offline browser can never slow down a page, block a sign-up, stop a split sheet or fail a
 * contract. Nothing in the product reads it back except Admin → Platform Insights, which is a super admin's own view.
 */
export type ActivityEventType =
  "page_view" | "signup" | "tab_view" | "feature_action" | "doc_created" | "invite_sent";

export type PlatformActivity = {
  event_type: ActivityEventType;
  /** The product or tab the event belongs to, e.g. "Split Sheets" or "Platform Insights". */
  module_name?: string | null | undefined;
  page_path?: string | null | undefined;
  product?: string | null | undefined;
  tier?: string | null | undefined;
  source?: string | null | undefined;
  user_role?: string | null | undefined;
};

/** The browser key that lets one visit be counted without identifying the visitor. */
const SESSION_KEY = "cta.platformSession";

/**
 * A random id kept for the life of the browser tab (founder, 2026-12-06): two page views in one visit share it, so
 * "unique sessions" is countable, and it is dropped when the tab closes. It is not a cookie, holds no personal detail
 * and is never matched to an email.
 */
export function activitySessionId(): string | null {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    // Storage blocked: the view still counts, it just cannot be folded into a session.
    return null;
  }
}

/** Phone, tablet or desktop from the viewport the visitor is actually reading on. */
export function activityDeviceType(): "mobile" | "tablet" | "desktop" | "unknown" {
  try {
    const width = window.innerWidth;
    if (!width) return "unknown";
    if (width < 640) return "mobile";
    if (width < 1024) return "tablet";
    return "desktop";
  } catch {
    return "unknown";
  }
}

/** Only the referring site is kept — never the full address, which can carry another site's query terms. */
export function activityReferrer(): string | null {
  try {
    if (!document.referrer) return null;
    const url = new URL(document.referrer);
    if (url.origin === window.location.origin) return null;
    return url.host || null;
  } catch {
    return null;
  }
}

/**
 * Writes one row and returns nothing. Every failure is silent by design: the caller is a page load or a finished
 * action, and a logging problem must never surface as an error to the person using the product.
 */
export async function logPlatformActivity(event: PlatformActivity): Promise<void> {
  try {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id ?? null;
    await supabase.from("platform_activity").insert({
      event_type: event.event_type,
      module_name: event.module_name ?? null,
      page_path: event.page_path ?? window.location.pathname,
      referrer: activityReferrer(),
      device_type: activityDeviceType(),
      session_id: activitySessionId(),
      user_id: userId,
      user_role: event.user_role ?? null,
      tier: event.tier ?? null,
      product: event.product ?? null,
      source: event.source ?? null,
    });
  } catch {
    /* A log that fails is not the visitor's problem. */
  }
}

/** One visit to a public page. Repeated paths in the same visit are separate views, which is what traffic counts. */
export function logPageView(path?: string): void {
  const pagePath = path ?? (typeof window !== "undefined" ? window.location.pathname : null);
  if (!pagePath) return;
  // Admin is staff-only internal work, and the workspace's own tabs are logged as tab views instead.
  if (pagePath.startsWith("/admin")) return;
  void logPlatformActivity({ event_type: "page_view", page_path: pagePath });
}

/** A product, workspace or Admin tab was opened. */
export function trackTabView(
  moduleName: string,
  extra: { tier?: string | null | undefined; user_role?: string | null | undefined } = {},
): void {
  void logPlatformActivity({
    event_type: "tab_view",
    module_name: moduleName,
    tier: extra.tier,
    user_role: extra.user_role,
  });
}

/** A real action finished inside a product: a split invite sent, a contract signed, a template generated. */
export function trackFeatureAction(
  moduleName: string,
  action: string,
  extra: {
    tier?: string | null | undefined;
    user_role?: string | null | undefined;
    event_type?: "feature_action" | "doc_created" | "invite_sent" | undefined;
  } = {},
): void {
  void logPlatformActivity({
    event_type: extra.event_type ?? "feature_action",
    module_name: moduleName,
    source: action,
    tier: extra.tier,
    user_role: extra.user_role,
  });
}
