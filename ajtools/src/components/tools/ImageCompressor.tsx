"use client";

import { useRef, useState } from "react";
import { FileDown, Loader2, Plus } from "lucide-react";
import { Button, Field, Select, Note } from "./ui";
import { downloadBlob } from "@/lib/client";

interface Result {
  name: string;
  originalKb: number;
  compressedKb: number;
  url: string;
  blob: Blob;
  extension: string;
}

async function compressImage(file: File, quality: number, maxWidth: number, format: string): Promise<Result> {
  const bitmap = await createImageBitmap(file);
  let width = bitmap.width;
  let height = bitmap.height;
  if (maxWidth > 0 && width > maxWidth) {
    height = Math.round((height * maxWidth) / width);
    width = maxWidth;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported on this device");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const extension = format === "image/webp" ? "webp" : format === "image/png" ? "png" : "jpg";
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, quality / 100));
  if (!blob) throw new Error("Compression failed");
  return {
    name: file.name,
    originalKb: file.size / 1024,
    compressedKb: blob.size / 1024,
    blob,
    extension,
    url: URL.createObjectURL(blob),
  };
}

export default function ImageCompressor() {
  const [quality, setQuality] = useState("70");
  const [maxWidth, setMaxWidth] = useState("0");
  const [format, setFormat] = useState("image/jpeg");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<File[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  async function run(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) {
      setError("Choose image files (JPG, PNG, WebP…).");
      return;
    }
    setBusy(true);
    setError("");
    setResults([]);
    const out: Result[] = [];
    const errors: string[] = [];
    for (const file of images) {
      try {
        out.push(await compressImage(file, Number(quality) || 70, Number(maxWidth) || 0, format));
      } catch {
        errors.push(file.name);
      }
    }
    setResults(out);
    if (errors.length) setError(`Could not compress: ${errors.join(", ")}`);
    setBusy(false);
  }

  const savedTotal =
    results.length > 0
      ? results.reduce((sum, r) => sum + r.originalKb, 0) - results.reduce((sum, r) => sum + r.compressedKb, 0)
      : 0;
  const originalTotal = results.reduce((sum, r) => sum + r.originalKb, 0);
  const pct = originalTotal > 0 ? (savedTotal / originalTotal) * 100 : 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={`Quality — ${quality}%`} hint="60–80 is usually invisible to the eye">
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={quality}
            onChange={(e) => setQuality(e.target.value)}
            className="mt-2 w-full accent-blue-600"
            aria-label="Compression quality"
          />
        </Field>
        <Field label="Max width (px)" hint="0 = keep original width">
          <input
            inputMode="numeric"
            value={maxWidth}
            onChange={(e) => setMaxWidth(e.target.value.replace(/[^\d]/g, ""))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 focus:border-blue-500 focus:outline-none"
            aria-label="Maximum width in pixels"
          />
        </Field>
        <Field label="Output format">
          <Select
            value={format}
            onChange={setFormat}
            aria-label="Output format"
            options={[
              { value: "image/jpeg", label: "JPEG (best for photos)" },
              { value: "image/webp", label: "WebP (smallest)" },
              { value: "image/png", label: "PNG (keeps transparency)" },
            ]}
          />
        </Field>
      </div>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const files = Array.from(e.dataTransfer.files);
          setSelected(files);
          void run(files);
        }}
        className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 p-6 text-center transition hover:border-blue-400"
      >
        <p className="text-sm text-slate-600">Drag images here, or</p>
        <Button
          type="button"
          variant="secondary"
          className="mt-3"
          onClick={() => inputRef.current?.click()}
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Choose images
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            setSelected(files);
            void run(files);
            e.target.value = "";
          }}
        />
        <p className="mt-2 text-xs text-slate-400">Your originals are never modified or uploaded</p>
      </div>

      {busy && (
        <p className="flex items-center gap-2 text-sm text-slate-500" role="status">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Compressing…
        </p>
      )}

      {error && <Note tone="error">{error}</Note>}

      {results.length > 0 && (
        <div className="space-y-3">
          <Note tone="success">
            {results.length} image{results.length === 1 ? "" : "s"} compressed — {savedTotal < 1024
              ? `${savedTotal.toFixed(0)} KB`
              : `${(savedTotal / 1024).toFixed(2)} MB`}{" "}
            saved ({pct.toFixed(0)}% smaller).
          </Note>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Image</th>
                  <th className="px-3 py-2.5">Before</th>
                  <th className="px-3 py-2.5">After</th>
                  <th className="px-3 py-2.5">Saved</th>
                  <th className="px-3 py-2.5">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((r, i) => (
                  <tr key={i} className="odd:bg-white even:bg-slate-50/50">
                    <td className="max-w-40 truncate px-3 py-2 font-medium text-navy-950">{r.name}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-500">{r.originalKb.toFixed(0)} KB</td>
                    <td className="px-3 py-2 tabular-nums text-navy-950">{r.compressedKb.toFixed(0)} KB</td>
                    <td className="px-3 py-2 tabular-nums font-semibold text-emerald-700">
                      {r.originalKb > 0 ? `${(((r.originalKb - r.compressedKb) / r.originalKb) * 100).toFixed(0)}%` : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => downloadBlob(`${r.name.replace(/\.[^.]+$/, "")}-compressed.${r.extension}`, r.blob)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                      >
                        <FileDown className="h-3.5 w-3.5" aria-hidden="true" /> Save
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              for (const r of results) {
                downloadBlob(`${r.name.replace(/\.[^.]+$/, "")}-compressed.${r.extension}`, r.blob);
              }
            }}
          >
            Download all ({results.length})
          </Button>
        </div>
      )}
    </div>
  );
}
