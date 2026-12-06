"use client";

import { useMemo, useState } from "react";
import { Tabs, Field, TextInput, CurrencySelect, ResultGrid, ResultItem, parseNumber, Note } from "./ui";
import { formatMoney, formatNumber } from "@/lib/format";
import { VAT_PRESETS, vatAdded, vatRemoved } from "@/lib/calc";

const MODES = [
  { id: "add", label: "Add VAT" },
  { id: "remove", label: "Remove VAT" },
];

export default function VatCalculator() {
  const [mode, setMode] = useState("add");
  const [currency, setCurrency] = useState("NGN");
  const [amount, setAmount] = useState("");
  const [customRate, setCustomRate] = useState("");
  const [presetIndex, setPresetIndex] = useState<number>(0);
  const [useCustom, setUseCustom] = useState(false);
  const [customNote, setCustomNote] = useState("");

  const amountV = parseNumber(amount);
  const customV = parseNumber(customRate);

  const rate = useCustom ? (customV ?? 0) : VAT_PRESETS[presetIndex].rate;
  const rateNote = useCustom
    ? customNote.trim() || "Custom rate — enter your own effective date information above if this calculation may be reused."
    : VAT_PRESETS[presetIndex].note;

  const result = useMemo(() => {
    if (amountV === null || amountV < 0 || rate < 0) return null;
    return mode === "add" ? vatAdded(amountV, rate) : vatRemoved(amountV, rate);
  }, [mode, amountV, rate]);

  return (
    <div className="space-y-5">
      <Tabs tabs={MODES} active={mode} onChange={setMode} label="VAT direction" />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={mode === "add" ? "Amount excluding VAT" : "Amount including VAT"} required>
          <TextInput inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="100000" />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold text-navy-950">VAT rate</legend>
        <div className="flex flex-wrap gap-2">
          {VAT_PRESETS.map((preset, index) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setPresetIndex(index);
                setUseCustom(false);
              }}
              aria-pressed={!useCustom && presetIndex === index}
              className={`rounded-full px-3.5 py-2 text-[13px] font-semibold transition ${
                !useCustom && presetIndex === index
                  ? "bg-blue-600 text-white"
                  : "border border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-700"
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setUseCustom(true)}
            aria-pressed={useCustom}
            className={`rounded-full px-3.5 py-2 text-[13px] font-semibold transition ${
              useCustom ? "bg-blue-600 text-white" : "border border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-700"
            }`}
          >
            Custom rate
          </button>
        </div>
        {useCustom ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Custom rate (%)">
              <TextInput inputMode="decimal" value={customRate} onChange={(e) => setCustomRate(e.target.value)} placeholder="e.g. 5" />
            </Field>
            <Field label="Effective-date note (optional)" hint="Shown with the result, e.g. 'Rate as at June 2024'">
              <TextInput value={customNote} onChange={(e) => setCustomNote(e.target.value)} placeholder="Rate effective from…" />
            </Field>
          </div>
        ) : (
          <Note tone="info">
            <strong>{VAT_PRESETS[presetIndex].label}</strong> — {VAT_PRESETS[presetIndex].note}
          </Note>
        )}
      </fieldset>

      {result ? (
        <div className="space-y-4">
          <ResultGrid>
            <ResultItem label="Net amount (VAT excluded)" value={formatMoney(result.net, currency)} />
            <ResultItem label={`VAT @ ${formatNumber(rate, 2)}%`} value={formatMoney(result.vat, currency)} />
            <ResultItem label="Gross amount (VAT included)" value={formatMoney(result.gross, currency)} />
            <ResultItem label="VAT share of gross" value={`${formatNumber(result.gross === 0 ? 0 : (result.vat / result.gross) * 100, 2)}%`} />
          </ResultGrid>
          <Note tone="info">{rateNote} Always confirm the applicable rate with FIRS (Nigeria) or your tax authority before filing.</Note>
        </div>
      ) : (
        (amountV !== null || (useCustom && customV !== null)) && (
          <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">Enter a valid, non-negative amount.</p>
        )
      )}
    </div>
  );
}
