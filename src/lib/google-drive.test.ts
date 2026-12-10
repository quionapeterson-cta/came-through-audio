import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type PickerReply = { action: string; docs?: { id: string; name: string; mimeType: string }[] };

let reply: PickerReply;
let tokenSettings: {
  scope: string;
  callback: (r: { access_token: string; expires_in: number }) => void;
  error_callback?: (e: { type?: string }) => void;
};
let tokenMode: "ok" | "closed" | "denied" = "ok";
let builder: {
  setAppId: ReturnType<typeof vi.fn>;
  setOrigin: ReturnType<typeof vi.fn>;
  enableFeature: ReturnType<typeof vi.fn>;
  setRelayUrl: ReturnType<typeof vi.fn>;
};

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VITE_GOOGLE_API_KEY", "");
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "");
  tokenMode = "ok";
  reply = { action: "picked", docs: [{ id: "audio-id", name: "My Song.mp3", mimeType: "audio/mpeg" }] };
  class View {
    setIncludeFolders() { return this; }
    setSelectFolderEnabled() { return this; }
    setMimeTypes() { return this; }
  }
  class Builder {
    callback: (r: PickerReply) => void = () => {};
    constructor() { builder = this; }
    addView() { return this; }
    setOAuthToken() { return this; }
    setDeveloperKey() { return this; }
    setAppId = vi.fn(() => this);
    setOrigin = vi.fn(() => this);
    setTitle() { return this; }
    enableFeature = vi.fn(() => this);
    setRelayUrl = vi.fn(() => this);
    setCallback(cb: (r: PickerReply) => void) { this.callback = cb; return this; }
    build() { return { setVisible: () => this.callback(reply) }; }
  }
  vi.stubGlobal("google", {
    accounts: { oauth2: { initTokenClient: (settings: typeof tokenSettings) => {
      tokenSettings = settings;
      return { requestAccessToken: () => {
        if (tokenMode === "closed") settings.error_callback?.({ type: "popup_closed" });
        else if (tokenMode === "denied") settings.callback({ access_token: "", expires_in: 0, error: "access_denied" } as never);
        else settings.callback({ access_token: "test-token", expires_in: 3600 });
      } };
    } } },
    picker: {
      DocsView: View, PickerBuilder: Builder, ViewId: { DOCS: "docs" },
      Action: { PICKED: "picked", CANCEL: "cancel" }, Response: { ACTION: "action" },
      Feature: { MULTISELECT_ENABLED: "multi" },
    },
  });
  vi.stubGlobal("gapi", { load: (_name: string, cb: () => void) => cb() });
  vi.spyOn(document.head, "appendChild").mockImplementation((node) => {
    queueMicrotask(() => (node as HTMLScriptElement).dispatchEvent(new Event("load")));
    return node;
  });
});

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function configured() {
  const drive = await import("./google-drive");
  drive.configureDrivePicker({ apiKey: "test-public-key", clientId: "123456789-client.apps.googleusercontent.com" });
  return drive;
}

describe("Google Drive audio selection", () => {
  it("uses public runtime settings when build variables are absent", async () => {
    const drive = await import("./google-drive");
    expect(drive.drivePickerReady()).toBe(false);
    drive.configureDrivePicker({ apiKey: "public-key", clientId: "client.apps.googleusercontent.com" });
    expect(drive.drivePickerReady()).toBe(true);
  });

  it("requests access only to selected files and uses the numeric Google project ID", async () => {
    const drive = await configured();
    const files = await drive.pickFromDrive("audio/mpeg,audio/wav");
    expect(tokenSettings.scope).toBe("https://www.googleapis.com/auth/drive.file");
    expect(builder.setAppId).toHaveBeenCalledWith("123456789");
    expect(builder.setOrigin).toHaveBeenCalledWith(window.location.origin);
    expect(builder.enableFeature).not.toHaveBeenCalled();
    expect(files[0]?.name).toBe("My Song.mp3");
  });

  it("names the site's exact address when Google closes its window before sign-in", async () => {
    const drive = await configured();
    tokenMode = "closed";
    const error = await drive.pickFromDrive("audio/mpeg").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(drive.DriveSetupError);
    expect((error as Error).message).toContain(window.location.origin);
    expect((error as Error).message).toContain("Authorized JavaScript origins");
  });

  it("keeps the plain refusal when the person declines access", async () => {
    const drive = await configured();
    tokenMode = "denied";
    await expect(drive.pickFromDrive("audio/mpeg")).rejects.toThrow("Google Drive access was not given.");
  });

  it("returns no files when the visitor closes the picker", async () => {
    const drive = await configured();
    reply = { action: "cancel" };
    expect(await drive.pickFromDrive("audio/mpeg")).toEqual([]);
  });

  it("loads Google's window on a page of this site, not a blank one", async () => {
    const drive = await configured();
    await drive.pickFromDrive("audio/mpeg");
    expect(builder.setRelayUrl).toHaveBeenCalledWith(`${window.location.origin}/drive-picker.html`);
  });

  it("enables multiple selection only for an upload area that accepts multiple files", async () => {
    const drive = await configured();
    await drive.pickFromDrive("audio/mpeg", "Choose audio", true);
    expect(builder.enableFeature).toHaveBeenCalledWith("multi");
  });

  it("downloads the selected audio directly into a File for the existing uploader", async () => {
    const drive = await configured();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ size: "5" })))
      .mockResolvedValueOnce(new Response("audio"));
    vi.stubGlobal("fetch", fetcher);
    const file = await drive.downloadDriveFile({ id: "chosen/id", name: "Song.mp3", mimeType: "audio/mpeg" });
    expect(file.name).toBe("Song.mp3");
    expect(file.type).toBe("audio/mpeg");
    expect(file.size).toBe(5);
    expect(fetcher.mock.calls[1]?.[0]).toBe("https://www.googleapis.com/drive/v3/files/chosen%2Fid?alt=media");
  });

  it("refuses a failed audio download instead of handing an error document to the uploader", async () => {
    const drive = await configured();
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ size: "5" })))
      .mockResolvedValueOnce(new Response("denied", { status: 403 })));
    await expect(drive.downloadDriveFile({ id: "chosen", name: "Song.mp3", mimeType: "audio/mpeg" })).rejects.toThrow("Drive stopped that download");
  });
});