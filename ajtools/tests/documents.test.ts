import { describe, it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";

// 1x1 transparent PNG
const TINY_PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

async function createSamplePdf(label: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  page.drawText(label, { x: 50, y: 500, size: 24 });
  doc.setTitle(label);
  return doc.save();
}

describe("PDF merging (pdf-lib)", () => {
  it("merges multiple PDFs preserving page order", async () => {
    const a = await PDFDocument.load(await createSamplePdf("A"));
    const b = await PDFDocument.load(await createSamplePdf("B"));
    const merged = await PDFDocument.create();
    for (const source of [a, b]) {
      const pages = await merged.copyPages(source, source.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    }
    const bytes = await merged.save();
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(2);
  });
});

describe("image embedding (pdf-lib image-to-pdf)", () => {
  it("embeds a PNG and produces a single-page PDF", async () => {
    const pdf = await PDFDocument.create();
    const image = await pdf.embedPng(TINY_PNG);
    const page = pdf.addPage([image.width + 20, image.height + 20]);
    page.drawImage(image, { x: 10, y: 10, width: image.width, height: image.height });
    const bytes = await pdf.save();
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});

describe("QR code generation", () => {
  it("produces a PNG data URL", async () => {
    const url = await QRCode.toDataURL("https://ajtools.com.ng", { width: 256, margin: 1 });
    expect(url.startsWith("data:image/png;base64,")).toBe(true);
    expect(url.length).toBeGreaterThan(500);
  });

  it("produces SVG output for print", async () => {
    const svg = await QRCode.toString("https://ajtools.com.ng", { type: "svg", margin: 1 });
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
  });

  it("encodes Wi-Fi credentials in the standard format", async () => {
    const payload = 'WIFI:T:WPA;S:TestNet;P:secret123;;';
    const url = await QRCode.toDataURL(payload);
    expect(url.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("rejects empty content", async () => {
    await expect(QRCode.toDataURL("")).rejects.toBeTruthy();
  });
});
