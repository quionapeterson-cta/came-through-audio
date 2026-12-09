import { useState } from "react";
import { Bell, Plus } from "lucide-react";
import { CustomWorkspaceReminderModal } from "@/components/CustomWorkspaceReminderModal";
import { MyRemindersDrawer } from "@/components/MyRemindersDrawer";
import { useWorkspaceReminders } from "@/hooks/useWorkspaceReminders";
import { activeReminders, type WorkspaceReminder } from "@/lib/workspace-reminders";

/**
 * The reminders bell in the workspace's top navigation (founder, 2026-12-09). The header stack that held "+ Set
 * Reminder" and "My Reminders" folds away on most tabs, so the same two actions live here: the bell opens My Reminders,
 * and the drawer's own "+ Set Reminder" opens the same form. Nothing about a reminder changes; only its door does.
 */
export function RemindersBell() {
  const store = useWorkspaceReminders();
  const [createOpen, setCreateOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<WorkspaceReminder | null>(null);
  if (!store) return null;
  const count = activeReminders(store.reminders).length;
  return (
    <>
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        aria-label={`Reminders, ${count} active`}
        className="relative inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Reminders</span>
        {count > 0 ? (
          <span className="grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
            {count}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={() => {
          setEditing(null);
          setCreateOpen(true);
        }}
        aria-label="Set a reminder"
        className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <CustomWorkspaceReminderModal
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next);
          if (!next) setEditing(null);
        }}
        editing={editing}
      />
      <MyRemindersDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        onEdit={(reminder) => {
          setEditing(reminder);
          setDrawerOpen(false);
          setCreateOpen(true);
        }}
        onCreate={() => {
          setEditing(null);
          setDrawerOpen(false);
          setCreateOpen(true);
        }}
      />
    </>
  );
}
