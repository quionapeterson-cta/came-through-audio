import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/**
 * The signed-in member, held once for the whole app. Every page asks the same question, and each `getUser()` call is a
 * round trip to the auth server that can be slow or miss for a moment — a page that gates on `loading` then sat on
 * "Loading…" until a reload hit a faster answer (founder, 2026-12-13). One read serves every page now, and the first
 * answer is written down, so a second slow read never blanks a page that had already settled.
 */
let current: User | null = null;
let settled = false;
let read: Promise<void> | null = null;
const listeners = new Set<(user: User | null) => void>();

function publish(user: User | null) {
  current = user;
  settled = true;
  for (const l of listeners) l(user);
}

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

/**
 * A failed read (offline, blocked storage) must still end the wait, so it falls back to the session in this browser
 * before anyone is called signed out. The auth listener in each hook still signs the member in the moment a session
 * arrives, so even a wrong answer here corrects itself.
 */
function firstRead(): Promise<void> {
  if (read) return read;
  read = supabase.auth
    .getUser()
    .then(async ({ data }) => data.user ?? (await heldSession()))
    .catch(heldSession)
    .then((user) => publish(user))
    .catch(() => publish(null));
  return read;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(current);
  const [loading, setLoading] = useState(!settled);

  useEffect(() => {
    let alive = true;
    const onChange = (next: User | null) => {
      if (alive) setUser(next);
    };
    listeners.add(onChange);
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (!alive) return;
      setUser(session?.user ?? null);
      setLoading(false);
    });
    const end = () => {
      if (alive) setLoading(false);
    };
    if (settled) end();
    else void firstRead().then(end);
    return () => {
      alive = false;
      listeners.delete(onChange);
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user, loading };
}
