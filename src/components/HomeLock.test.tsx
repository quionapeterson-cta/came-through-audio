import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

/**
 * The locked homepage's promises (founder, 2026-12-03; the app download made the main offer 2026-12-10): the app
 * download is the main focus, a visitor also meets the closed pre-launch card, the log-in link opens the sign-in form,
 * the tester passkey stays reachable, and a signed-in tester who locked the view gets the way back. The guard is the
 * only thing mocked; the card itself is the real component.
 */
const guard = vi.hoisted(() => ({
  isPrelaunch: true,
  ready: true,
  unlocked: false,
  locked: true,
  signedIn: false,
  unlock: vi.fn(),
  lock: vi.fn(),
  tryPasskey: vi.fn(() => true),
}));

vi.mock("@/hooks/usePrelaunchGuard", () => ({ usePrelaunchGuard: () => guard }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword: vi.fn().mockResolvedValue({ error: null }) } },
}));
vi.mock("@/lib/auth-emails.functions", () => ({ sendPasswordResetEmail: vi.fn() }));
// The brand mark is a router link; a plain anchor is enough to render it outside a router.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children }: { to?: string; children?: ReactNode }) => <a href={to}>{children}</a>,
}));

import { HomeLock } from "./HomeLock";

const LOG_IN = /I already have an account/i;
const CONTINUE = /continue to the site/i;

function visitor(overrides: Partial<typeof guard> = {}) {
  Object.assign(guard, {
    locked: true,
    unlocked: false,
    signedIn: false,
    unlock: vi.fn(),
    ...overrides,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  visitor();
});

describe("the locked homepage", () => {
  it("leads with the app download, then the closed pre-launch card, not a sign-in form", () => {
    render(<HomeLock />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/take came through with you/i);
    expect(screen.getAllByRole("button", { name: "Download the app" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Sign-ups open at launch")).toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: LOG_IN })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tester access" })).toBeInTheDocument();
  });

  it("opens the sign-in form from the log-in link, and keeps tester access", () => {
    render(<HomeLock />);
    fireEvent.click(screen.getByRole("button", { name: LOG_IN }));

    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: LOG_IN })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tester access" })).toBeInTheDocument();
  });

  it("opens the install steps from the download button", () => {
    render(<HomeLock />);
    const [first] = screen.getAllByRole("button", { name: "Download the app" });
    fireEvent.click(first!);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Install Came Through Audio")).toBeInTheDocument();
  });

  it("opens the tester passkey from the tester access link", () => {
    render(<HomeLock />);
    fireEvent.click(screen.getByRole("button", { name: "Tester access" }));

    expect(screen.getByLabelText("Tester passkey")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open the site" })).toBeInTheDocument();
  });

  it("offers a signed-in tester the way back, with no login form to re-enter", () => {
    visitor({ signedIn: true });
    render(<HomeLock />);

    expect(screen.getByRole("button", { name: CONTINUE })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: LOG_IN })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tester access" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: CONTINUE }));
    expect(guard.unlock).toHaveBeenCalledTimes(1);
  });
});
