import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Music, Users } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import {
  acceptJournalInvite,
  getJournalInvite,
  type JournalInviteView,
} from "@/lib/journal.functions";

export const Route = createFileRoute("/journal/invite/$token")({
  head: () => ({
    meta: [
      { title: "Join a collaboration — Came Through Audio" },
      {
        name: "description",
        content: "Open the song a Came Through Audio songwriter shared with you.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: JournalInvitePage,
});

/**
 * The free acquisition gate: a co-writer lands here from the email, sees the song, and joins with a free account.
 * Nothing about the lyrics is shown until they are signed in and the invite is accepted.
 */
function JournalInvitePage() {
  const { token } = Route.useParams();
  const { user, loading } = useAuth();
  const load = useServerFn(getJournalInvite);
  const accept = useServerFn(acceptJournalInvite);
  const [invite, setInvite] = useState<JournalInviteView | null>(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    void load({ data: { token } })
      .then(setInvite)
      .catch((e) => setError(e instanceof Error ? e.message : "That invite couldn't be opened."));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A signed-out visitor signs in first; the token waits here so the journal can finish the join on its next open.
  useEffect(() => {
    if (!loading && !user && invite) sessionStorage.setItem("cta.journal.invite", token);
  }, [loading, user, invite, token]);

  const join = async () => {
    setJoining(true);
    try {
      const joined = await accept({ data: { token } });
      sessionStorage.removeItem("cta.journal.invite");
      toast.success("You're on the song. It is under Shared With Me in your journal.");
      window.location.assign(`/workspace?tab=learn&journal=journal&song=${joined.songId}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't join that song.");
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
            <h1 className="mt-6 text-center text-2xl font-bold">This link isn't open</h1>
            <p className="mt-2 text-center text-sm text-[#E5E4E2]/70">{error}</p>
            <div className="mt-6 flex justify-center">
              <Link to="/">
                <Button variant="outline">Back to Came Through Audio</Button>
              </Link>
            </div>
          </>
        ) : !invite ? (
          <div className="flex min-h-40 items-center justify-center text-[#E5E4E2]/70">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Opening the invite…
          </div>
        ) : (
          <>
            <p className="mt-6 text-center text-[10px] font-bold uppercase tracking-[0.3em] text-[#FFD700]">
              Your first stop before distribution
            </p>
            <h1 className="mt-3 text-center text-2xl font-black leading-tight sm:text-3xl">
              {invite.artistName} invited you to write
            </h1>
            <p className="mt-2 text-center text-xl font-semibold text-[#4D8CFF]">
              “{invite.songTitle}”
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2 text-center text-sm">
              <div className="rounded-xl border border-white/10 p-3">
                <Users className="mx-auto h-4 w-4 text-[#FFD700]" />
                <p className="mt-1 font-bold">{invite.share}%</p>
                <p className="text-xs text-[#E5E4E2]/60">proposed share</p>
              </div>
              <div className="rounded-xl border border-white/10 p-3">
                <Music className="mx-auto h-4 w-4 text-[#FFD700]" />
                <p className="mt-1 font-bold">
                  {invite.permission === "edit" ? "Can edit" : "View & comment"}
                </p>
                <p className="text-xs text-[#E5E4E2]/60">permission</p>
              </div>
            </div>
            <p className="mt-5 text-center text-xs text-[#E5E4E2]/60">
              The journal is free. Accepting attaches this one song to your own journal under Shared
              With Me — never the rest of their book.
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
                Join Collaboration Session
              </Button>
            ) : (
              <>
                <Link to="/login" className="mt-6 block">
                  <Button className="w-full bg-[#004AAD] text-white hover:bg-[#004AAD]/90">
                    Log in or create a free account
                  </Button>
                </Link>
                <p className="mt-3 text-center text-xs text-[#E5E4E2]/60">
                  This invite stays on this link. Sign in, then open it again to join in one tap.
                </p>
              </>
            )}
            {invite.status === "accepted" ? (
              <p className="mt-3 rounded-lg border border-[#FFD700]/30 p-2 text-center text-xs text-[#FFD700]">
                This invite has already been accepted. Log in with the account that joined to open
                the song.
              </p>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
