import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Mail, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fixSignerEmail,
  listSignerEmails,
  type SignerEmailRow,
} from "@/lib/contract-party-email.functions";

export const Route = createFileRoute("/admin_/party-emails")({
  head: () => ({
    meta: [
      { title: "Signer Emails — Came Through Audio" },
      {
        name: "description",
        content: "Fix a signer's email on a company agreement that is already out for signature.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PartyEmailsPage,
});

const day = (d: string) =>
  new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/**
 * The way back from a typo (founder, 2026-11-28). A company agreement's parties are frozen once it goes out for
 * signature, so a wrong address used to mean starting over — and on a release with several signers, it meant the gift
 * could never find that person. Anyone who has already signed is shown read-only: their signature is tied to the
 * address they signed with.
 */
function PartyEmailsPage() {
  const list = useServerFn(listSignerEmails);
  const fix = useServerFn(fixSignerEmail);
  const [rows, setRows] = useState<SignerEmailRow[]>();
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string>();

  const load = () => {
    setError("");
    list()
      .then(setRows)
      .catch((e: Error) => {
        setError(e.message);
        setRows([]);
      });
  };
  useEffect(() => {
    void load();
  }, []);

  const save = async (r: SignerEmailRow) => {
    setBusy(r.partyId);
    try {
      const res = await fix({ data: { partyId: r.partyId, email: drafts[r.partyId] ?? r.email } });
      toast.success(
        res.changed
          ? `${r.name} is now invited at ${res.email}. Send their signature request again.`
          : `${res.email} is unchanged.`,
      );
      setDrafts((d) => {
        const next = { ...d };
        delete next[r.partyId];
        return next;
      });
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That email couldn't be saved.");
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-6 py-5">
        <BrandLogo />
        <Link to="/admin" className="text-sm font-semibold text-muted-foreground hover:text-foreground">
          Back to Admin
        </Link>
      </header>
      <main className="mx-auto max-w-4xl px-6 pb-16">
        <h1 className="text-2xl font-bold">Signer emails</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          A company agreement's parties lock the moment it goes out for signature. If an address was typed
          wrong, fix it here: the signer gets their signature request at the corrected address, and a launch
          gift can find their account afterwards.
        </p>

        {error ? (
          <div className="mt-6 flex items-start gap-2 rounded-xl border border-border p-4">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{error}</p>
          </div>
        ) : !rows ? (
          <p className="mt-6 flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading the agreements out for signature…
          </p>
        ) : rows.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground">
            Nothing is out for signature right now.
          </p>
        ) : (
          <ul className="mt-6 grid gap-3">
            {rows.map((r) => {
              const signed = !!r.signedAt;
              const value = drafts[r.partyId] ?? r.email;
              return (
                <li key={r.partyId} className="rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{r.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.role} · {r.contractTitle}
                      </p>
                    </div>
                    {r.signedAt ? (
                      <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                        <Check className="h-3.5 w-3.5" />
                        Signed {day(r.signedAt)} · address locked
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Input
                      className="max-w-sm"
                      type="email"
                      value={value}
                      disabled={signed}
                      aria-label={`${r.name}'s email`}
                      onChange={(e) =>
                        setDrafts((d) => ({ ...d, [r.partyId]: e.target.value }))
                      }
                    />
                    {signed ? (
                      <span className="text-xs text-muted-foreground">
                        Their signature is tied to this address.
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        disabled={busy === r.partyId || value.trim().toLowerCase() === r.email.toLowerCase()}
                        onClick={() => void save(r)}
                      >
                        {busy === r.partyId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Mail className="h-4 w-4" />
                        )}
                        Save email
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
