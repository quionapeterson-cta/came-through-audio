import { Activity, ArrowRight, BookOpen, FileSignature } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * The free member's first door (founder, 2026-12-07): a free account does not land in a locked Embed tab and wonder
 * what it can do. Three things are free and named here, and the member picks the one to open first rather than being
 * moved around on their behalf. The choice is remembered per account, so it is a welcome, never a recurring prompt.
 */
export type FreeStartPick = "journal-new" | "journal" | "health" | "splits";

export function FreeStartChooser({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (where: FreeStartPick) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Start where you like</DialogTitle>
          <DialogDescription>
            These are free on your account, whatever plan you are on. Pick one and we&apos;ll open
            it.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-3">
          <section className="rounded-2xl border border-border p-4">
            <h3 className="flex items-center gap-2 font-bold">
              <BookOpen className="h-4 w-4 text-primary" /> Songwriter&apos;s Journal
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              One book, a page per song: lyrics, drafts, versions and voice memos. 100% of your
              writing stays yours.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => onPick("journal-new")}>
                Write a new song <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="outline" onClick={() => onPick("journal")}>
                Open the journal
              </Button>
            </div>
          </section>

          <section className="rounded-2xl border border-border p-4">
            <h3 className="flex items-center gap-2 font-bold">
              <Activity className="h-4 w-4 text-primary" /> Royalty Health Check
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              See what is missing before a song reaches a distributor or an agency. The report and
              the Song Health Checklist stay free.
            </p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => onPick("health")}>
              Run a health check <ArrowRight className="h-4 w-4" />
            </Button>
          </section>

          <section className="rounded-2xl border border-border p-4">
            <h3 className="flex items-center gap-2 font-bold">
              <FileSignature className="h-4 w-4 text-primary" /> Split Sheets
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Signing a split sheet someone sends you is free. Starting one for your own catalog is
              a Catalog Plus tool.
            </p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => onPick("splits")}>
              Open Split Sheets <ArrowRight className="h-4 w-4" />
            </Button>
          </section>
        </div>

        <p className="mt-2 text-xs text-muted-foreground">
          Embedding metadata, My Catalog and PDF Fill &amp; Sign start with Catalog Plus. Nothing on
          this screen charges you.
        </p>
      </DialogContent>
    </Dialog>
  );
}
