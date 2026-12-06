"use client";

import { useMemo, useState } from "react";
import { Field, TextInput, CurrencySelect, Select, ResultGrid, ResultItem, BigResult, parseNumber } from "./ui";
import { formatMoney, formatNumber } from "@/lib/format";
import { savingsFutureValue } from "@/lib/calc";

const COMPOUND_OPTIONS = [
  { value: "12", label: "Monthly" },
  { value: "4", label: "Quarterly" },
  { value: "2", label: "Half-yearly" },
  { value: "1", label: "Annually" },
];

export default function SavingsCalculator() {
  const [currency, setCurrency] = useState("NGN");
  const [initial, setInitial] = useState("");
  const [monthly, setMonthly] = useState("");
  const [rate, setRate] = useState("");
  const [years, setYears] = useState("");
  const [compounding, setCompounding] = useState("12");

  const initialV = parseNumber(initial);
  const monthlyV = parseNumber(monthly);
  const rateV = parseNumber(rate);
  const yearsV = parseNumber(years);

  const result = useMemo(() => {
    if (initialV === null || monthlyV === null || rateV === null || yearsV === null) return null;
    if (initialV < 0 || monthlyV < 0 || rateV < 0 || yearsV <= 0 || yearsV > 80) return null;
    const k = Number(compounding) as 1 | 2 | 4 | 12;
    return savingsFutureValue(initialV, monthlyV, rateV, yearsV, k);
  }, [initialV, monthlyV, rateV, yearsV, compounding]);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starting balance" hint="Enter 0 if starting fresh">
          <TextInput inputMode="decimal" value={initial} onChange={(e) => setInitial(e.target.value)} placeholder="50000" />
        </Field>
        <Field label="Monthly deposit">
          <TextInput inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="25000" />
        </Field>
        <Field label="Annual interest rate (%)" hint="Gross rate before tax — 0 if none">
          <TextInput inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="10" />
        </Field>
        <Field label="Number of years" required>
          <TextInput inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} placeholder="5" />
        </Field>
        <Field label="Interest compounded">
          <Select value={compounding} onChange={setCompounding} options={COMPOUND_OPTIONS} aria-label="Compounding frequency" />
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
      </div>

      {result ? (
        <div className="space-y-4">
          <BigResult
            label={`Projected balance after ${formatNumber(yearsV ?? 0, 1)} years`}
            value={formatMoney(result.futureValue, currency)}
            sub={`Total deposits: ${formatMoney(result.totalDeposits, currency)} · Interest earned: ${formatMoney(result.interestEarned, currency)}`}
          />
          <ResultGrid>
            <ResultItem label="Future value" value={formatMoney(result.futureValue, currency)} />
            <ResultItem label="Your total deposits" value={formatMoney(result.totalDeposits, currency)} />
            <ResultItem label="Interest earned" value={formatMoney(result.interestEarned, currency)} tone="positive" />
            <ResultItem
              label="Interest share of final balance"
              value={`${formatNumber(result.futureValue === 0 ? 0 : (result.interestEarned / result.futureValue) * 100, 1)}%`}
            />
          </ResultGrid>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Year</th>
                  <th className="px-3 py-2.5">Deposits so far</th>
                  <th className="px-3 py-2.5">Interest so far</th>
                  <th className="px-3 py-2.5">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {result.yearly.map((row) => (
                  <tr key={row.year} className="odd:bg-white even:bg-slate-50/50">
                    <td className="px-3 py-2 font-medium text-slate-500">{row.year}</td>
                    <td className="px-3 py-2 text-navy-950">{formatMoney(row.deposits, currency)}</td>
                    <td className="px-3 py-2 text-emerald-700">{formatMoney(row.interest, currency)}</td>
                    <td className="px-3 py-2 font-semibold text-navy-950">{formatMoney(row.balance, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            Assumes deposits are credited at the end of each compounding period and the interest rate stays constant.
            Charges or withdrawal taxes are not modelled.
          </p>
        </div>
      ) : (
        (initialV !== null || monthlyV !== null || rateV !== null || yearsV !== null) && (
          <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
            Enter non-negative amounts and a horizon between 0 and 80 years.
          </p>
        )
      )}
    </div>
  );
}
