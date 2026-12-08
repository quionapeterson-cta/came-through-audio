import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getTesterAccess, unlockTesterAccess } from "@/lib/prelaunch.functions";
import {
  IS_PRELAUNCH,
  LOCKED_BY_TESTER,
  TESTER_EVENT,
  readTesterState,
  testerUnlocked,
  writeTesterState,
} from "@/lib/prelaunch";

/**
 * The pre-launch gate for one browser session: whether it is unlocked, and the three ways to change that. Signed-in
 * members are unlocked by definition, so the workspace never meets a lock it can't clear.
 */
export function usePrelaunchGuard() {
  const readAccess = useServerFn(getTesterAccess);
  const approveAccess = useServerFn(unlockTesterAccess);
  // Read in an effect, not during render: the server has no sessionStorage, so a lazy read would break the first paint.
  const [stored, setStored] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [serverApproved, setServerApproved] = useState(false);
  // False until this browser's session has been read, so a page can wait instead of painting the wrong side of the gate
  // (the server has no storage, so its first paint cannot know and a signed-in visitor met the lock for a frame).
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!IS_PRELAUNCH) {
      setReady(true);
      return;
    }
    setStored(readTesterState());
    let alive = true;
    const refresh = async () => {
      const [account, tester] = await Promise.all([
        supabase.auth.getUser(),
        readAccess().catch(() => ({ unlocked: false })),
      ]);
      return { account, tester };
    };
    void refresh()
      .then(({ account, tester }) => {
        if (!alive) return;
        setSignedIn(!!account.data.user);
        setServerApproved(tester.unlocked);
        setReady(true);
      })
      // A failed read leaves this browser on the public view (and the listener still unlocks it on a session), rather
      // than throwing out of the effect.
      .catch(() => {
        if (alive) setReady(true);
      });
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      // Run outside the auth callback so getUser does not contend with the auth lock.
      setTimeout(() => {
        void refresh().then(({ account, tester }) => {
          if (!alive) return;
          setSignedIn(!!account.data.user);
          setServerApproved(tester.unlocked);
        }).catch(() => { if (alive) setSignedIn(false); });
      }, 0);
    });
    // Another part of the page (the passkey on the sign-up card, the banner's Lock) changes the state this hook holds.
    const sync = () => {
      setStored(readTesterState());
      void readAccess().then((access) => {
        if (alive) setServerApproved(access.unlocked);
      }).catch(() => { if (alive) setServerApproved(false); });
    };
    window.addEventListener(TESTER_EVENT, sync);
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
      window.removeEventListener(TESTER_EVENT, sync);
    };
  }, [readAccess]);

  const unlock = useCallback(() => {
    // Clear only the public-view preference. The HTTP-only server session remains the proof of tester access.
    writeTesterState(null);
    setStored(null);
  }, []);

  /** The banner's Lock: show this browser the public view again, session or not. */
  const lock = useCallback(() => {
    writeTesterState(LOCKED_BY_TESTER);
    setStored(LOCKED_BY_TESTER);
  }, []);

  const tryPasskey = useCallback(
    async (value: string) => {
      const result = await approveAccess({ data: { passkey: value } });
      if (!result.ok) return false;
      setServerApproved(true);
      unlock();
      return true;
    },
    [unlock, approveAccess],
  );

  const unlocked = !IS_PRELAUNCH || testerUnlocked(stored, signedIn, serverApproved);
  return {
    isPrelaunch: IS_PRELAUNCH,
    ready,
    unlocked,
    locked: !unlocked,
    signedIn,
    unlock,
    lock,
    tryPasskey,
  };
}
