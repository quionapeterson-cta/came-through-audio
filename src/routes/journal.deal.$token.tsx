import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, DollarSign, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { formatCents } from "@/lib/journal";
import { acceptProducerDealInvite, getProducerDealInvite } from "@/lib/journal.functions";

export const Route = createFileRoute("/journal/deal/$token")({
  head: () => ({
    meta: [
      { title: "A producer deal room — Came Through Audio" },
      {
        name: "description",
        content: "Open the private deal room a Came Through Audio songwriter shared with you.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DealInvitePage,
});

/** The producer's way into a private room. Signing in links the room to their account; nothing else is exposed here. */
function DealInvitePage() {
  const { token } = Route.useParams();
  const { user, loading } = useAuth();
  const load = useServerFn(getProducerDealInvite);
  const accept = useServerFn(acceptProducerDealInvite);
  const [invite, setInvite] = useState<Awaited<ReturnType<typeof load>> | null>(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    void load({ data: { token } })
      .then((next) => {
        setInvite(next);
        if (!loading && !user) sessionStorage.setItem("cta.journal.deal", token);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "That deal link couldn't be opened."),
      );
  }, [loading, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const join = async () => {
    setJoining(true);
    try {
      const joined = await accept({ data: { token } });
      sessionStorage.removeItem("cta.journal.deal");
      toast.success("You're in the deal room.");
      window.location.assign(`/workspace?tab=journal&journal=deals&deal=${joined.dealId}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't join that room.");
      setJoining(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b0b0b] px-4 py-12 text-[#E5E4E2]">
      <div className="w-full max-w-lg rounded-3xl border border-[#FFD700]/30 bg-[#111] p-6 shadow-2xl sm:p-9">
        <div className="flex justify-center">
          <BrandLogo />
        </div>
        {error ? (
          <>
            <h1 className="mt-6 text-center text-2xl font-bold">This room isn't open</h1>
            <p className="mt-2 text-center text-sm text-[#E5E4E2]/70">{error}</p>
            <div className="mt-6 flex justify-center">
              <Link to="/">
                <Button variant="outline">Back to Came Through Audio</Button>
              </Link>
            </div>
          </>
        ) : !invite ? (
          <div className="flex min-h-40 items-center justify-center text-[#E5E4E2]/70">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Opening the room…
          </div>
        ) : (
          <>
            <p className="mt-6 text-center text-[10px] font-bold uppercase tracking-[0.3em] text-[#FFD700]">
              Private producer deal
            </p>
            <h1 className="mt-3 text-center text-2xl font-black leading-tight sm:text-3xl">
              {invite.artistName} has a song for you
            </h1>
            <p className="mt-2 text-center text-xl font-semibold text-[#4D8CFF]">
              “{invite.songTitle}”
            </p>
            <div className="mt-5 rounded-xl border border-white/10 p-4 text-center">
              <DollarSign className="mx-auto h-5 w-5 text-[#FFD700]" />
              <p className="mt-1 text-2xl font-black">{formatCents(invite.offerCents)}</p>
              <p className="text-xs text-[#E5E4E2]/60">
                {invite.licenseType.replace(/_/g, " ")} license · {invite.status.replace(/_/g, " ")}
              </p>
            </div>
            <p className="mt-4 text-center text-xs text-[#E5E4E2]/60">
              The room carries only what the songwriter chose to share. Payment is held in escrow
              until you deliver the stems and they approve them.
            </p>
            {loading ? (
              <div className="mt-6 flex justify-center">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : user ? (
              <Button
                className="mt-6 w-full bg-[#004AAD] text-white hover:bg-[#004AAD]/90"
                disabled={joining}
                onClick={() => void join()}
              >
                {joining ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}{" "}
                Enter the deal room
              </Button>
            ) : (
              <>
                <Link to="/login" className="mt-6 block">
                  <Button className="w-full bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                    Log in or create a free account
                  </Button>
                </Link>
                <p className="mt-3 text-center text-xs text-[#E5E4E2]/60">
                  This link stays live. Sign in, then open it again to enter in one tap.
                </p>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
