"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Combine, Loader2, Plus, Trash2 } from "lucide-react";
import { Button, Note, EmptyState } from "./ui";
import { downloadBlob } from "@/lib/client";
import { PDFDocument } from "pdf-lib";

interface Item {
  id: string;
  file: File;
  sizeKb: number;
}

async function isPdf(file: File): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  return head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46; // %PDF
}

export default function PdfMerger() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files);
    for (const file of list) {
      if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
        setError(`"${file.name}" is not a PDF file.`);
        return;
      }
    }
    setError("");
    setItems((prev) => [
      ...prev,
      ...list.map((file) => ({ id: `${file.name}-${Date.now()}-${Math.random()}`, file, sizeKb: Math.round(file.size / 1024) })),
    ]);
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

  async function merge() {
    if (items.length < 2) {
      setError("Add at least two PDF files to merge.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      for (const item of items) {
        if (!(await isPdf(item.file))) throw new Error(`"${item.file.name}" does not look like a valid PDF file.`);
      }
      const merged = await PDFDocument.create();
      for (const item of items) {
        const source = await PDFDocument.load(await item.file.arrayBuffer(), { ignoreEncryption: true });
        const pages = await merged.copyPages(source, source.getPageIndices());
        pages.forEach((page) => merged.addPage(page));
      }
      const bytes = await merged.save();
      downloadBlob("ajtools-merged.pdf", new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Merging failed. Check that all files are valid PDFs.");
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
        <p className="text-sm text-slate-600">Drag PDF files here, or</p>
        <Button type="button" variant="secondary" className="mt-3" onClick={() => inputRef.current?.click()}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Choose PDF files
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <p className="mt-2 text-xs text-slate-400">Files never leave your device — merging happens in your browser</p>
      </div>

      {items.length === 0 ? (
        <EmptyState message="Add two or more PDFs, arrange the order, then merge into one file." />
      ) : (
        <div className="space-y-2">
          <p className="text-[13px] font-semibold text-navy-950">Merge order ({items.length})</p>
          {items.map((item, index) => (
            <div key={item.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[11px] font-bold text-red-600">
                PDF
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-navy-950">{item.file.name}</p>
                <p className="text-xs text-slate-400">{item.sizeKb.toLocaleString("en-NG")} KB · position {index + 1}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => move(item.id, -1)} disabled={index === 0} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-30" aria-label="Move up">
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => move(item.id, 1)} disabled={index === items.length - 1} className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-30" aria-label="Move down">
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))} className="rounded-lg p-2 text-red-500 transition hover:bg-red-50" aria-label="Remove file">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {error && <Note tone="error">{error}</Note>}

      <Button type="button" onClick={merge} disabled={busy || items.length < 2} className="w-full">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Combine className="h-4 w-4" aria-hidden="true" />}
        {busy ? "Merging…" : `Merge ${items.length} PDF${items.length === 1 ? "" : "s"}`}
      </Button>
    </div>
  );
}
