import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DrivePickButton } from "./DrivePickButton";

const mocks = vi.hoisted(() => ({
  config: vi.fn(), configure: vi.fn(), ready: vi.fn(), prepare: vi.fn(),
  pick: vi.fn(), download: vi.fn(), error: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => mocks.config }));
vi.mock("@/lib/google-drive.functions", () => ({ getGoogleDriveConfig: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: mocks.error } }));
vi.mock("@/lib/google-drive", () => ({
  configureDrivePicker: mocks.configure, drivePickerReady: mocks.ready,
  prepareDrivePicker: mocks.prepare, pickFromDrive: mocks.pick, downloadDriveFile: mocks.download,
  DriveSetupError: class DriveSetupError extends Error {},
}));

afterEach(() => { vi.resetAllMocks(); });

describe("Drive upload button", () => {
  it("imports a visitor's chosen audio into the existing file handler without requiring an app session", async () => {
    mocks.ready.mockReturnValueOnce(false).mockReturnValue(true);
    mocks.config.mockResolvedValue({ apiKey: "public-key", clientId: "public-client" });
    mocks.prepare.mockResolvedValue(undefined);
    mocks.pick.mockResolvedValue([{ id: "chosen", name: "Visitor Song.mp3", mimeType: "audio/mpeg" }]);
    const file = new File(["audio"], "Visitor Song.mp3", { type: "audio/mpeg" });
    mocks.download.mockResolvedValue(file);
    const onFiles = vi.fn();
    render(<DrivePickButton onFiles={onFiles} />);
    const button = await screen.findByRole("button", { name: "From Google Drive" });
    fireEvent.click(button);
    await waitFor(() => expect(onFiles).toHaveBeenCalledWith([file]));
    expect(mocks.configure).toHaveBeenCalledWith({ apiKey: "public-key", clientId: "public-client" });
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(button).toBeEnabled();
  });

  it("leaves the existing audio unchanged when selection is cancelled", async () => {
    mocks.ready.mockReturnValue(true);
    mocks.prepare.mockResolvedValue(undefined);
    mocks.pick.mockResolvedValue([]);
    const onFiles = vi.fn();
    render(<DrivePickButton onFiles={onFiles} />);
    const button = await screen.findByRole("button", { name: "From Google Drive" });
    fireEvent.click(button);
    await waitFor(() => expect(mocks.pick).toHaveBeenCalledOnce());
    await waitFor(() => expect(button).toBeEnabled());
    expect(onFiles).not.toHaveBeenCalled();
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("shows the exact address to add when Google closes its window without a sign-in", async () => {
    mocks.ready.mockReturnValue(true);
    mocks.prepare.mockResolvedValue(undefined);
    const { DriveSetupError } = await import("@/lib/google-drive");
    mocks.pick.mockRejectedValue(new DriveSetupError("Add https://example.test in Google Cloud Console"));
    render(<DrivePickButton onFiles={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "From Google Drive" }));
    expect(await screen.findByText(/https:\/\/example\.test/)).toBeInTheDocument();
    expect(mocks.error).not.toHaveBeenCalled();
  });
});