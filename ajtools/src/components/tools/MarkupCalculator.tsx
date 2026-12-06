"use client";

import { useMemo, useState } from "react";
import { Tabs, Field, TextInput, CurrencySelect, ResultGrid, ResultItem, BigResult, parseNumber, Note } from "./ui";
import { formatMoney, formatNumber } from "@/lib/format";

const MODES = [
  { id: "fromMarkup", label: "Cost + markup → price" },
  { id: "fromPrices", label: "Cost + price → markup" },
];

export default function MarkupCalculator() {
  const [mode, setMode] = useState("fromMarkup");
  const [currency, setCurrency] = useState("NGN");
  const [cost, setCost] = useState("");
  const [markup, setMarkup] = useState("");
  const [selling, setSelling] = useState("");

  const costV = parseNumber(cost);
  const markupV = parseNumber(markup);
  const sellingV = parseNumber(selling);

  const result = useMemo(() => {
    if (mode === "fromMarkup") {
      if (costV === null || markupV === null || costV < 0 || markupV < -100) return null;
      const profit = (markupV / 100) * costV;
      const sellingPrice = costV + profit;
      return {
        sellingPrice,
        profit,
        marginPct: sellingPrice === 0 ? 0 : (profit / sellingPrice) * 100,
        markupPct: markupV,
      };
    }
    if (costV === null || sellingV === null || costV <= 0 || sellingV < 0) return null;
    const profit = sellingV - costV;
    return {
      sellingPrice: sellingV,
      profit,
      marginPct: sellingV === 0 ? 0 : (profit / sellingV) * 100,
      markupPct: (profit / costV) * 100,
    };
  }, [mode, costV, markupV, sellingV]);

  return (
    <div className="space-y-5">
      <Tabs tabs={MODES} active={mode} onChange={setMode} label="Markup calculation mode" />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Cost price" required hint="What the item costs you">
          <TextInput inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="3500" />
        </Field>
        {mode === "fromMarkup" ? (
          <Field label="Markup percentage" required hint="Profit as % of cost, e.g. 30">
            <TextInput inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} placeholder="30" />
          </Field>
        ) : (
          <Field label="Your selling price" required hint="What you currently charge">
            <TextInput inputMode="decimal" value={selling} onChange={(e) => setSelling(e.target.value)} placeholder="4500" />
          </Field>
        )}
        <Field label="Currency" hint="Naira is the default">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
      </div>

      {result ? (
        <div className="space-y-4">
          <BigResult
            label={mode === "fromMarkup" ? "Recommended selling price" : "Your current price"}
            value={formatMoney(result.sellingPrice, currency)}
            sub={`Profit per unit: ${formatMoney(result.profit, currency)} · Margin: ${formatNumber(result.marginPct, 1)}%`}
          />
          <ResultGrid>
            <ResultItem label="Cost price" value={formatMoney(costV ?? 0, currency)} />
            <ResultItem label="Profit per unit" value={formatMoney(result.profit, currency)} tone={result.profit >= 0 ? "positive" : "negative"} />
            <ResultItem label="Markup (on cost)" value={`${formatNumber(result.markupPct, 2)}%`} />
            <ResultItem label="Margin (on price)" value={`${formatNumber(result.marginPct, 2)}%`} />
          </ResultGrid>
          <Note tone="info">
            <strong>Remember:</strong> markup is measured on cost, margin on selling price — a {formatNumber(result.markupPct, 0)}% markup is a{" "}
            {formatNumber(result.marginPct, 1)}% margin. Margin is the number your accounts should track.
          </Note>
        </div>
      ) : (
        (costV !== null || markupV !== null || sellingV !== null) && (
          <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
            Enter valid numbers — cost price must be greater than zero.
          </p>
        )
      )}
    </div>
  );
}
