"use client";

import { useMemo, useState } from "react";
import { Field, TextInput, CurrencySelect, ResultGrid, ResultItem, BigResult, parseNumber } from "./ui";
import { formatMoney, formatNumber } from "@/lib/format";
import { profitCalculate } from "@/lib/calc";

export default function ProfitCalculator() {
  const [currency, setCurrency] = useState("NGN");
  const [revenue, setRevenue] = useState("");
  const [cogs, setCogs] = useState("");
  const [opex, setOpex] = useState("");
  const [taxRate, setTaxRate] = useState("0");

  const revenueV = parseNumber(revenue);
  const cogsV = parseNumber(cogs);
  const opexV = parseNumber(opex);
  const taxV = parseNumber(taxRate);

  const result = useMemo(() => {
    if (revenueV === null || cogsV === null || opexV === null || taxV === null) return null;
    if (revenueV < 0 || cogsV < 0 || opexV < 0 || taxV < 0) return null;
    return profitCalculate(revenueV, cogsV, opexV, taxV);
  }, [revenueV, cogsV, opexV, taxV]);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Total revenue" required hint="Everything you sold in the period">
          <TextInput inputMode="decimal" value={revenue} onChange={(e) => setRevenue(e.target.value)} placeholder="850000" />
        </Field>
        <Field label="Cost of goods sold" required hint="What the goods you sold cost you">
          <TextInput inputMode="decimal" value={cogs} onChange={(e) => setCogs(e.target.value)} placeholder="510000" />
        </Field>
        <Field label="Operating expenses" hint="Rent, salaries, power, transport, data…">
          <TextInput inputMode="decimal" value={opex} onChange={(e) => setOpex(e.target.value)} placeholder="180000" />
        </Field>
        <Field label="Tax rate (%)" hint="Company tax or your applicable rate — 0 to skip">
          <TextInput inputMode="decimal" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
      </div>

      {result ? (
        <div className="space-y-4">
          <BigResult
            label="Net profit"
            value={formatMoney(result.netProfit, currency)}
            sub={`Net margin: ${formatNumber(result.netMarginPct, 1)}% of revenue`}
          />
          <ResultGrid>
            <ResultItem label="Gross profit" value={formatMoney(result.grossProfit, currency)} />
            <ResultItem label="Gross margin" value={`${formatNumber(result.grossMarginPct, 1)}%`} />
            <ResultItem label="Operating profit" value={formatMoney(result.operatingProfit, currency)} />
            <ResultItem label="Profit before tax" value={formatMoney(result.profitBeforeTax, currency)} />
            <ResultItem label={`Tax (${formatNumber(taxV ?? 0, 1)}%)`} value={formatMoney(result.tax, currency)} tone="negative" />
            <ResultItem label="Net margin" value={`${formatNumber(result.netMarginPct, 1)}%`} />
          </ResultGrid>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-600">
            <p className="font-semibold text-navy-950">How this is calculated</p>
            <p className="mt-1.5">
              Gross profit = revenue − cost of goods · Operating profit = gross profit − operating expenses ·
              Net profit = operating profit − tax. Run this monthly: a rising margin means pricing and costs are moving
              in the right direction.
            </p>
          </div>
        </div>
      ) : (
        (revenueV !== null || cogsV !== null || opexV !== null) && (
          <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
            Enter valid, non-negative numbers in every field.
          </p>
        )
      )}
    </div>
  );
}
