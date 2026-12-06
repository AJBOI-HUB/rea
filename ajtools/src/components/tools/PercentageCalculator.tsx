"use client";

import { useMemo, useState } from "react";
import { Tabs, Field, TextInput, ResultGrid, ResultItem, BigResult, parseNumber } from "./ui";

const MODES = [
  { id: "of", label: "X% of Y" },
  { id: "isWhat", label: "X is what % of Y?" },
  { id: "change", label: "% change" },
  { id: "apply", label: "Add / remove %" },
];

export default function PercentageCalculator() {
  const [mode, setMode] = useState("of");
  const [x, setX] = useState("");
  const [y, setY] = useState("");

  const xv = parseNumber(x);
  const yv = parseNumber(y);

  const result = useMemo(() => {
    if (mode === "of") {
      if (xv === null || yv === null) return null;
      return { primary: (xv / 100) * yv, label: `${xv}% of ${yv.toLocaleString("en-NG")}`, isPct: false };
    }
    if (mode === "isWhat") {
      if (xv === null || yv === null || yv === 0) return null;
      return { primary: (xv / yv) * 100, label: `${xv.toLocaleString("en-NG")} as a percentage of ${yv.toLocaleString("en-NG")}`, isPct: true };
    }
    if (mode === "change") {
      if (xv === null || yv === null || xv === 0) return null;
      const pct = ((yv - xv) / Math.abs(xv)) * 100;
      return { primary: pct, label: pct >= 0 ? "Increase" : "Decrease", isPct: true };
    }
    if (xv === null || yv === null) return null;
    return { primary: yv * (1 + xv / 100), secondary: yv * (1 - xv / 100), label: `${yv.toLocaleString("en-NG")} ± ${xv}%`, isPct: false };
  }, [mode, xv, yv]);

  const fmt = (n: number) => n.toLocaleString("en-NG", { maximumFractionDigits: 4 });

  return (
    <div className="space-y-5">
      <Tabs tabs={MODES} active={mode} onChange={setMode} label="Percentage question type" />

      {mode === "of" && (
        <p className="text-sm text-slate-600">Enter the percentage and the amount to find that percentage of it.</p>
      )}
      {mode === "isWhat" && (
        <p className="text-sm text-slate-600">Enter the part and the whole to find what percentage the part represents.</p>
      )}
      {mode === "change" && (
        <p className="text-sm text-slate-600">Enter the old value and the new value to measure the percentage change between them.</p>
      )}
      {mode === "apply" && (
        <p className="text-sm text-slate-600">Enter a value and a percentage to see it increased and decreased by that percentage.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {mode !== "apply" ? (
          <>
            <Field label={mode === "of" ? "Percentage (X)" : mode === "isWhat" ? "Part value (X)" : "Old value (X)"} required>
              <TextInput inputMode="decimal" value={x} onChange={(e) => setX(e.target.value)} placeholder={mode === "of" ? "7.5" : "2500"} />
            </Field>
            <Field label={mode === "of" ? "Amount (Y)" : mode === "isWhat" ? "Whole value (Y)" : "New value (Y)"} required>
              <TextInput inputMode="decimal" value={y} onChange={(e) => setY(e.target.value)} placeholder="20000" />
            </Field>
          </>
        ) : (
          <>
            <Field label="Value (Y)" required>
              <TextInput inputMode="decimal" value={y} onChange={(e) => setY(e.target.value)} placeholder="50000" />
            </Field>
            <Field label="Percentage (X)" required>
              <TextInput inputMode="decimal" value={x} onChange={(e) => setX(e.target.value)} placeholder="10" />
            </Field>
          </>
        )}
      </div>

      {result ? (
        <div className="space-y-3">
          {mode === "apply" && result.secondary !== undefined ? (
            <>
              <BigResult label={`${fmt(yv ?? 0)} increased by ${fmt(xv ?? 0)}%`} value={fmt(result.primary)} />
              <BigResult label={`${fmt(yv ?? 0)} decreased by ${fmt(xv ?? 0)}%`} value={fmt(result.secondary)} />
            </>
          ) : mode === "of" && result ? (
            <ResultGrid>
              <ResultItem label={result.label} value={fmt(result.primary)} />
            </ResultGrid>
          ) : mode === "isWhat" && result ? (
            <ResultGrid>
              <ResultItem label={result.label} value={`${fmt(result.primary)}%`} />
            </ResultGrid>
          ) : mode === "change" && result ? (
            <>
              <BigResult
                label={result.primary >= 0 ? "Percentage increase" : "Percentage decrease"}
                value={`${fmt(Math.abs(result.primary))}%`}
                sub={`${fmt(xv ?? 0)} → ${fmt(yv ?? 0)}`}
              />
              <ResultGrid>
                <ResultItem label="Absolute difference" value={fmt(Math.abs((yv ?? 0) - (xv ?? 0)))} />
              </ResultGrid>
            </>
          ) : null}
        </div>
      ) : (
        (xv !== null || yv !== null) && (
          <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
            {mode === "isWhat" && yv === 0 ? "The whole value (Y) cannot be zero." : mode === "change" && xv === 0 ? "The old value (X) cannot be zero." : "Enter valid numbers in both fields to see the result."}
          </p>
        )
      )}
    </div>
  );
}
