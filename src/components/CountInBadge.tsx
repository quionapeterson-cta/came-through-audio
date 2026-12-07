import { Timer } from "lucide-react";
import { nextCountIn, type CountInChoice } from "@/lib/count-in";
import { cn } from "@/lib/utils";

/**
 * One small pill for the count-in (founder, 2026-12-07): 4, 2 or off, one tap to cycling through them.
 * Every recording tool carries the same control so a writer learns it once.
 */
export function CountInBadge({
  value,
  onChange,
  disabled = false,
  className,
}: {
  value: CountInChoice;
  onChange: (next: CountInChoice) => void;
  disabled?: boolean;
  className?: string;
}) {
  const off = value === 0;
  return (
    <button
      type="button"
      onClick={() => onChange(nextCountIn(value))}
      disabled={disabled}
      title={
        off
          ? "Count-in is off. Tap for four clicks before every take."
          : `${value} clicks before every take. Tap to change.`
      }
      aria-label={`Count-in: ${off ? "off" : `${value} beats`}. Tap to change.`}
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full border px-1.5 text-[10px] font-semibold tabular-nums transition disabled:opacity-40",
        off
          ? "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
          : "border-[#FFD700]/60 bg-[#FFD700]/10 text-[#FFD700] hover:bg-[#FFD700]/20",
        className,
      )}
    >
      <Timer className="h-3 w-3" />
      {off ? "Off" : value}
    </button>
  );
}
