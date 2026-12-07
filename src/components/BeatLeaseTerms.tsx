import { Check, FileAudio, Minus } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCents } from "@/lib/journal";
import { BEAT_LEASE_TERMS, type BeatLeaseTerms } from "@/lib/beat-lease-terms";

/**
 * The lease a buyer picked, in plain words, before they pay (founder, 2026-12-07). Public page only: the signing-in and
 * checkout happen in the workspace, so the button here carries the buyer to the same beat there.
 */
export function BeatLeaseTermsDialog({
  terms,
  priceCents,
  beatTitle,
  beatId,
  signedIn,
  next,
  onClose,
}: {
  terms: BeatLeaseTerms | null;
  priceCents: number;
  beatTitle: string;
  beatId: string;
  signedIn: boolean;
  next: string;
  onClose: () => void;
}) {
  // The copy is written for every tier once; a dialog with no tier is simply closed.
  const copy = terms ? BEAT_LEASE_TERMS[terms.tier] : null;
  return (
    <Dialog open={!!copy} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-[#FFD700]/25 bg-[#111] text-[#E5E4E2] sm:max-w-lg">
        {copy ? (
          <>
            <DialogHeader>
              <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#FFD700]">
                {copy.exclusive ? "Exclusive" : "Lease"}
              </p>
              <DialogTitle className="text-left text-2xl font-black text-[#E5E4E2]">
                {copy.name}
              </DialogTitle>
              <DialogDescription className="text-left text-[#E5E4E2]/70">
                {copy.summary}
              </DialogDescription>
            </DialogHeader>

            <div className="flex items-center justify-between rounded-xl border border-[#FFD700]/25 bg-[#FFD700]/10 px-3 py-2">
              <span className="text-sm font-semibold">{beatTitle}</span>
              <span className="font-mono text-lg font-black text-[#FFD700]">
                {formatCents(priceCents)}
              </span>
            </div>

            <section aria-label="What you receive">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#E5E4E2]/50">
                What you receive
              </h3>
              <ul className="mt-2 space-y-1.5">
                {copy.files.map((file) => (
                  <li key={file} className="flex items-start gap-2 text-sm">
                    <FileAudio className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD700]" />
                    {file}
                  </li>
                ))}
              </ul>
            </section>

            <section aria-label="What the license allows">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#E5E4E2]/50">
                You may
              </h3>
              <ul className="mt-2 space-y-1.5">
                {copy.may.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    {line}
                  </li>
                ))}
              </ul>
            </section>

            <section aria-label="What the license does not allow">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#E5E4E2]/50">
                Not included
              </h3>
              <ul className="mt-2 space-y-1.5">
                {copy.mayNot.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-sm text-[#E5E4E2]/75">
                    <Minus className="mt-0.5 h-4 w-4 shrink-0 text-[#E5E4E2]/40" />
                    {line}
                  </li>
                ))}
              </ul>
            </section>

            <p className="text-[11px] leading-snug text-[#E5E4E2]/50">
              The license is issued in your legal name with your PRO and IPI. Payment is handled by
              Stripe, and the exact rights are the ones in the license or agreement you receive
              after payment.
            </p>

            <DialogFooter className="gap-2">
              <Button variant="ghost" className="text-[#E5E4E2]/70" onClick={onClose}>
                Keep looking
              </Button>
              {signedIn ? (
                <Button asChild className="bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                  <Link to="/workspace" search={{ tab: "journal", journal: "beats", beat: beatId }}>
                    License it in your journal
                  </Link>
                </Button>
              ) : (
                <Button asChild className="bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                  <Link to="/login" search={{ next }}>
                    Create a free account to license this beat
                  </Link>
                </Button>
              )}
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
