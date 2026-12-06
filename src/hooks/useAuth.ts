import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * The session this browser already holds. `getUser()` asks the auth server, and in the moment after a sign-in that
 * answer can come back empty — a page that gates on `user` read it as "signed out" and sent the member back to the
 * log-in form, so a tester had to sign in twice (founder, 2026-12-06). A held session settles it without a round trip.
 */
async function heldSession(): Promise<User | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user ?? null;
  } catch {
    return null;
  }
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const settle = (next: User | null) => {
      if (!alive) return;
      setUser(next);
      setLoading(false);
    };
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });
    // No user from the auth server falls back to the session in this browser before anyone is called signed out, and a
    // failed first read (offline, a blip on the way to the auth server) must still end the wait: without that the flag
    // stayed true and every page that gates on it sat on "Loading…" until the tab was reloaded. The listener above
    // still signs the member in the moment a session arrives.
    void supabase.auth
      .getUser()
      .then(async ({ data }) => data.user ?? (await heldSession()))
      .catch(heldSession)
      .then(settle)
      .catch(() => settle(null));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user, loading };
}
