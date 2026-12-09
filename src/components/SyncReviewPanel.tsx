import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, Loader2 } from "lucide-react";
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
import { listSyncSubmissions, reviewSyncSubmission } from "@/lib/sync.functions";
import { canMoveSync, syncStatusLabel } from "@/lib/sync-licensing";

/**
 * The staff screen for sync review (founder, 2026-12-09): every submitted beat, the declaration the producer made, its
 * signatures on the 50/50 net schedule, and the one move the rules allow from where it is. The server checks the same
 * rules through `reviewSyncSubmission`, so a button here can only ask for a move the database will accept.
 */
type Row = Awaited<ReturnType<typeof listSyncSubmissions>>["rows"][number];

const STEPS = ["in_review", "approved_pending_terms", "active_in_sync", "rejected"] as const;

export function SyncReviewPanel() {
  const fnList = useServerFn(listSyncSubmissions);
  const fnReview = useServerFn(reviewSyncSubmission);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyBeat, setBusyBeat] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [countersign, setCountersign] = useState("");

  const load = async () => {
    try {
      setRows((await fnList()).rows);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read the sync submissions.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const move = async (row: Row, to: (typeof STEPS)[number]) => {
    setBusyBeat(row.beatId);
    try {
      await fnReview({
        data: {
          beatId: row.beatId,
          to,
          note,
          countersignName: to === "approved_pending_terms" ? countersign : "",
        },
      });
      toast.success(`Moved to “${syncStatusLabel(to)}”.`);
      setNote("");
      setCountersign("");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That move was refused.");
    } finally {
      setBusyBeat(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Sync review</h2>
        <p className="text-sm text-muted-foreground">
          An outside producer goes live in sync only when both signatures are on the 50/50 net schedule. A label beat
          needs its own sync switch.
        </p>
      </div>
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Reading the submissions…
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">
          No beat has been sent for sync review yet.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            // A rejected submission may be sent again; the server lets a review take it back to `in_review` from there.
            const moves = STEPS.filter((to) => canMoveSync(row.status, to));
            return (
              <li key={row.beatId} className="rounded-xl border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{row.title || "Untitled beat"}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.producerName} · {row.storeOwnerType === "cta_label" ? "Label beat" : "Outside producer"}
                    </p>
                  </div>
                  <span className="rounded-full border px-2 py-0.5 text-xs font-semibold">
                    {syncStatusLabel(row.status)}
                  </span>
                </div>
                <dl className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                  <div>
                    <dt className="inline font-medium">No uncleared samples: </dt>
                    <dd className="inline">{row.noUnclearedSamples ? "Declared" : "Not declared"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">IPI: </dt>
                    <dd className="inline">{row.ipi || "—"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">Producer signed: </dt>
                    <dd className="inline">
                      {row.producerSignedAt ? new Date(row.producerSignedAt).toLocaleDateString() : "Not yet"}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">CTA countersigned: </dt>
                    <dd className="inline">
                      {row.ctaSignedAt ? new Date(row.ctaSignedAt).toLocaleDateString() : "Not yet"}
                    </dd>
                  </div>
                </dl>
                {row.coProducers.length ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Co-producers:{" "}
                    {row.coProducers.map((c) => `${c.name} ${c.share}`).join(", ")}
                  </p>
                ) : null}
                {row.note ? (
                  <p className="mt-1 rounded-lg bg-muted/50 p-2 text-xs">
                    Producer's note: {row.note}
                  </p>
                ) : null}
                {moves.length ? (
                  <div className="mt-3 space-y-2">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <Label className="text-xs">Staff note (kept on the submission)</Label>
                        <Input value={note} onChange={(e) => setNote(e.target.value)} />
                      </div>
                      {moves.includes("approved_pending_terms") ? (
                        <div>
                          <Label className="text-xs">Counter-sign as</Label>
                          <Input
                            value={countersign}
                            onChange={(e) => setCountersign(e.target.value)}
                            placeholder="The name on CTA's signature"
                          />
                        </div>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {moves.map((to) => (
                        <Button
                          key={to}
                          size="sm"
                          variant={to === "rejected" ? "outline" : "default"}
                          disabled={busyBeat === row.beatId}
                          onClick={() => void move(row, to)}
                        >
                          {busyBeat === row.beatId ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : to === "active_in_sync" ? (
                            <BadgeCheck className="h-4 w-4" />
                          ) : null}
                          {to === "in_review"
                            ? "Start review"
                            : to === "approved_pending_terms"
                              ? "Approve and request signatures"
                              : to === "active_in_sync"
                                ? "Go live in sync"
                                : "Not accepted"}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default SyncReviewPanel;
