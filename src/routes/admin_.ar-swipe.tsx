import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Lock } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ArSwipePanel } from "@/components/ArSwipePanel";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { getStaffRole } from "@/lib/admin.functions";
import { canPublishArtistSpotlight } from "@/lib/departments";

/**
 * The staff A&R room on its own route (founder, 2026-12-07), so a daily fifteen-minute session has a clean page to open
 * without the dashboard's tabs around it. Access is the same `getStaffRole` gate every admin panel uses, and each server
 * function asks `requireStaffAccess` again.
 */
export const Route = createFileRoute("/admin_/ar-swipe")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "A&R Swipe Session — Came Through Audio" },
      { name: "description", content: "Staff review queue for the weekly SoundCloud submissions." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ArSwipePage,
});

function ArSwipePage() {
  const { user, loading } = useAuth();
  const role = useQuery({
    queryKey: ["staff-role", user?.id],
    queryFn: () => getStaffRole(),
    enabled: !!user,
  });

  if (loading || role.isLoading) {
    return (
      <Center>
        <p>Loading…</p>
      </Center>
    );
  }
  if (!user) {
    return (
      <Center>
        <Lock className="h-8 w-8 text-primary" />
        <p className="font-semibold">Staff sign-in needed</p>
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          The A&amp;R queue is staff-only. Log in with your work email.
        </p>
        <Button asChild>
          <Link to="/login">Log in</Link>
        </Button>
      </Center>
    );
  }
  if (!role.data) {
    return (
      <Center>
        <Lock className="h-8 w-8 text-primary" />
        <p className="font-semibold">Staff access only</p>
        <Button asChild>
          <Link to="/workspace">Back to workspace</Link>
        </Button>
      </Center>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-ink text-ink-foreground">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-3">
            <BrandLogo showName={false} />
            <div>
              <div className="text-xs uppercase tracking-widest text-ink-muted">
                Came Through Audio
              </div>
              <div className="text-xl font-bold">A&amp;R Swipe Session</div>
            </div>
          </div>
          <Button asChild variant="ghost" className="text-ink-muted hover:text-ink-foreground">
            <Link to="/admin">
              <ArrowLeft className="h-4 w-4" /> Admin
            </Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <ArSwipePanel canPublish={canPublishArtistSpotlight(role.data)} />
      </main>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
      {children}
    </div>
  );
}
