import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listSplitLedger, type LedgerRow } from "@/lib/sync.functions";
import { BEAT_TIER_LABELS, formatCents } from "@/lib/journal";
import { LEDGER_MODES, ledgerTotals, payoutModeLabel } from "@/lib/split-ledger";

/**
 * The admin split ledger (founder, 2026-12-09): every split row the payment webhook wrote, filtered by producer, tier,
 * mode and date, with the totals a person checks against Stripe. A refund or a chargeback is a row of its own and
 * subtracts, so the totals stay true after money goes back.
 */
const ANY = "any";

export function SplitLedgerPanel() {
  const fn = useServerFn(listSplitLedger);
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [producerId, setProducerId] = useState("");
  const [tier, setTier] = useState(ANY);
  const [mode, setMode] = useState(ANY);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  type Filters = { producerId?: string; tier?: string; mode?: string; from?: string; to?: string };
  const load = async (filters: Filters = {}) => {
    setLoading(true);
    try {
      const data = {
        ...(filters.producerId ? { producerId: filters.producerId } : {}),
        ...(filters.tier && filters.tier !== ANY ? { tier: filters.tier } : {}),
        ...(filters.mode && filters.mode !== ANY ? { mode: filters.mode as (typeof LEDGER_MODES)[number] } : {}),
        ...(filters.from ? { from: filters.from } : {}),
        ...(filters.to ? { to: filters.to } : {}),
      };
      setRows((await fn({ data })).rows);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read the ledger.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const totals = useMemo(() => ledgerTotals(rows), [rows]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Split ledger</h2>
        <p className="text-sm text-muted-foreground">
          What each cleared beat sale split into, as the payment webhook wrote it. Refunds and chargebacks subtract.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <Label className="text-xs">Producer account id</Label>
          <Input
            value={producerId}
            onChange={(e) => setProducerId(e.target.value.trim())}
            placeholder="UUID, blank for all"
          />
        </div>
        <div>
          <Label className="text-xs">Tier</Label>
          <Select value={tier} onValueChange={setTier}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any tier</SelectItem>
              {Object.entries(BEAT_TIER_LABELS)
                .filter(([value]) => value !== "trackout")
                .map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Payout</Label>
          <Select value={mode} onValueChange={setMode}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any payout</SelectItem>
              {LEDGER_MODES.map((m) => (
                <SelectItem key={m} value={m}>
                  {payoutModeLabel(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">From</Label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label className="text-xs">To</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <Button
        size="sm"
        onClick={() =>
          void load({
            producerId,
            tier,
            mode,
            from: from ? `${from}T00:00:00.000Z` : "",
            to: to ? `${to}T23:59:59.999Z` : "",
          })
        }
      >
        Apply filters
      </Button>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Rows", String(totals.rows)],
          ["Gross", formatCents(totals.gross)],
          ["CTA cut", formatCents(totals.ctaCut)],
          ["Producer net", formatCents(totals.producerNet)],
          ["Still owed", formatCents(totals.owed)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-lg font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Reading the ledger…
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          No split row matches those filters yet.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Tier</th>
                <th className="px-3 py-2">Payout</th>
                <th className="px-3 py-2 text-right">Gross</th>
                <th className="px-3 py-2 text-right">CTA</th>
                <th className="px-3 py-2 text-right">Producer</th>
                <th className="px-3 py-2">Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={row.is_adjustment ? "text-muted-foreground" : ""}>
                  <td className="whitespace-nowrap px-3 py-2">
                    {new Date(row.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-3 py-2">
                    {row.license_tier
                      ? (BEAT_TIER_LABELS[row.license_tier as keyof typeof BEAT_TIER_LABELS] ??
                          row.license_tier)
                      : row.kind}
                  </td>
                  <td className="px-3 py-2">{payoutModeLabel(row.payout_mode)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {formatCents(Math.round(Number(row.gross_amount) || 0))}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {formatCents(Math.round(Number(row.cta_cut) || 0))}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {formatCents(Math.round(Number(row.producer_net) || 0))}
                  </td>
                  <td className="px-3 py-2">
                    {row.is_adjustment ? "Adjustment · " : ""}
                    {row.note || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default SplitLedgerPanel;
