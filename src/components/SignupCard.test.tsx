import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * The sign-up card's tester door (founder, 2026-12-06). The passkey is checked on the server, so the card has to wait
 * for that answer before it says yes: the gate used to test the Promise `tryPasskey` returns, which is truthy whether
 * the server refuses or has not replied at all, so typing nothing unlocked tester mode on every card that carried it.
 */
const guard = vi.hoisted(() => ({
  isPrelaunch: true,
  ready: true,
  unlocked: false,
  locked: true,
  signedIn: false,
  unlock: vi.fn(),
  lock: vi.fn(),
  tryPasskey: vi.fn<(value: string) => Promise<boolean>>(),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/hooks/usePrelaunchGuard", () => ({ usePrelaunchGuard: () => guard }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword: vi.fn() } },
}));
vi.mock("@/lib/auth-emails.functions", () => ({
  sendPasswordResetEmail: vi.fn(),
  sendSignupConfirmation: vi.fn(),
}));
// The Google door is its own component with its own redirect; this card's passkey form is the subject.
vi.mock("@/components/GoogleButton", () => ({ GoogleButton: () => null }));

import { SignupCard } from "./SignupCard";

const PASSKEY = "not-the-passkey";

/** Open the tester door, type something wrong and submit it. */
function submitPasskey() {
  fireEvent.click(screen.getByRole("button", { name: /tester access/i }));
  fireEvent.change(screen.getByLabelText("Tester passkey"), { target: { value: PASSKEY } });
  fireEvent.click(screen.getByRole("button", { name: /unlock sign-ups/i }));
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(guard, { locked: true, unlocked: false, signedIn: false });
  guard.tryPasskey.mockResolvedValue(false);
});

describe("the sign-up card's tester passkey", () => {
  it("stays locked while the server has not answered, and says nothing", async () => {
    // A check that never settles: the old gate read the pending Promise as a pass and unlocked immediately.
    guard.tryPasskey.mockReturnValue(new Promise<boolean>(() => {}));
    render(<SignupCard />);

    submitPasskey();

    await waitFor(() => expect(guard.tryPasskey).toHaveBeenCalledWith(PASSKEY));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Tester passkey")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign-ups open at launch" })).toBeInTheDocument();
  });

  it("refuses a wrong passkey and leaves the door open to try again", async () => {
    render(<SignupCard />);

    submitPasskey();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("That passkey doesn't match."));
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Tester passkey")).toBeInTheDocument();
  });

  it("unlocks only when the server accepts the passkey", async () => {
    guard.tryPasskey.mockResolvedValue(true);
    render(<SignupCard />);

    submitPasskey();

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Tester mode unlocked."));
    expect(screen.queryByLabelText("Tester passkey")).not.toBeInTheDocument();
  });

  it("refuses rather than unlocks when the check itself fails", async () => {
    guard.tryPasskey.mockRejectedValue(new Error("offline"));
    render(<SignupCard />);

    submitPasskey();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't check tester access. Try again."),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Tester passkey")).toBeInTheDocument();
  });
});
