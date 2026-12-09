import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useWorkspaceReminders } from "@/hooks/useWorkspaceReminders";
import { activeReminders } from "@/lib/workspace-reminders";
import { PILL_IDLE } from "@/lib/cta-store-ui";

/**
 * The workspace header stack, folded away on every tab but the Studio (founder, 2026-12-09).
 *
 * The artist heading, the reminder pair and the badge capsule used to sit above every tab. They are gone from CTA Studio
 * (the Journal, its Demo and BEAT STORE) and from Beat Hub, and on every other tab they fold into a bar no taller than
 * 36px. The fold is remembered per tab in this browser (`cta_header_open:<tab>`), never globally, and a tab opens with
 * the stack open the first time it is visited.
 */
export function WorkspaceHeaderStack({
  tab,
  children,
}: {
  tab: string;
  children: ReactNode;
}) {
  const key = `cta_header_open:${tab}`;
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      setOpen(saved === null ? true : saved === "1");
    } catch {
      setOpen(true);
    }
  }, [key]);
  const toggle = () => {
    setOpen((was) => {
      try {
        localStorage.setItem(key, was ? "0" : "1");
      } catch {
        /* storage blocked: the fold simply is not remembered */
      }
      return !was;
    });
  };
  return (
    <div className="mt-4">
      {open ? (
        <div className="relative">
          {children}
          <button
            type="button"
            onClick={toggle}
            aria-expanded
            aria-label="Fold the header away"
            className="absolute right-0 top-0 rounded-lg border border-white/10 bg-white/[0.04] p-1 text-muted-foreground hover:text-foreground"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <CollapsedBar tab={tab} onOpen={toggle} />
      )}
    </div>
  );
}

/** The folded bar: the handle, the next badge's share and the way back open, in one line under 36px. */
function CollapsedBar({ tab, onOpen }: { tab: string; onOpen: () => void }) {
  const store = useWorkspaceReminders();
  const reminders = store ? activeReminders(store.reminders).length : 0;
  return (
    <div className="flex h-9 items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs">
      <span className="min-w-0 truncate font-semibold capitalize text-foreground">{tab}</span>
      <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
        {reminders ? <span>{reminders} reminder{reminders === 1 ? "" : "s"}</span> : null}
        <button type="button" onClick={onOpen} className={`${PILL_IDLE} h-6 gap-1 px-2`} aria-expanded={false}>
          <ChevronDown className="h-3 w-3" /> Show header
        </button>
      </span>
    </div>
  );
}
