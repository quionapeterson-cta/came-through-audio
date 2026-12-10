import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  CalendarDays,
  Check,
  Download,
  FileUp,
  Mail,
  Move,
  PenLine,
  Save,
  Type,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import type { PDFDocumentProxy, PageViewport } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { SIGNATURE_CSS } from "@/lib/signature-font";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "@/components/ConfirmHost";
import { saveBlob } from "@/lib/catalog";
import { sendPdfEmail } from "@/lib/pdf-email.functions";
import {
  buildPdf,
  carryPlaced,
  pageRatios,
  refitGuard,
  textAnchor,
  TEXT_INSET_PX,
  PDF_EMAIL_MAX_BYTES,
  PDF_MAILBOXES,
  signedFileName,
  toBase64,
  type PdfMailbox,
  type PdfMark,
} from "@/lib/pdf-tools";
import { burstConfetti } from "@/components/Confetti";
import { claimFirstBurst } from "@/lib/celebrate";
import { PdfShelfPanel, SavePdfDialog } from "@/components/PdfShelf";
import { PdfEmailLog } from "@/components/PdfEmailLog";
import { PdfTemplateStudio } from "@/components/PdfTemplateStudio";
import { PdfPacketCenter } from "@/components/PdfPacketCenter";

type PageView = { viewport: PageViewport };
type Signature = { src: string; png: Uint8Array; ratio: number };
/** Text, a date or a signature placed on a page, in on-screen pixels from the page's top-left corner. */
type Placed = { id: string; page: number; left: number; top: number } & (
  { kind: "text"; text: string; size: number } | { kind: "sign"; width: number; sig: Signature }
);
type Tool = "text" | "date" | "sign";

/** Text placed on a page is written at 11 pt, the usual size for forms. */
const TEXT_PT = 11;
/** A placed line of text can be grown or shrunk between these sizes, in points, one step at a time. */
const MIN_TEXT_PT = 6;
const MAX_TEXT_PT = 40;
const TEXT_STEP_PT = 2;
/** A signature lands about the width of a form's signature line, in PDF points, and is sized from there. */
const SIGN_WIDTH_PT = 150;
const MIN_SIGN_PT = 60;
const MAX_SIGN_PT = 300;
const SIGN_STEP_PT = 20;
const SIGN_FONT = SIGNATURE_CSS;
const MAX_SCALE = 1.5;
/** The font a placed line is drawn in, on screen and in the PDF (Helvetica). */
const TEXT_FAMILY = "Helvetica, Arial, sans-serif";
/** The one-line box Arial/Helvetica takes at its normal leading, in ems (ascent 0.905 + descent 0.212 + line gap). */
const TEXT_LINE_EM = 1.15;
/**
 * iOS Safari zooms the whole page when a focused field's font is smaller than 16px, and a line on a phone is far
 * under that (a page fitted to 341px draws 11pt at about 6px). The field is drawn at 16px and scaled back down to the
 * line's own size instead, so the page never zooms and the words keep exactly the size and place they had.
 */
const ZOOM_PROOF_PX = 16;

const today = () => new Date().toLocaleDateString("en-US");
const newId = () => Math.random().toString(36).slice(2);

function dataUrlBytes(url: string) {
  const bin = atob(url.slice(url.indexOf(",") + 1));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Crops a canvas to what was drawn on it, so a signature sits exactly where it's placed. */
function trimmedSignature(canvas: HTMLCanvasElement): Signature | null {
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const px = ctx.getImageData(0, 0, width, height).data;
  let x0 = width,
    y0 = height,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3]! > 10) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  if (x1 < 0) return null;
  const pad = 4;
  const out = document.createElement("canvas");
  out.width = x1 - x0 + pad * 2;
  out.height = y1 - y0 + pad * 2;
  out
    .getContext("2d")!
    .drawImage(canvas, x0 - pad, y0 - pad, out.width, out.height, 0, 0, out.width, out.height);
  const src = out.toDataURL("image/png");
  return { src, png: dataUrlBytes(src), ratio: out.width / out.height };
}

/**
 * Open any PDF, type on it, sign it, then download it (Catalog Management, founder, 2026-11-04). Staff also get the
 * email path in Admin → PDF Tools; members only download, so `canEmail` is off there. The file stays in the browser.
 */
export function PdfTools({
  canEmail = true,
  canSave = true,
  canStudio = true,
  title = "PDF Tools",
  mailboxes = PDF_MAILBOXES,
  packets = true,
  hrPackets = false,
}: {
  canEmail?: boolean;
  canSave?: boolean;
  canStudio?: boolean;
  title?: string;
  /** The mailboxes this person may send from; Admin passes the lead's own boxes (founder, 2026-11-19). */
  mailboxes?: readonly PdfMailbox[];
  /** Sent & Inbox is the super admin's (founder, 2026-11-22): reading, building, the reply inbox and counter-signing. */
  packets?: boolean;
  /** HR's view: send a packet and read what came back, with no inbox setting and no counter-signature. */
  hrPackets?: boolean;
} = {}) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pages, setPages] = useState<PageView[]>([]);
  /** Remembers the widths the placed lines reflect and lets only the newest refit land (pdf-tools: refitGuard). */
  const refits = useRef(refitGuard([]));
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  /**
   * What the page looked like before each change, so adding, moving, resizing, checking off or deleting a line is one
   * tap away from being reversed. Typing is left alone: an undo that ate the words you just typed would be worse.
   */
  const past = useRef<{ label: string; placed: Placed[]; editingId: string | null }[]>([]);
  /** The history lives in a ref; this only tells the bar whether Undo is offered and what it would reverse. */
  const [undoable, setUndoable] = useState(0);
  /** The size the next text box lands at: a box that was grown leaves its size behind for the next one. */
  const [textSize, setTextSize] = useState(TEXT_PT);
  const [signature, setSignature] = useState<Signature | null>(null);
  const [signOpen, setSignOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  /** Bumped after a save so the shelf below reloads, and points at the folder the file landed in. */
  const [shelfVersion, setShelfVersion] = useState(0);
  const [savedFolderId, setSavedFolderId] = useState<string | null>(null);
  /** Bumped after an email is accepted, so the delivery panel picks it up. */
  const [emailVersion, setEmailVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** The open pdf.js document, closed when another one is opened. */
  const loading = useRef<{ destroy: () => Promise<void> } | null>(null);

  /**
   * A page is drawn at the width of its container, so it never scrolls sideways. That width is not final when the
   * file opens: the pages make the tool taller than a phone's screen, the scrollbar they bring narrows the
   * container, and turning the phone changes it again. Remeasure whenever the width changes and fit the pages again.
   */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !doc || typeof ResizeObserver === "undefined") return;
    let last = el.clientWidth;
    let cancelled = false;
    const refit = async (width: number) => {
      const token = refits.current.start();
      const room = width - 2;
      const next: PageView[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        next.push({
          viewport: page.getViewport({ scale: Math.min(MAX_SCALE, room / base.width) }),
        });
      }
      if (cancelled) return;
      const ratios = refits.current.settle(
        token,
        next.map((view) => view.viewport.width),
      );
      // A newer refit owns the page now; it will move the lines from where this one left them.
      if (!ratios) return;
      setPages(next);
      setPlaced((list) => carryPlaced(list, ratios));
    };
    // The width at open time was measured before the pages made the tool scroll; fit once with the settled width.
    void refit(el.clientWidth);
    const observer = new ResizeObserver(() => {
      const width = el.clientWidth;
      // Only a real change matters: narrowing the pages never changes the width they were given.
      if (Math.abs(width - last) < 1) return;
      last = width;
      void refit(width);
    });
    observer.observe(el);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [doc]);

  async function open(f: File) {
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) {
      toast.error("Choose a PDF file.");
      return;
    }
    setBusy(true);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      // Legacy build bundles polyfills (e.g. Promise.withResolvers) so it works in Safari and older browsers.
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdfjs.GlobalWorkerOptions.workerSrc = (
        await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
      ).default;
      // pdf.js takes ownership of the bytes it reads, so it gets a copy and the original stays for saving.
      const task = pdfjs.getDocument({ data: bytes.slice() });
      const pdf = await task.promise;
      const room = (wrapRef.current?.clientWidth ?? document.documentElement.clientWidth) - 2;
      const views: PageView[] = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        views.push({
          viewport: page.getViewport({
            scale: Math.min(MAX_SCALE, room / page.getViewport({ scale: 1 }).width),
          }),
        });
      }
      void loading.current?.destroy();
      loading.current = task;
      refits.current = refitGuard(views.map((view) => view.viewport.width));
      past.current = [];
      setUndoable(0);
      setDoc(pdf);
      setPages(views);
      setPlaced([]);
      setEditingId(null);
      setTool(null);
      setFile({ name: f.name, bytes });
    } catch (e) {
      console.error(e);
      toast.error("This PDF couldn't be opened. It may be damaged or password-protected.");
    } finally {
      setBusy(false);
    }
  }

  async function startOver() {
    if (
      placed.length &&
      !(await confirmAction({
        title: "Close this PDF?",
        text: "Anything you added that you haven't downloaded or emailed will be lost.",
        action: "Close",
      }))
    )
      return;
    void loading.current?.destroy();
    loading.current = null;
    past.current = [];
    setUndoable(0);
    setDoc(null);
    setPages([]);
    setPlaced([]);
    setEditingId(null);
    setTool(null);
    setFile(null);
  }

  function chooseTool(t: Tool) {
    if (t === "sign" && !signature) return setSignOpen(true);
    // Pressing the button again keeps the tool on: switching it off was how a second box stopped being possible.
    setTool(t);
  }

  function remember(label: string) {
    past.current = [...past.current.slice(-49), { label, placed, editingId }];
    setUndoable(past.current.length);
  }

  function undo() {
    const last = past.current.pop();
    if (!last) return;
    setPlaced(last.placed);
    setEditingId(last.editingId);
    setUndoable(past.current.length);
  }

  function place(page: number, e: React.MouseEvent<HTMLDivElement>) {
    if (!tool || e.target !== e.currentTarget) return;
    remember(
      tool === "text" ? "adding a line" : tool === "date" ? "adding a date" : "adding a signature",
    );
    const r = e.currentTarget.getBoundingClientRect();
    const left = e.clientX - r.left,
      top = e.clientY - r.top;
    // Measured in points, then drawn at the page's scale, so a signature is the same size on a phone as on a desktop.
    const signWidth = SIGN_WIDTH_PT * pages[page]!.viewport.scale;
    const item: Placed =
      tool === "sign" && signature
        ? {
            id: newId(),
            page,
            left,
            top: top - signWidth / signature.ratio / 2,
            kind: "sign",
            width: signWidth,
            sig: signature,
          }
        : {
            id: newId(),
            page,
            left,
            top: top - 10,
            kind: "text",
            text: tool === "date" ? today() : "",
            size: textSize,
          };
    setPlaced((p) => [...p, item]);
    setEditingId(item.id);
    // Text is typed right where it lands; signatures and dates are one-click, so the tool switches off after them.
    if (tool !== "text") setTool(null);
  }

  /** Pixels on screen → PDF points, the way pdf.js placed the page. */
  function marks(): PdfMark[] {
    return placed.flatMap((p): PdfMark[] => {
      const v = pages[p.page]!.viewport;
      if (p.kind === "text") {
        // The same anchor the browser draws from: the box's border and padding, then the glyph's baseline.
        const anchor = textAnchor(p.left, p.top, p.size * v.scale);
        const [x, y] = v.convertToPdfPoint(anchor.x, anchor.y);
        return p.text.trim()
          ? [{ kind: "text", page: p.page, x: x!, y: y!, size: p.size, text: p.text }]
          : [];
      }
      const height = p.width / p.sig.ratio;
      const [x, y] = v.convertToPdfPoint(p.left, p.top + height);
      return [
        {
          kind: "image",
          page: p.page,
          x: x!,
          y: y!,
          width: p.width / v.scale,
          height: height / v.scale,
          png: p.sig.png,
        },
      ];
    });
  }

  async function finished() {
    if (!file) throw new Error("Open a PDF first.");
    return buildPdf(file.bytes, {}, marks());
  }

  async function download() {
    setBusy(true);
    try {
      const bytes = await finished();
      // The first filled-and-signed PDF is a first (founder, 2026-11-08): confetti once per browser, then quiet. It is
      // claimed only once the file exists, so a save that fails never spends the one burst.
      const first = claimFirstBurst("pdf_signed");
      // One save path for a file the member keeps (founder, 2026-12-04): `saveBlob` puts the link in the document and
      // keeps the file's URL alive behind its own Save button. A detached anchor is ignored by some browsers — the click
      // then followed the blob URL and the page showed a broken blob instead of the PDF — and revoking the URL a second
      // later pulled the file out from under a viewer that had just opened it.
      saveBlob(
        new Blob([bytes as BlobPart], { type: "application/pdf" }),
        signedFileName(file!.name),
      );
      if (first) burstConfetti();
    } catch (e) {
      console.error(e);
      toast.error(
        "Couldn't build the PDF. Try again, or tell the Software team which file it was.",
      );
    } finally {
      setBusy(false);
    }
  }

  const update = (id: string, patch: Partial<Placed>) =>
    setPlaced((p) => p.map((x) => (x.id === id ? ({ ...x, ...patch } as Placed) : x)));
  /** Growing or shrinking a box keeps the size for the next one, so a second line of text matches the first. */
  const resizeText = (id: string, size: number) => {
    const next = Math.min(MAX_TEXT_PT, Math.max(MIN_TEXT_PT, size));
    remember("resizing a line");
    setPlaced((list) =>
      list.map((x) => (x.id === id && x.kind === "text" ? { ...x, size: next } : x)),
    );
    setTextSize(next);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">
          {canEmail
            ? "Open a PDF, add text, dates and your signature where the form asks for them, then download it or email it. The file stays on your computer unless you email it."
            : "Open a PDF, then click the page to add text, dates and your signature. Drag each one where it belongs and size it to fit. Nothing is uploaded: the file stays on your computer."}
        </p>

        {!file ? (
          <div
            className="mt-4 flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-border p-8 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) void open(f);
            }}
          >
            <FileUp className="h-8 w-8 text-primary" />
            <p className="font-semibold">Drag a PDF here</p>
            <Button onClick={() => inputRef.current?.click()} disabled={busy}>
              {busy ? "Opening…" : "Choose a PDF"}
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="mr-auto min-w-0 truncate text-sm font-semibold">
                {file.name} · {pages.length} page{pages.length === 1 ? "" : "s"}
              </span>
              <Button variant="ghost" size="sm" onClick={startOver}>
                Open a different PDF
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant={tool === "text" ? "default" : "outline"}
                onClick={() => chooseTool("text")}
              >
                <Type className="h-4 w-4" />
                Add text
              </Button>
              <Button
                variant={tool === "date" ? "default" : "outline"}
                onClick={() => chooseTool("date")}
              >
                <CalendarDays className="h-4 w-4" />
                Add date
              </Button>
              <Button
                variant={tool === "sign" ? "default" : "outline"}
                onClick={() => chooseTool("sign")}
              >
                <PenLine className="h-4 w-4" />
                Sign
              </Button>
              {signature && (
                <Button variant="ghost" onClick={() => setSignOpen(true)}>
                  Change signature
                </Button>
              )}
              {tool && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setTool(null);
                    setEditingId(null);
                  }}
                >
                  Done adding
                </Button>
              )}
              <Button
                variant="outline"
                onClick={undo}
                disabled={!undoable}
                title={
                  undoable
                    ? `Undo ${past.current[past.current.length - 1]!.label}`
                    : "Nothing to undo yet"
                }
                aria-label={
                  undoable ? `Undo ${past.current[past.current.length - 1]!.label}` : "Undo"
                }
              >
                <Undo2 className="h-4 w-4" />
                Undo
              </Button>
              <span className="flex-1" />
              <Button variant="outline" onClick={download} disabled={busy}>
                <Download className="h-4 w-4" />
                Download
              </Button>
              {canSave && (
                <Button variant="outline" onClick={() => setSaveOpen(true)} disabled={busy}>
                  <Save className="h-4 w-4" />
                  Save
                </Button>
              )}
              {canEmail && mailboxes.length > 0 && (
                <Button onClick={() => setEmailOpen(true)} disabled={busy}>
                  <Mail className="h-4 w-4" />
                  Email
                </Button>
              )}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {tool === "text"
                ? "Click on the page where the words go, then type. Drag the arrows to move it and use A- and A+ to size it, then press the check mark to leave it on the page as plain text. Tap it again to change or delete it. Press Done adding for the next line."
                : tool === "date"
                  ? "Click the line the date goes on."
                  : tool === "sign"
                    ? "Click the signature line. Drag it into place afterwards if it needs nudging."
                    : "Use Add text, Add date or Sign, then click the page. Everything you add can be dragged and resized."}
            </p>
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void open(f);
          }}
        />
      </div>

      <div ref={wrapRef}>
        <div className="space-y-4">
          {doc &&
            pages.map((view, i) => (
              <PdfPage
                key={`${file?.name}-${i}`}
                doc={doc}
                index={i}
                view={view}
                placed={placed.filter((p) => p.page === i)}
                placing={!!tool}
                onPlace={(e) => place(i, e)}
                editingId={editingId}
                onEdit={setEditingId}
                onUpdate={update}
                onSize={resizeText}
                onBeforeChange={remember}
                onRemove={(id) => {
                  setPlaced((p) => p.filter((x) => x.id !== id));
                  setEditingId((cur) => (cur === id ? null : cur));
                }}
              />
            ))}
        </div>
      </div>

      <SignatureDialog
        open={signOpen}
        onOpenChange={setSignOpen}
        onSave={(s) => {
          setSignature(s);
          setTool("sign");
          setSignOpen(false);
        }}
      />
      {file && canEmail && mailboxes.length > 0 && (
        <EmailDialog
          open={emailOpen}
          onOpenChange={setEmailOpen}
          fileName={signedFileName(file.name)}
          build={finished}
          mailboxes={mailboxes}
          onSent={() => setEmailVersion((v) => v + 1)}
        />
      )}
      {file && canSave && (
        <SavePdfDialog
          open={saveOpen}
          onOpenChange={setSaveOpen}
          fileName={signedFileName(file.name)}
          build={finished}
          onSaved={(folderId) => {
            setSavedFolderId(folderId);
            setShelfVersion((v) => v + 1);
          }}
        />
      )}
      {canEmail && canStudio && <PdfTemplateStudio />}
      {canEmail && !canStudio && (
        <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          The template library is kept by a super admin.
          {hrPackets
            ? " You can send a signature packet and see what comes back; the reply inbox and counter-signing are a super admin's."
            : " Signature packets are a super admin's or HR's job."}
        </p>
      )}
      {canEmail && packets && <PdfPacketCenter />}
      {canEmail && !packets && hrPackets && <PdfPacketCenter mode="hr" />}
      {canEmail && <PdfEmailLog refreshKey={emailVersion} />}
      {canSave && <PdfShelfPanel refreshKey={shelfVersion} focusFolderId={savedFolderId} />}
    </div>
  );
}

function PdfPage({
  doc,
  index,
  view,
  placed,
  placing,
  editingId,
  onEdit,
  onPlace,
  onUpdate,
  onSize,
  onBeforeChange,
  onRemove,
}: {
  doc: PDFDocumentProxy;
  index: number;
  view: PageView;
  placed: Placed[];
  placing: boolean;
  editingId: string | null;
  onEdit: (id: string | null) => void;
  onPlace: (e: React.MouseEvent<HTMLDivElement>) => void;
  onUpdate: (id: string, patch: Partial<Placed>) => void;
  onSize: (id: string, size: number) => void;
  onBeforeChange: (label: string) => void;
  onRemove: (id: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { viewport } = view;

  useEffect(() => {
    let task: { cancel: () => void; promise: Promise<void> } | undefined;
    let live = true;
    void doc.getPage(index + 1).then((page) => {
      const canvas = canvasRef.current;
      if (!live || !canvas) return;
      // Drawn at the screen's pixel density so text stays sharp, but never past ~2400 px, which keeps a very
      // large page from asking for a canvas bigger than a phone's memory allows.
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        Math.max(1, 2400 / Math.max(viewport.width, viewport.height)),
      );
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      task = page.render({
        canvas,
        canvasContext: canvas.getContext("2d")!,
        viewport,
        transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0],
      });
      task.promise.catch(() => {});
    });
    return () => {
      live = false;
      task?.cancel();
    };
  }, [doc, index, viewport]);

  return (
    <div className="overflow-x-auto">
      <div
        className="relative mx-auto bg-white shadow-sm ring-1 ring-border"
        style={{ width: viewport.width, height: viewport.height }}
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0"
          style={{ width: viewport.width, height: viewport.height }}
        />
        <div className={`absolute inset-0 ${placing ? "cursor-crosshair" : ""}`} onClick={onPlace}>
          {placed.map((p) => (
            <PlacedItem
              key={p.id}
              item={p}
              scale={viewport.scale}
              bounds={{ width: viewport.width, height: viewport.height }}
              open={editingId === p.id}
              placing={placing}
              onOpen={() => onEdit(p.id)}
              onClose={() => onEdit(null)}
              onUpdate={onUpdate}
              onSize={onSize}
              onBeforeChange={onBeforeChange}
              onRemove={onRemove}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * A placed line's drawn box: its width in `ch` at the line's own size, and one line plus the 1px border and 4px
 * padding the PDF is measured from (TEXT_INSET_PX). These are the same numbers `textAnchor` exports with.
 */
function lineBoxStyle(text: string, size: number) {
  return {
    width: `${Math.max(4, text.length + 2)}ch`,
    height: size * TEXT_LINE_EM + TEXT_INSET_PX * 2,
    fontSize: size,
    fontFamily: TEXT_FAMILY,
  };
}

/**
 * The field inside that box. Its font is ZOOM_PROOF_PX, so iOS Safari never zooms the page when a line is tapped, and
 * it is scaled down to the line's own size; its box is sized in that 16px space, which is why the percentages are
 * divided by the scale. It fills the same frame and sits on the same baseline the words had at the line's own size.
 */
function lineTextStyle(size: number) {
  const zoom = size / ZOOM_PROOF_PX;
  const inset = TEXT_INSET_PX - 1;
  return {
    left: inset,
    top: inset,
    width: `calc((100% - ${inset * 2}px) / ${zoom})`,
    height: `calc((100% - ${inset * 2}px) / ${zoom})`,
    fontSize: ZOOM_PROOF_PX,
    lineHeight: TEXT_LINE_EM,
    fontFamily: TEXT_FAMILY,
    transform: `scale(${zoom})`,
    transformOrigin: "top left",
    minHeight: 0,
  };
}

function PlacedItem({
  item,
  scale,
  bounds,
  open,
  placing,
  onOpen,
  onClose,
  onUpdate,
  onSize,
  onBeforeChange,
  onRemove,
}: {
  item: Placed;
  scale: number;
  bounds: { width: number; height: number };
  open: boolean;
  /** Placing a new line: checked lines must let the tap through to the page instead of catching it. */
  placing: boolean;
  onOpen: () => void;
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<Placed>) => void;
  onSize: (id: string, size: number) => void;
  /** Records the line as it was before the change about to happen, for Undo. */
  onBeforeChange: (label: string) => void;
  onRemove: (id: string) => void;
}) {
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    /** The history entry is taken on the first real movement, not on a tap of the handle. */
    moved: boolean;
  } | null>(null);
  const size = (item.kind === "text" ? item.size : TEXT_PT) * scale;
  const inputEl = useRef<HTMLInputElement>(null);
  /** The line's drawn box; its size is what the bar is placed beside. */
  const boxRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const barKey = item.kind === "text" ? item.size : item.width;
  const [barBox, setBarBox] = useState({ width: 0, height: 0 });

  // The bar's own size decides whether it fits beside the line, so measure it after every render that can change it.
  useEffect(() => {
    const el = barRef.current;
    if (!open || !el) return;
    const rect = el.getBoundingClientRect();
    setBarBox((prev) =>
      Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
        ? prev
        : { width: rect.width, height: rect.height },
    );
  }, [open, item.kind, barKey, bounds.width]);

  useEffect(() => {
    if (!open || item.kind !== "text") return;
    const el = inputEl.current;
    if (!el) return;
    // Focusing a line near the right edge must not shift the page sideways inside its scroll box.
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [open, item.kind]);

  const down = (e: ReactPointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, left: item.left, top: item.top, moved: false };
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const left = Math.max(0, Math.min(bounds.width - 20, d.left + e.clientX - d.x));
    const top = Math.max(0, Math.min(bounds.height - 10, d.top + e.clientY - d.y));
    if (!d.moved) {
      if (left === item.left && top === item.top) return;
      d.moved = true;
      onBeforeChange(item.kind === "text" ? "moving a line" : "moving the signature");
    }
    onUpdate(item.id, { left, top });
  };
  const up = () => {
    drag.current = null;
  };

  // Checking a line off leaves it as plain text on the page: no border, no black bar, nothing in the way of the
  // next line. Tapping the words brings the bar back, which is how a line is edited, moved or deleted.
  if (!open) {
    return (
      <div className="pointer-events-none absolute" style={{ left: item.left, top: item.top }}>
        {item.kind === "text" ? (
          // The checked line is the very same field, locked and drawn without its border, so pressing the check mark
          // cannot move the words: the field is drawn at 16px and scaled to the line's size (see lineTextStyle), and the
          // editing state is that same field, so both states share one frame and one baseline.
          <div
            ref={boxRef}
            className={`pointer-events-auto relative cursor-text rounded border border-transparent hover:outline-1 hover:outline-dashed hover:outline-foreground/30 ${
              placing ? "" : "pdf-tap"
            }`}
            style={lineBoxStyle(item.text, size)}
            onClick={onOpen}
          >
            <input
              aria-label="Edit this text"
              className="pointer-events-none absolute block cursor-text border-0 bg-transparent p-0 text-[#0b0b0b]"
              style={lineTextStyle(size)}
              value={item.text}
              readOnly
              tabIndex={-1}
              onFocus={(e) => e.currentTarget.blur()}
            />
          </div>
        ) : (
          // The phone stylesheet gives every button a 44px thumb target, which centres this picture below the box the
          // PDF is drawn from. The checked signature is drawn geometry, so its frame opts out inline and `.pdf-tap`
          // gives it a centred 44px overlay instead, which moves nothing and still catches a thumb. While a new line is
          // being placed the overlay is off, so a tap just beside it still lands on the page, but the picture itself
          // always reopens its line.
          <button
            type="button"
            aria-label="Edit the signature"
            className={`relative block min-h-0 cursor-pointer border-0 p-0 hover:outline-1 hover:outline-dashed hover:outline-foreground/40 ${
              placing ? "" : "pdf-tap"
            } pointer-events-auto`}
            style={{ minHeight: 0 }}
            onClick={onOpen}
          >
            <img
              src={item.sig.src}
              alt="Signature"
              draggable={false}
              className="block"
              style={{ width: item.width, height: item.width / item.sig.ratio }}
            />
          </button>
        )}
      </div>
    );
  }

  // Beside the line when there is room, under it when there is not, always clamped to the page, so the bar can never
  // run off the right edge of a phone.
  const textWidth = item.kind === "text" ? (boxRef.current?.offsetWidth ?? 0) : item.width;
  const textHeight =
    item.kind === "text" ? (boxRef.current?.offsetHeight ?? 0) : item.width / item.sig.ratio;
  const roomBeside = barBox.width > 0 && item.left + textWidth + 4 + barBox.width <= bounds.width;
  const barLeft = roomBeside
    ? textWidth + 4
    : Math.max(0, Math.min(item.left, bounds.width - barBox.width)) - item.left;
  const barTop = roomBeside
    ? Math.max(0, (textHeight - barBox.height) / 2)
    : Math.min(textHeight + 2, Math.max(0, bounds.height - barBox.height));

  return (
    <div className="pointer-events-none absolute" style={{ left: item.left, top: item.top }}>
      {item.kind === "text" ? (
        // The same drawn frame as the checked line, which the export is measured from: the box is drawn here and the
        // field inside it is the 16px one scaled back to the line's size, so focusing it never zooms a phone and the
        // frame the PDF is measured from cannot be stretched by the phone stylesheet's 44px field floor.
        <div
          ref={boxRef}
          className="pointer-events-auto relative rounded border border-dashed border-foreground/40 bg-transparent focus-within:ring-2 focus-within:ring-ring"
          style={lineBoxStyle(item.text, size)}
        >
          <input
            ref={inputEl}
            aria-label="Text on page"
            className="pointer-events-auto absolute block border-0 bg-transparent p-0 text-[#0b0b0b] focus:outline-none"
            style={lineTextStyle(size)}
            value={item.text}
            placeholder="Type here"
            onChange={(e) => onUpdate(item.id, { text: e.target.value })}
          />
        </div>
      ) : (
        <img
          src={item.sig.src}
          alt="Signature"
          draggable={false}
          className="pointer-events-auto rounded outline outline-1 outline-dashed outline-foreground/40"
          style={{ width: item.width, height: item.width / item.sig.ratio }}
        />
      )}
      <div
        ref={barRef}
        className="pointer-events-auto absolute z-10 flex items-center gap-0.5 rounded bg-foreground px-1 py-1 text-[10px] font-semibold text-background shadow-sm"
        style={{ left: barLeft, top: barTop, maxWidth: bounds.width }}
      >
        <button
          type="button"
          aria-label="Move"
          className="flex h-6 w-6 cursor-move touch-none items-center justify-center rounded bg-background/20"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
        >
          <Move className="h-3.5 w-3.5" />
        </button>
        {item.kind === "text" ? (
          <>
            <button
              type="button"
              aria-label="Smaller text"
              className="flex min-w-11 items-center justify-center rounded px-1 disabled:opacity-40"
              disabled={item.size <= MIN_TEXT_PT}
              onClick={() => onSize(item.id, item.size - TEXT_STEP_PT)}
            >
              A−
            </button>
            <span className="min-w-9 text-center">{item.size}pt</span>
            <button
              type="button"
              aria-label="Larger text"
              className="flex min-w-11 items-center justify-center rounded px-1 disabled:opacity-40"
              disabled={item.size >= MAX_TEXT_PT}
              onClick={() => onSize(item.id, item.size + TEXT_STEP_PT)}
            >
              A+
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label="Smaller signature"
              className="flex min-w-11 items-center justify-center rounded px-1 disabled:opacity-40"
              disabled={Math.round(item.width / scale) <= MIN_SIGN_PT}
              onClick={() => {
                onBeforeChange("resizing the signature");
                onUpdate(item.id, {
                  width:
                    Math.max(MIN_SIGN_PT, Math.round(item.width / scale) - SIGN_STEP_PT) * scale,
                });
              }}
            >
              −
            </button>
            <span className="min-w-9 text-center">{Math.round(item.width / scale)}pt</span>
            <button
              type="button"
              aria-label="Larger signature"
              className="flex min-w-11 items-center justify-center rounded px-1 disabled:opacity-40"
              disabled={Math.round(item.width / scale) >= MAX_SIGN_PT}
              onClick={() => {
                onBeforeChange("resizing the signature");
                onUpdate(item.id, {
                  width:
                    Math.min(MAX_SIGN_PT, Math.round(item.width / scale) + SIGN_STEP_PT) * scale,
                });
              }}
            >
              +
            </button>
          </>
        )}
        <button
          type="button"
          aria-label="Done with this line"
          title="Done with this line"
          className="flex h-6 w-6 items-center justify-center rounded bg-background text-foreground"
          onClick={() => {
            // An empty line has nothing to keep, so checking it off throws it away.
            if (item.kind === "text" && !item.text.trim()) {
              onBeforeChange("deleting an empty line");
              onRemove(item.id);
              return;
            }
            onBeforeChange(
              item.kind === "text" ? "checking off a line" : "checking off the signature",
            );
            onClose();
          }}
        >
          <Check className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Remove"
          className="flex h-6 w-6 items-center justify-center rounded bg-background/20"
          onClick={() => {
            onBeforeChange(item.kind === "text" ? "deleting a line" : "deleting the signature");
            onRemove(item.id);
          }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function SignatureDialog({
  open,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSave: (s: Signature) => void;
}) {
  const [mode, setMode] = useState<"type" | "draw">("type");
  const [name, setName] = useState("");
  const [drawn, setDrawn] = useState(false);
  const padRef = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  function point(e: ReactPointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget,
      r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    };
  }
  function stroke(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!last.current) return;
    const ctx = e.currentTarget.getContext("2d")!;
    const p = point(e);
    ctx.strokeStyle = "#0b0b0b";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    setDrawn(true);
  }
  function clear() {
    const c = padRef.current;
    c?.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setDrawn(false);
  }

  async function save() {
    let sig: Signature | null = null;
    if (mode === "type") {
      await document.fonts.load(`600 72px ${SIGN_FONT}`);
      const c = document.createElement("canvas");
      c.width = 900;
      c.height = 160;
      const ctx = c.getContext("2d")!;
      ctx.font = `600 72px ${SIGN_FONT}`;
      ctx.fillStyle = "#0b0b0b";
      ctx.textBaseline = "middle";
      ctx.fillText(name.trim(), 10, 80, 880);
      sig = trimmedSignature(c);
    } else if (padRef.current) {
      sig = trimmedSignature(padRef.current);
    }
    if (sig) onSave(sig);
  }

  const ready = mode === "type" ? !!name.trim() : drawn;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Your signature</DialogTitle>
        </DialogHeader>
        {/* A button, not a tab (founder, 2026-12-10): Tab and Shift+Tab moved off it onto a drawn signature or a
            typed name, so the key that always goes to the next control is a switch's arrow keys instead. */}
        <Tabs value={mode} onValueChange={(v) => setMode(v as "type" | "draw")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="type">Type</TabsTrigger>
            <TabsTrigger value="draw">Draw</TabsTrigger>
          </TabsList>
          <TabsContent value="type" className="space-y-3">
            <Label htmlFor="sig-name">Your full name</Label>
            <Input
              id="sig-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
            <div
              className="flex h-20 items-center justify-center overflow-hidden rounded-lg border border-border bg-white px-3 text-4xl text-[#0b0b0b]"
              style={{ fontFamily: SIGN_FONT, fontWeight: 600 }}
            >
              {name.trim() || (
                <span className="text-base text-muted-foreground" style={{ fontFamily: "inherit" }}>
                  Your signature appears here
                </span>
              )}
            </div>
          </TabsContent>
          <TabsContent value="draw" className="space-y-2">
            <canvas
              ref={padRef}
              width={900}
              height={300}
              className="h-40 w-full touch-none rounded-lg border border-border bg-white"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                last.current = point(e);
              }}
              onPointerMove={stroke}
              onPointerUp={() => {
                last.current = null;
              }}
            />
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>Sign with your mouse or finger.</span>
              {drawn && (
                <Button variant="ghost" size="sm" onClick={clear}>
                  Clear
                </Button>
              )}
            </div>
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button onClick={save} disabled={!ready}>
            Use this signature
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EmailDialog({
  open,
  onOpenChange,
  fileName,
  build,
  mailboxes,
  onSent,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  fileName: string;
  build: () => Promise<Uint8Array>;
  mailboxes: readonly PdfMailbox[];
  onSent?: () => void;
}) {
  const send = useServerFn(sendPdfEmail);
  const [to, setTo] = useState("");
  const [from, setFrom] = useState<PdfMailbox>(mailboxes[0] ?? "admin");
  const [subject, setSubject] = useState(fileName.replace(/\.pdf$/i, ""));
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  useEffect(() => {
    setSubject(fileName.replace(/\.pdf$/i, ""));
  }, [fileName]);

  const recipients = to
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const valid =
    recipients.length > 0 &&
    recipients.length <= 5 &&
    recipients.every((r) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r));

  async function submit() {
    setSending(true);
    try {
      const bytes = await build();
      if (bytes.length > PDF_EMAIL_MAX_BYTES)
        throw new Error(
          "This PDF is over 10 MB, too big to email. Download it and share it another way.",
        );
      await send({
        data: {
          to: recipients,
          from,
          subject: subject.trim(),
          message,
          fileName,
          pdf: toBase64(bytes),
        },
      });
      toast.success(
        `Sent to ${recipients.join(", ")}. The delivery result appears under Recent PDF emails.`,
      );
      onSent?.();
      onOpenChange(false);
      setTo("");
      setMessage("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Email could not be sent.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-lg overflow-hidden">
        <DialogHeader>
          <DialogTitle>Email this PDF</DialogTitle>
        </DialogHeader>
        <div className="min-w-0 space-y-3">
          <div className="space-y-1">
            <Label htmlFor="pdf-to">To</Label>
            <Input
              id="pdf-to"
              type="email"
              multiple
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="name@example.com"
            />
            <p className="text-xs text-muted-foreground">Up to 5 addresses, separated by commas.</p>
          </div>
          <div className="space-y-1">
            <Label>From</Label>
            <Select value={from} onValueChange={(v) => setFrom(v as PdfMailbox)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {mailboxes.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}@camethroughaudio.com
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Replies go to this mailbox.</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="pdf-subject">Subject</Label>
            <Input
              id="pdf-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="pdf-message">Message (optional)</Label>
            <Textarea
              id="pdf-message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              maxLength={5000}
            />
          </div>
          <p className="min-w-0 text-sm text-muted-foreground">
            Attached: <span className="break-all font-semibold text-foreground">{fileName}</span>
          </p>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={!valid || !subject.trim() || sending}>
            <Mail className="h-4 w-4" />
            {sending ? "Sending…" : "Send"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
