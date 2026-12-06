"use client";

import { useMemo, useState } from "react";
import { Eraser } from "lucide-react";
import { Button, CopyButton, TextArea } from "./ui";

const STOPWORDS = new Set(
  "the a an and or but if then else for to of in on at by with from as is are was were be been being it its this that these those i you he she we they them his her their our your my me him us who which what when where how not no so very can will just do does did doing have has had there their about into over under again more most some such only own same than too also".split(" "),
);

interface Stats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingMinutes: number;
  speakingMinutes: number;
}

function computeStats(text: string): Stats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const sentences = trimmed ? (trimmed.match(/[.!?"')\]]+(\s|$)/g) ?? []).length || (words ? 1 : 0) : 0;
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
  return {
    words,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, "").length,
    sentences,
    paragraphs,
    readingMinutes: words / 200,
    speakingMinutes: words / 130,
  };
}

function formatMinutes(minutes: number): string {
  if (minutes <= 0) return "0 sec";
  const totalSeconds = Math.round(minutes * 60);
  if (totalSeconds < 60) return `${totalSeconds} sec`;
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return s ? `${m} min ${s} sec` : `${m} min`;
}

export default function WordCounter() {
  const [text, setText] = useState("");

  const stats = useMemo(() => computeStats(text), [text]);
  const keywords = useMemo(() => {
    const counts = new Map<string, number>();
    for (const word of text.toLowerCase().match(/[\p{L}']{3,}/gu) ?? []) {
      if (STOPWORDS.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [text]);

  const statCards = [
    { label: "Words", value: stats.words.toLocaleString("en-NG") },
    { label: "Characters", value: stats.characters.toLocaleString("en-NG") },
    { label: "Characters (no spaces)", value: stats.charactersNoSpaces.toLocaleString("en-NG") },
    { label: "Sentences", value: stats.sentences.toLocaleString("en-NG") },
    { label: "Paragraphs", value: stats.paragraphs.toLocaleString("en-NG") },
    { label: "Reading time", value: formatMinutes(stats.readingMinutes) },
    { label: "Speaking time", value: formatMinutes(stats.speakingMinutes) },
    { label: "Average word length", value: stats.words ? (stats.charactersNoSpaces / stats.words).toFixed(1) : "0" },
  ];

  return (
    <div className="space-y-5">
      <TextArea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={10}
        placeholder="Type or paste your text here — statistics update live as you write. Nothing is uploaded anywhere."
        aria-label="Text to analyse"
        className="text-[15px]"
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{card.label}</p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-navy-950">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 p-4">
        <p className="text-[13px] font-bold text-navy-950">Top keywords</p>
        <p className="text-xs text-slate-400">Common English words excluded — useful for spotting repetition.</p>
        {keywords.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Start writing to see which words appear most.</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {keywords.map(([word, count]) => (
              <span key={word} className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800">
                {word}
                <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{count}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <CopyButton text={text} label="Copy text" />
        <Button type="button" variant="ghost" onClick={() => setText("")} disabled={!text}>
          <Eraser className="h-4 w-4" aria-hidden="true" /> Clear
        </Button>
      </div>
    </div>
  );
}
