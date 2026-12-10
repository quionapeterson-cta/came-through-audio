/**
 * Files from a person's own Google Drive (founder, 2026-12-09).
 *
 * Masters, WAVs and trackout ZIPs often live in Drive already. The Google Picker lets the person pick the file inside
 * Google's own window, so this app never reads their whole Drive: only the one file they choose is downloaded, with
 * Drive's own temporary permission on that file.
 *
 * Two values come from the founder's Google Cloud project, set as build variables (Vite exposes `VITE_` ones):
 *   VITE_GOOGLE_API_KEY   an API key with the Google Picker API enabled (no restriction on it, or the site's domain).
 *   VITE_GOOGLE_CLIENT_ID an OAuth web client id whose authorized origin is the site (and http://localhost:8080 for the
 *                         dev server), with the "https://www.googleapis.com/auth/drive.file" scope on the consent
 *                         screen.
 * Until both are set, `drivePickerReady` is false and no Drive button is drawn, so a half-set key never shows a dead
 * button.
 */

export const GOOGLE_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

/**
 * Google closed its window without a sign-in. The usual cause is that the site's address is not on the OAuth client's
 * allowed list, so the message names the exact address to add (founder, 2026-12-10).
 */
export class DriveSetupError extends Error {}

export function driveOriginPrompt(origin: string): string {
  return `Google closed the Drive window before sign-in finished. If the window said "Access blocked", this address is not on the allowed list: ${origin}. Add it in Google Cloud Console: Credentials, your OAuth client, Authorized JavaScript origins. Add the same address to the API key's allowed websites.`;
}

/** The largest file Drive will hand us in one read is far above these, so the app's own limits are the rule. */
export const DRIVE_DOWNLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

type PickedDriveFile = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number | null;
};

type GoogleWindow = Window & {
  gapi?: { load: (name: string, cb: () => void) => void };
  google?: {
    picker: {
      PickerBuilder: new () => PickerBuilder;
      ViewId: { DOCS: string };
      DocsView: new (viewId?: string) => DocsView;
      Action: { PICKED: string; CANCEL: string };
      Feature: { MULTISELECT_ENABLED: string };
      Response: { ACTION: string; DOCUMENTS: string };
    };
  };
};
type DocsView = { setIncludeFolders: (v: boolean) => DocsView; setSelectFolderEnabled: (v: boolean) => DocsView; setMimeTypes: (v: string) => DocsView };
type PickerBuilder = {
  addView: (v: DocsView) => PickerBuilder;
  setOAuthToken: (t: string) => PickerBuilder;
  setDeveloperKey: (k: string) => PickerBuilder;
  setAppId: (id: string) => PickerBuilder;
  setCallback: (cb: (r: { action: string; docs: { id: string; name: string; mimeType: string; sizeBytes?: string }[] }) => void) => PickerBuilder;
  enableFeature: (f: string) => PickerBuilder;
  setTitle: (t: string) => PickerBuilder;
  setOrigin: (origin: string) => PickerBuilder;
  /** The page Google's own iframe loads. */
  setRelayUrl?: (url: string) => PickerBuilder;
  build: () => { setVisible: (v: boolean) => void };
};

type DriveConfig = { apiKey: string; clientId: string };
let runtimeConfig: DriveConfig | null = null;

export function configureDrivePicker(value: DriveConfig | null): void {
  runtimeConfig = value;
}

function config(): DriveConfig | null {
  const apiKey = import.meta.env["VITE_GOOGLE_API_KEY"] as string | undefined;
  const clientId = import.meta.env["VITE_GOOGLE_CLIENT_ID"] as string | undefined;
  if (!apiKey || !clientId) return runtimeConfig;
  return { apiKey, clientId };
}

export function drivePickerReady(): boolean {
  return !!config();
}

/** Load one Google script once, and let every caller wait for the same load. */
const scripts = new Map<string, Promise<void>>();
function loadScript(src: string): Promise<void> {
  const seen = scripts.get(src);
  if (seen) return seen;
  const next = new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      scripts.delete(src);
      el.remove();
      reject(new Error("Google Drive could not be loaded. Check the connection and try again."));
    };
    document.head.appendChild(el);
  });
  scripts.set(src, next);
  return next;
}

let tokenCache: { token: string; expiresAt: number } | null = null;

/** Load before the tap so Google can open its sign-in window inside the user gesture. */
export async function prepareDrivePicker(): Promise<void> {
  await Promise.all([
    loadScript("https://accounts.google.com/gsi/client"),
    loadScript("https://apis.google.com/js/api.js"),
  ]);
}

/**
 * Ask Google for a read-only Drive token. A token already held is reused until a minute before it expires, so a person
 * picking a master and then a trackout ZIP sees one Google window, not two.
 */
async function driveToken(clientId: string): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  if (!(window as unknown as { google?: { accounts?: unknown } }).google?.accounts) {
    await loadScript("https://accounts.google.com/gsi/client");
  }
  const g = (window as unknown as { google?: { accounts?: { oauth2?: { initTokenClient: (c: unknown) => GoogleTokenClient } } } })
    .google;
  const oauth2 = g?.accounts?.oauth2;
  if (!oauth2) throw new Error("Google sign-in could not be loaded. Try again.");
  const token = await new Promise<{ token: string; expiresIn: number }>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_DRIVE_SCOPE,
      prompt: "",
      callback: (r: { access_token?: string; expires_in?: number; error?: string }) => {
        if (r.error === "access_denied") reject(new Error("Google Drive access was not given."));
        else if (r.error || !r.access_token) reject(new DriveSetupError(driveOriginPrompt(window.location.origin)));
        else resolve({ token: r.access_token, expiresIn: r.expires_in ?? 3600 });
      },
      error_callback: (e: { type?: string }) => {
        reject(e?.type === "popup_failed_to_open"
          ? new Error("Your browser blocked Google's window. Allow pop-ups for this site and try again.")
          : new DriveSetupError(driveOriginPrompt(window.location.origin)));
      },
    });
    client.requestAccessToken();
  });
  tokenCache = { token: token.token, expiresAt: Date.now() + token.expiresIn * 1000 };
  return token.token;
}
type GoogleTokenClient = { requestAccessToken: () => void };

/**
 * Google's window draws itself inside an iframe that loads a page of its own. Given an `about:blank` page, it shows the
 * blank page itself, so the screen behind it turns white (founder, 2026-12-10). The iframe gets a real address on this
 * site instead, which the app answers with one empty page.
 */
const DRIVE_PICKER_PAGE = "/drive-picker.html";

/**
 * Open the Google Picker for files of the given types and resolve with what was picked (an empty list when the person
 * closes it). `mimes` are Drive mime types, e.g. "audio/mpeg,audio/wav,application/zip".
 */
export async function pickFromDrive(mimes: string, title = "Pick a file from your Drive", multiple = false): Promise<PickedDriveFile[]> {
  const cfg = config();
  if (!cfg) throw new Error("Google Drive isn't set up yet.");
  const token = await driveToken(cfg.clientId);
  await loadScript("https://apis.google.com/js/api.js");
  const win = window as GoogleWindow;
  await new Promise<void>((resolve, reject) => {
    if (!win.gapi) return reject(new Error("Google Drive could not be loaded. Try again."));
    win.gapi.load("picker", () => resolve());
  });
  const picker = win.google?.picker;
  if (!picker) throw new Error("Google Drive could not be loaded. Try again.");
  return new Promise<PickedDriveFile[]>((resolve) => {
    const view = new picker.DocsView(picker.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(false);
    view.setMimeTypes(mimes);
    const builder = new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(cfg.apiKey)
      .setAppId(cfg.clientId.split("-")[0] ?? "")
      .setOrigin(window.location.origin)
      .setTitle(title)
      .setCallback((r) => {
        if (r.action === picker.Action.CANCEL) { resolve([]); return; }
        if (r.action !== picker.Action.PICKED) return;
        const docs = (r.docs ?? []).map((d) => ({
          id: d.id,
          name: d.name,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes ? Number(d.sizeBytes) : null,
        }));
        resolve(docs);
      });
    if (multiple) builder.enableFeature(picker.Feature.MULTISELECT_ENABLED);
    builder.setRelayUrl?.(`${window.location.origin}${DRIVE_PICKER_PAGE}`);
    builder.build().setVisible(true);
  });
}

/**
 * Download one Drive file as a browser File, so every upload path keeps taking a File and none of them changes. A file
 * too large for one read is streamed in parts; the progress callback says how much has arrived.
 */
export async function downloadDriveFile(
  file: { id: string; name: string; mimeType: string },
  onProgress?: (fraction: number) => void,
): Promise<File> {
  const cfg = config();
  if (!cfg) throw new Error("Google Drive isn't set up yet.");
  const token = await driveToken(cfg.clientId);
  const head = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?fields=size`,
    { headers: { Authorization: `Bearer ${token}` } });
  if (!head.ok) throw new Error("Google Drive didn't answer. Try again.");
  const { size } = (await head.json()) as { size?: string };
  const total = Number(size ?? 0);
  const parts: BlobPart[] = [];
  let received = 0;
  while (true) {
    const end = received + DRIVE_DOWNLOAD_CHUNK_BYTES - 1;
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(total ? { Range: `bytes=${received}-${end}` } : {}),
        },
      },
    );
    if (!res.ok) throw new Error("Drive stopped that download. Try again.");
    const blob = await res.blob();
    if (!blob.size) break;
    parts.push(blob);
    received += blob.size;
    onProgress?.(total ? Math.min(1, received / total) : 0.5);
    // A 200 (not 206) means Drive sent the whole file in one answer.
    if (!total || res.status === 200 || received >= total) break;
  }
  onProgress?.(1);
  return new File(parts, file.name, { type: file.mimeType || "application/octet-stream" });
}
