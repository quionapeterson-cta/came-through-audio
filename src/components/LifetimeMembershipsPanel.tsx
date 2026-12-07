import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Infinity as InfinityIcon, Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  grantLifetimeMembership,
  listLifetimeMemberships,
  revokeLifetimeMembership,
} from "@/lib/lifetime.functions";
import {
  LIFETIME_NOTE_MAX,
  LIFETIME_TIERS,
  lifetimeTierLabel,
  type LifetimeTier,
} from "@/lib/lifetime-memberships";

const QUERY = ["lifetime-memberships"];
const day = (iso: string) => new Date(iso).toLocaleDateString();

/**
 * Admin → Billing → Lifetime memberships (super admins only): give an existing free or paid account a plan that never
 * renews, and revoke one given by mistake. The server checks the super-admin role on every call; this panel is only the
 * face of that check.
 */
export function LifetimeMembershipsPanel() {
  const fetchGrants = useServerFn(listLifetimeMemberships);
  const grant = useServerFn(grantLifetimeMembership);
  const revoke = useServerFn(revokeLifetimeMembership);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: QUERY, queryFn: () => fetchGrants() });
  const [email, setEmail] = useState("");
  const [tier, setTier] = useState<LifetimeTier>("management");
  const [note, setNote] = useState("");

  const give = useMutation({
    mutationFn: () =>
      grant({ data: { email: email.trim(), tier, note: note.trim() || undefined } }),
    onSuccess: (r) => {
      toast.success(
        r.emailed
          ? `Lifetime ${r.tier} is active, and the member has been emailed.`
          : `Lifetime ${r.tier} is active. The email didn't go out — tell them yourself.`,
      );
      setEmail("");
      setNote("");
      void qc.invalidateQueries({ queryKey: QUERY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't give that membership."),
  });

  const takeBack = useMutation({
    mutationFn: (id: string) => revoke({ data: { id } }),
    onSuccess: () => {
      toast.success("Membership revoked. The account goes back to the plan it pays for.");
      void qc.invalidateQueries({ queryKey: QUERY });
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Couldn't revoke that membership."),
  });

  const live = (q.data ?? []).filter((r) => !r.revokedAt);
  const past = (q.data ?? []).filter((r) => r.revokedAt);

  return (
    <section className="mt-8 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <InfinityIcon className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-bold">Lifetime memberships</h2>
        <Badge variant="secondary">{live.length} active</Badge>
      </div>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        A lifetime plan has no price, no renewal and no end date. It never appears as a payment or a
        subscription, so billing never charges or cancels it, and it works in either payment mode.
        The member needs an account first.
      </p>

      <form
        className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (email.trim()) give.mutate();
        }}
      >
        <label className="text-xs font-semibold text-muted-foreground">
          Member's email
          <Input
            className="mt-1"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="member@example.com"
            required
          />
        </label>
        <label className="text-xs font-semibold text-muted-foreground">
          Plan
          <Select value={tier} onValueChange={(v) => setTier(v as LifetimeTier)}>
            <SelectTrigger className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LIFETIME_TIERS.map((t) => (
                <SelectItem key={t} value={t}>
                  {lifetimeTierLabel(t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <Button type="submit" className="self-end" disabled={give.isPending || !email.trim()}>
          {give.isPending ? "Giving…" : "Give lifetime access"}
        </Button>
        <label className="text-xs font-semibold text-muted-foreground sm:col-span-3">
          Why (kept on the record)
          <Input
            className="mt-1"
            value={note}
            maxLength={LIFETIME_NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Beta tester, artist campaign, a founder's call…"
          />
        </label>
      </form>

      {q.isError && (
        <p className="mt-4 text-sm text-destructive">
          Couldn't load lifetime memberships. Run migration 20261207220000 first.
        </p>
      )}

      {live.length > 0 && (
        <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
          {live.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.email}</span>
                <span className="block text-xs text-muted-foreground">
                  {lifetimeTierLabel(r.tier)} · given {day(r.grantedAt)}
                  {r.grantedByEmail ? ` by ${r.grantedByEmail}` : ""}
                  {r.note ? ` · ${r.note}` : ""}
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-destructive"
                disabled={takeBack.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Revoke ${r.email}'s lifetime ${lifetimeTierLabel(r.tier)}? They go back to whatever they pay for.`,
                    )
                  )
                    takeBack.mutate(r.id);
                }}
              >
                <Undo2 className="h-4 w-4" />
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      )}

      {past.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-muted-foreground">
            Revoked ({past.length})
          </summary>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {past.map((r) => (
              <li key={r.id}>
                {r.email} · {lifetimeTierLabel(r.tier)} · revoked {day(r.revokedAt!)}
                {r.note ? ` · ${r.note}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
