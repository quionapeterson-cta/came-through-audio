import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * A field lets the browser paste (founder, 2026-12-05). The streaming link field cancelled the browser's own paste from a
 * page-level listener and then wrote over what the browser inserted, which left it empty on a phone — and every fix that
 * worked around the browser in JavaScript failed for the same reason. This pins the rule across the app: a paste is the
 * browser's, so nothing here registers a page-level listener, re-runs the paste command, or marks a link field as a URL,
 * which is what a phone would not paste into. A paste handler is only ever for the paste iOS refuses — a URL copied in
 * another app, which it inserts into no field — so it reads the paste's own clipboard, never cancels the paste, and never
 * writes over a field the browser filled.
 */

/** Every file in the app, so the rule is checked against the whole codebase rather than one module. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(name) || /\.test\.(ts|tsx)$/.test(name)) return [];
    return [path];
  });
}

/** The code with its comments taken out, so prose that explains a rule never reads as a use of it. */
function code(path: string): string {
  return readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

const files = sourceFiles(join(process.cwd(), "src"));
/** The files that use a pattern, which is the whole assertion: a field that breaks the rule names itself. */
const using = (pattern: RegExp) => files.filter((path) => pattern.test(code(path)));

describe("the browser's own paste", () => {
  it("has no page-level listener to cancel it", () => {
    // A listener on the document is what cancelled the browser's paste and re-inserted the text by hand, and a copy or
    // cut listener beside it is the same mistake for the other two clipboard menus.
    expect(using(/addEventListener\(\s*["'](?:paste|copy|cut)["']/)).toEqual([]);
    expect(using(/execCommand\(\s*["']paste["']/)).toEqual([]);
  });

  it("never cancels a paste, and writes over none that landed", () => {
    // The handler is only for the paste iOS refuses, so it never calls preventDefault: the browser's own paste runs
    // first everywhere it can, and a field it filled is left exactly as it is (founder, 2026-12-05).
    const pastes = using(/\bonPaste\b/);
    expect(pastes.filter((path) => /preventDefault\s*\(/.test(code(path)))).toEqual([]);
    expect(using(/\bonBeforeInput\b/)).toEqual([]);
  });

  it("reads a clipboard only from the paste that carries it", () => {
    // Reading the clipboard anywhere else asks for the second prompt, after the paste the browser already made.
    expect(using(/clipboardData/).filter((path) => !/\bonPaste\b/.test(code(path)))).toEqual([]);
  });

  it("marks no link field as a URL", () => {
    // type="url" is what stopped a paste landing on a phone; inputMode="url" gives the same keyboard without it.
    expect(using(/type=["']url["']/)).toEqual([]);
  });

  it("checks the whole app", () => {
    // A scan that stopped finding files would pass every rule above without checking anything.
    expect(files.length).toBeGreaterThan(100);
  });
});
