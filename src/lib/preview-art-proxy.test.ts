import { describe, expect, it } from "vitest";

describe("the preview's copy of the art bucket", () => {
  it("is a chat preview and nothing else", async () => {
    const { previewAddress } = await import("@/lib/art-url");
    const preview = "pv-e1b5f1f23224-agent37-2e4b7e88-3d95-4ed4-a984-a417f52b2f3e.freebuff.site";
    expect(previewAddress("https:", preview, "")).toBe(`https://${preview}`);
    expect(previewAddress("https:", "camethroughaudio.com", "")).toBeNull();
    expect(previewAddress("http:", "localhost", "3000")).toBeNull();
    expect(previewAddress("https:", "evil.freebuff.site", "")).toBeNull();
  });

  it("serves a picture only, and only from the bucket's path", async () => {
    const { previewArtTarget, previewHost } = await import("@/lib/preview-art-proxy");
    const host = "pv-e1b5f1f23224-agent37-2e4b7e88-3d95-4ed4-a984-a417f52b2f3e.freebuff.site";
    expect(previewHost(host)).toBe(host);
    expect(previewHost("camethroughaudio.com")).toBeNull();
    expect(previewHost("localhost:3000")).toBeNull();
    // With no bucket configured (tests, local dev) there is nothing to proxy.
    expect(previewArtTarget("/art-cdn/icons/playful/a.webp", host)).toBeNull();
    expect(previewArtTarget("/art-cdn/../secret.png", host)).toBeNull();
    expect(previewArtTarget("/icons/playful/a.webp", host)).toBeNull();
  });
});
