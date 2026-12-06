"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileDown, Plus, Trash2, Loader2 } from "lucide-react";
import { Button, Field, Select, Note, EmptyState } from "./ui";
import { downloadBlob } from "@/lib/client";
import { PDFDocument } from "pdf-lib";

interface Item {
  id: string;
  file: File;
  url: string;
}

const PAGE_SIZES: Record<string, [number, number] | null> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  fit: null,
};

const MM_TO_PT = 2.834645669;

async function fileToImageBytes(file: File): Promise<{ bytes: Uint8Array; kind: "jpg" | "png" }> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  // JPEG magic: FF D8 FF ; PNG magic: 89 50 4E 47
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { bytes, kind: "jpg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { bytes, kind: "png" };
  // Anything else (WebP, GIF, AVIF…) — re-encode via canvas to JPEG
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported on this device");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("Could not read this image format");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), kind: "jpg" };
}

export default function ImageToPdf() {
  const [items, setItems] = useState<Item[]>([]);
  const [pageSize, setPageSize] = useState("a4");
  const [orientation, setOrientation] = useState("auto");
  const [marginMm, setMarginMm] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      items.forEach((item) => URL.revokeObjectURL(item.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const valid = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (valid.length === 0) {
      setError("Please choose image files (JPG, PNG, WebP…).");
      return;
    }
    setError("");
    setItems((prev) => [...prev, ...valid.map((file) => ({ id: `${file.name}-${Date.now()}-${Math.random()}`, file, url: URL.createObjectURL(file) }))]);
  }

  function removeItem(id: string) {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((i) => i.id !== id);
    });
  }

  function move(id: string, direction: -1 | 1) {
    setItems((prev) => {
      const index = prev.findIndex((i) => i.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function convert() {
    if (items.length === 0) {
      setError("Add at least one image first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const pdf = await PDFDocument.create();
      for (const item of items) {
        const { bytes, kind } = await fileToImageBytes(item.file);
        const image = kind === "jpg" ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
        const size = PAGE_SIZES[pageSize];
        const margin = (parseFloat(marginMm) || 0) * MM_TO_PT;
        const imgW = image.width;
        const imgH = image.height;
        let pageW: number;
        let pageH: number;
        if (!size) {
          pageW = imgW + margin * 2;
          pageH = imgH + margin * 2;
        } else {
          [pageW, pageH] = size;
        }
        if (orientation === "landscape" || (orientation === "auto" && imgW > imgH && size)) {
          [pageW, pageH] = [pageH, pageW];
        }
        const page = pdf.addPage([pageW, pageH]);
        const maxW = pageW - margin * 2;
        const maxH = pageH - margin * 2;
        const scale = Math.min(maxW / imgW, maxH / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        page.drawImage(image, {
          x: (pageW - drawW) / 2,
          y: (pageH - drawH) / 2,
          width: drawW,
          height: drawH,
        });
      }
      const bytes = await pdf.save();
      downloadBlob("ajtools-images.pdf", new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conversion failed. Try fewer or smaller images.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
        className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 p-6 text-center transition hover:border-blue-400"
      >
        <p className="text-sm text-slate-600">Drag images here, or</p>
        <Button type="button" variant="secondary" className="mt-3" onClick={() => inputRef.current?.click()}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Choose images
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <p className="mt-2 text-xs text-slate-400">JPG, PNG, WebP — processed entirely on your device</p>
      </div>

      {items.length > 0 && (
        <div className="space-y-2">
          <p className="text-[13px] font-semibold text-navy-950">Page order ({items.length})</p>
          {items.map((item, index) => (
            <div key={item.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.url} alt={`Preview of ${item.file.name}`} className="h-12 w-12 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-navy-950">{item.file.name}</p>
                <p className="text-xs text-slate-400">{(item.file.size / 1024).toFixed(0)} KB · page {index + 1}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => move(item.id, -1)} disabled={index === 0} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-30" aria-label="Move up">
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => move(item.id, 1)} disabled={index === items.length - 1} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-30" aria-label="Move down">
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => removeItem(item.id)} className="rounded-lg p-2 text-red-500 transition hover:bg-red-50" aria-label="Remove image">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Page size">
          <Select
            value={pageSize}
            onChange={setPageSize}
            aria-label="Page size"
            options={[
              { value: "a4", label: "A4" },
              { value: "letter", label: "US Letter" },
              { value: "fit", label: "Fit to image" },
            ]}
          />
        </Field>
        <Field label="Orientation">
          <Select
            value={orientation}
            onChange={setOrientation}
            aria-label="Orientation"
            options={[
              { value: "auto", label: "Auto per image" },
              { value: "portrait", label: "Portrait" },
              { value: "landscape", label: "Landscape" },
            ]}
          />
        </Field>
        <Field label="Page margin (mm)">
          <input
            inputMode="decimal"
            value={marginMm}
            onChange={(e) => setMarginMm(e.target.value.replace(/[^\d.]/g, ""))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 focus:border-blue-500 focus:outline-none"
            aria-label="Page margin in millimetres"
          />
        </Field>
      </div>

      {error && <Note tone="error">{error}</Note>}

      {items.length === 0 ? (
        <EmptyState message="Add images above, arrange them, then convert to a single PDF." />
      ) : (
        <Button type="button" onClick={convert} disabled={busy} className="w-full">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileDown className="h-4 w-4" aria-hidden="true" />}
          {busy ? "Converting…" : `Convert ${items.length} image${items.length === 1 ? "" : "s"} to PDF`}
        </Button>
      )}
    </div>
  );
}
