import { useEffect, useState } from "react";
import { ArtistOnboarding } from "@/components/ArtistOnboarding";
import { syncFromCloud, type Onboarding } from "@/lib/artist-profile";
import { useBilling } from "@/hooks/useBilling";
import { hasTier } from "@/lib/plans";

/**
 * The setup walkthrough on any page a brand-new account can land on (founder, 2026-12-09).
 *
 * Signing up from an invite (a split sheet, a contract, an IPI request, a seat) keeps the person on that page, so the
 * workspace's own first-run walkthrough never opened for them and they never reached the step that claims the Genesis
 * Crown. This mounts the same walkthrough there, once, until the account saves its setup. It is the workspace's flow,
 * not a second one: the account's own saved onboarding decides, and saving it is what marks the setup done.
 */
export function FirstRunSetup({ userId }: { userId?: string | undefined }) {
  const { tier } = useBilling(userId);
  const [onboard, setOnboard] = useState<Onboarding | null | undefined>(undefined);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    syncFromCloud(userId)
      .then((o) => {
        if (live) setOnboard(o);
      })
      .catch(() => {
        if (live) setOnboard(null);
      });
    return () => {
      live = false;
    };
  }, [userId]);

  if (!userId || onboard === undefined || onboard?.done) return null;
  return (
    <ArtistOnboarding
      userId={userId}
      open
      firstRun
      canEmbed={hasTier(tier, "plus")}
      onOpenChange={() => {
        // First run: the walkthrough stays until its last step is saved, exactly as it does in the workspace.
      }}
      onSaved={setOnboard}
    />
  );
}
