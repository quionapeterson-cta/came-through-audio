import { useEffect, useState } from "react";
import { Image as ImageIcon, Trash2, Upload, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArtImage } from "@/components/ArtImage";
import { filterStickerCovers, stickerCoverChoices } from "@/lib/beat-cover";

/**
 * The cover of a beat: upload the producer's own picture, or pick a sticker, or keep no cover at all
 * (founder, 2026-12-09). Everything is optional, and the producer always chooses. The sticker is saved as its own art
 * path, so the beat page, the store cards and the link preview draw it like any other cover.
 */
export function BeatCoverPicker({
  file,
  sticker,
  onFile,
  onSticker,
  onClear,
}: {
  file: File | null;
  sticker: string;
  onFile: (file: File | null) => void;
  onSticker: (art: string) => void;
  /** When the beat already had a cover, offer to remove it. */
  onClear?: (() => void) | undefined;
}) {
  const [search, setSearch] = useState("");
  const [showStickers, setShowStickers] = useState(!!sticker);
  const choices = filterStickerCovers(search, stickerCoverChoices());

  // A picture the producer uploaded from disk, previewed from its own address (freed when it changes).
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="space-y-2">
      <Label>Cover art (optional)</Label>
      <p className="text-[11px] text-muted-foreground">
        Upload your own picture, pick a sticker, or leave it with no cover. The cover is the picture on
        the beat&apos;s own page.
      </p>

      {sticker ? (
        <div className="flex items-center gap-3 rounded-lg border border-primary bg-accent/30 p-2">
          <ArtImage src={sticker} alt="Chosen cover sticker" className="h-14 w-14 object-contain" />
          <span className="flex-1 text-xs font-medium">Sticker cover chosen</span>
          <button
            type="button"
            onClick={() => onSticker("")}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Remove the sticker cover"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : file ? (
        <div className="flex items-center gap-3 rounded-lg border border-border p-2">
          {preview && (
            <img src={preview} alt="Chosen cover" className="h-14 w-14 rounded object-cover" />
          )}
          <span className="flex-1 truncate text-xs font-medium">{file.name}</span>
          <button
            type="button"
            onClick={() => onFile(null)}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Remove the uploaded cover"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">
          <Upload className="h-4 w-4" />
          {file ? "Replace picture" : "Upload a picture"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              // Read the file before the input is cleared: Safari drops a blob whose input was reset in the same tick.
              e.target.value = "";
              if (picked) {
                onSticker("");
                onFile(picked);
              }
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => setShowStickers((v) => !v)}
          aria-expanded={showStickers}
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted"
        >
          <ImageIcon className="h-4 w-4" />
          {showStickers ? "Hide stickers" : "Pick a sticker"}
        </button>
        {(file || sticker) && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Trash2 className="h-4 w-4" />
            Remove the cover
          </button>
        )}
      </div>

      {showStickers && (
        <div className="space-y-2 rounded-lg border border-border p-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search stickers"
            aria-label="Search stickers"
          />
          <ul className="grid max-h-64 grid-cols-4 gap-2 overflow-y-auto sm:grid-cols-6">
            {choices.map((s) => (
              <li key={s.slug}>
                <button
                  type="button"
                  onClick={() => {
                    onFile(null);
                    onSticker(s.art);
                  }}
                  aria-label={`Use the ${s.title} sticker as the cover`}
                  aria-pressed={sticker === s.art}
                  title={s.title}
                  className={`flex w-full flex-col items-center gap-1 rounded-md border p-1 text-[10px] leading-tight transition hover:border-primary ${
                    sticker === s.art ? "border-primary bg-accent/40" : "border-border"
                  }`}
                >
                  <ArtImage src={s.art} alt="" className="h-12 w-12 object-contain" loading="lazy" />
                  <span className="line-clamp-2 text-center">{s.title}</span>
                </button>
              </li>
            ))}
          </ul>
          {!choices.length && (
            <p className="p-2 text-xs text-muted-foreground">No sticker matches those words.</p>
          )}
        </div>
      )}
    </div>
  );
}
