import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useWorkspaceReminders } from "@/hooks/useWorkspaceReminders";
import { activeReminders } from "@/lib/workspace-reminders";

/**
 * The workspace header, with a Hide header button (founder, 2026-12-09).
 *
 * The artist's name and profile picture stay on every tab's header, including CTA Studio and Beat Hub. Everything else —
 * the badge capsule, the reminders and the reminder strip under the header — folds away with one button and comes back
 * with the same one. The choice is remembered per tab in this browser (`cta_header_hidden:<tab>`), never globally, and a
 * tab starts open the first time it is visited. The button keeps its shape on a phone: one 36px row that never wraps.
 */
export function HeaderFold({
  tab,
  title,
  capsule,
  reminders,
  below,
}: {
  tab: string;
  /** The artist's name and picture: always shown. */
  title: ReactNode;
  /** The badge capsule: folded away, and only drawn when the account has one. */
  capsule?: ReactNode;
  /** The custom reminder and its drawer: folded away with the capsule. */
  reminders: ReactNode;
  /** The reminder strip under the header: folded away with them. */
  below?: ReactNode;
}) {
  const key = `cta_header_hidden:${tab}`;
  const [hidden, setHidden] = useState(false);
  // The first paint matches the saved choice, so the header does not jump on a slow phone.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      const older = localStorage.getItem(`cta_header_open:${tab}`);
      setHidden(saved === null ? older === "0" : saved === "1");
    } catch {
      setHidden(false);
    }
  }, [key]);
  const toggle = () => {
    setHidden((was) => {
      try {
        localStorage.setItem(key, was ? "0" : "1");
      } catch {
        /* storage blocked: the fold simply is not remembered */
      }
      return !was;
    });
  };
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="min-w-0 flex-1">{title}</div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!hidden}
        aria-controls={`header-detail-${tab}`}
        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs font-semibold text-muted-foreground hover:text-foreground"
      >
        {hidden ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronUp className="h-3.5 w-3.5 shrink-0" />}
        {hidden ? "Show header" : "Hide header"}
        {hidden ? <HiddenSummary /> : null}
      </button>
      {hidden ? null : (
        <div
          id={`header-detail-${tab}`}
          className="flex w-full flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center"
        >
          {reminders}
          {capsule}
        </div>
      )}
      {hidden || !below ? null : <div className="w-full">{below}</div>}
    </div>
  );
}

/** What the folded header still says: how many reminders are waiting. */
function HiddenSummary() {
  const store = useWorkspaceReminders();
  const reminders = store ? activeReminders(store.reminders).length : 0;
  return reminders ? (
    <span className="hidden text-muted-foreground sm:inline">
      · {reminders} reminder{reminders === 1 ? "" : "s"}
    </span>
  ) : null;
}
