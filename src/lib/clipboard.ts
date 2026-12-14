/**
 * Copying a link on a phone (founder, 2026-12-14: iPhone first, then the desktop browsers).
 *
 * A phone lets a page write to the clipboard only while it is still handling the tap. A copy that waits for the server
 * first (a company signing link has to be made by the server) is refused, and the browser's own wording ("The request is
 * not allowed by the user agent or the platform in the current context") lands in the error toast. So the clipboard is
 * claimed now, inside the tap, and the link is written as soon as it arrives.
 *
 * When the clipboard is refused anyway, the old copy command still copies inside a tap, and the link is shown beside the
 * button so it can be selected by hand. Answers `true` when the link is copied, `false` when it is not; never throws.
 */
export async function copyOnTap(make: () => Promise<string>): Promise<boolean> {
  const write = claim();
  let text: string;
  try {
    text = await make();
  } catch {
    // The server call failed, and the caller shows why.
    return false;
  }
  try {
    if (await write) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // The claim was refused: one more try, then the old command below.
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyByCommand(text);
  }
}

/** The clipboard is claimed on the tap itself, before the link is known. */
function claim(): Promise<boolean> {
  try {
    const clipboard = navigator.clipboard;
    return clipboard?.writeText
      ? clipboard.writeText("").then(
          () => true,
          () => false,
        )
      : Promise.resolve(false);
  } catch {
    return Promise.resolve(false);
  }
}

/** The old copy command: it runs inside the tap and works where the clipboard API is refused. */
export function copyByCommand(text: string): boolean {
  try {
    const box = document.createElement("textarea");
    box.value = text;
    box.setAttribute("readonly", "");
    box.style.position = "fixed";
    box.style.opacity = "0";
    document.body.appendChild(box);
    box.select();
    box.setSelectionRange(0, text.length);
    const done = document.execCommand("copy");
    document.body.removeChild(box);
    return done;
  } catch {
    return false;
  }
}
