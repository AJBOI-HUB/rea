"use client";

import { useMemo, useState } from "react";
import { Tabs, Field, TextInput, CurrencySelect, ResultGrid, ResultItem, BigResult, parseNumber, CopyButton } from "./ui";
import { formatMoney, formatNumber } from "@/lib/format";

const MODES = [
  { id: "byRate", label: "Price + discount %" },
  { id: "byPrice", label: "Find the discount %" },
];

export default function DiscountCalculator() {
  const [mode, setMode] = useState("byRate");
  const [currency, setCurrency] = useState("NGN");
  const [price, setPrice] = useState("");
  const [discount, setDiscount] = useState("");
  const [finalPrice, setFinalPrice] = useState("");

  const priceV = parseNumber(price);
  const discountV = parseNumber(discount);
  const finalV = parseNumber(finalPrice);

  const result = useMemo(() => {
    if (mode === "byRate") {
      if (priceV === null || discountV === null || priceV < 0 || discountV < 0) return null;
      const savings = (discountV / 100) * priceV;
      return { final: priceV - savings, savings, pct: discountV };
    }
    if (priceV === null || finalV === null || priceV <= 0 || finalV < 0) return null;
    const pct = ((priceV - finalV) / priceV) * 100;
    return { final: finalV, savings: priceV - finalV, pct };
  }, [mode, priceV, discountV, finalV]);

  return (
    <div className="space-y-5">
      <Tabs tabs={MODES} active={mode} onChange={setMode} label="Discount calculation mode" />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Original price" required>
          <TextInput inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="15000" />
        </Field>
        {mode === "byRate" ? (
          <Field label="Discount percentage" required hint="e.g. 30 for 30% off">
            <TextInput inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="30" />
          </Field>
        ) : (
          <Field label="Sale (final) price" required hint="What you actually pay">
            <TextInput inputMode="decimal" value={finalPrice} onChange={(e) => setFinalPrice(e.target.value)} placeholder="10500" />
          </Field>
        )}
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
      </div>

      {result ? (
        <div className="space-y-4">
          <BigResult
            label="Final price"
            value={formatMoney(result.final, currency)}
            sub={`You save ${formatMoney(result.savings, currency)} (${formatNumber(result.pct, 2)}% off)`}
          />
          <ResultGrid>
            <ResultItem label="Original price" value={formatMoney(priceV ?? 0, currency)} />
            <ResultItem label="You save" value={formatMoney(result.savings, currency)} tone="positive" />
            <ResultItem label="Discount" value={`${formatNumber(result.pct, 2)}%`} />
            <ResultItem label="You pay" value={formatMoney(result.final, currency)} />
          </ResultGrid>
          <CopyButton text={formatMoney(result.final, currency)} label="Copy final price" />
        </div>
      ) : (
        (priceV !== null || discountV !== null || finalV !== null) && (
          <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
            Enter valid, non-negative numbers — the original price must be greater than zero.
          </p>
        )
      )}
    </div>
  );
}
