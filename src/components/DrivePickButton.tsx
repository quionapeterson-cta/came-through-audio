import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FolderOpen, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { configureDrivePicker, downloadDriveFile, DriveSetupError, drivePickerReady, pickFromDrive, prepareDrivePicker } from "@/lib/google-drive";
import { getGoogleDriveConfig } from "@/lib/google-drive.functions";

/** Drive's own types for the files this app takes: MP3, WAV and a ZIP of the trackout stems. */
export const DRIVE_AUDIO_MIMES = "audio/mpeg,audio/wav,audio/x-wav,application/zip,application/x-zip-compressed";
export const DRIVE_ZIP_MIMES = "application/zip,application/x-zip-compressed";

/**
 * "From Google Drive" (founder, 2026-12-09): pick a master, a WAV or a trackout ZIP in Google's own window, then hand
 * it to the same path a chosen file takes. Nothing is drawn until the Google key and client id are set, so a half-set
 * project never shows a button that cannot work.
 */
export function DrivePickButton({
  onFiles,
  label = "From Google Drive",
  mimes = DRIVE_AUDIO_MIMES,
  multiple = false,
  disabled = false,
  size = "default",
}: {
  onFiles: (files: File[]) => void | Promise<void>;
  label?: string;
  mimes?: string;
  multiple?: boolean;
  disabled?: boolean;
  size?: "default" | "sm";
}) {
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [setup, setSetup] = useState<string | null>(null);
  const getConfig = useServerFn(getGoogleDriveConfig);
  useEffect(() => {
    let active = true;
    const prepare = async () => {
      if (!drivePickerReady()) configureDrivePicker(await getConfig());
      if (!drivePickerReady()) return;
      await prepareDrivePicker();
      if (active) setReady(true);
    };
    void prepare().catch(() => { /* Existing local upload remains available. */ });
    return () => { active = false; };
  }, [getConfig]);
  if (!ready) return null;
  const pick = async () => {
    setBusy(true);
    setSetup(null);
    try {
      const picked = await pickFromDrive(mimes, "Choose audio from Google Drive", multiple);
      if (!picked.length) return;
      const files: File[] = [];
      for (const item of picked.slice(0, multiple ? 40 : 1)) {
        files.push(await downloadDriveFile(item));
      }
      await onFiles(files);
    } catch (error) {
      // Google's setup problem stays on the page, with the exact address to add, instead of a toast that fades.
      if (error instanceof DriveSetupError) setSetup(error.message);
      else toast.error(error instanceof Error ? error.message : "Google Drive didn't finish that file.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        size={size}
        variant="outline"
        disabled={disabled || busy}
        onClick={() => void pick()}
      >
        {busy ? <Loader2 className="animate-spin" /> : <FolderOpen />}
        {label}
      </Button>
      {setup && (
        <p role="status" className="max-w-xs text-xs leading-snug text-muted-foreground">
          {setup}
        </p>
      )}
    </div>
  );
}
