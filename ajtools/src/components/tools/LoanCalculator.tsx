"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Tabs, Field, TextInput, CurrencySelect, ResultGrid, ResultItem, BigResult, parseNumber, Note } from "./ui";
import { formatMoney, formatNumber } from "@/lib/format";
import { loanAmortized, loanFlat } from "@/lib/calc";

const METHODS = [
  { id: "reducing", label: "Reducing balance" },
  { id: "flat", label: "Flat rate" },
];

export default function LoanCalculator() {
  const [method, setMethod] = useState("reducing");
  const [currency, setCurrency] = useState("NGN");
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState("");
  const [term, setTerm] = useState("");
  const [unit, setUnit] = useState("months");
  const [showAll, setShowAll] = useState(false);

  const amountV = parseNumber(amount);
  const rateV = parseNumber(rate);
  const termV = parseNumber(term);

  const result = useMemo(() => {
    if (amountV === null || rateV === null || termV === null) return null;
    if (amountV <= 0 || rateV < 0 || termV <= 0) return null;
    const months = Math.round(unit === "years" ? termV * 12 : termV);
    if (months < 1 || months > 1200) return null;
    return method === "reducing" ? loanAmortized(amountV, rateV, months) : loanFlat(amountV, rateV, months);
  }, [method, amountV, rateV, termV, unit]);

  const schedule = result?.schedule ?? [];
  const visible = showAll ? schedule : schedule.slice(0, 12);

  return (
    <div className="space-y-5">
      <Tabs tabs={METHODS} active={method} onChange={setMethod} label="Interest calculation method" />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Loan amount" required>
          <TextInput inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="2000000" />
        </Field>
        <Field label="Annual interest rate (%)" required hint="The rate your lender quoted">
          <TextInput inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="18" />
        </Field>
        <Field label="Term" required>
          <div className="flex gap-2">
            <TextInput inputMode="decimal" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="24" />
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              aria-label="Term unit"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 focus:border-blue-500 focus:outline-none"
            >
              <option value="months">months</option>
              <option value="years">years</option>
            </select>
          </div>
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
      </div>

      {method === "flat" && (
        <Note tone="info">
          <strong>Flat rate</strong> charges interest on the full principal for the whole term — common with quick
          loans. It costs more than the same rate on a reducing balance.
        </Note>
      )}

      {result ? (
        <div className="space-y-4">
          <BigResult
            label="Estimated monthly repayment"
            value={formatMoney(result.monthlyPayment, currency)}
            sub={`Over ${schedule.length} month${schedule.length === 1 ? "" : "s"} at ${formatNumber(rateV ?? 0, 2)}% per year (${method})`}
          />
          <ResultGrid>
            <ResultItem label="Total interest" value={formatMoney(result.totalInterest, currency)} tone="negative" />
            <ResultItem label="Total repayment" value={formatMoney(result.totalPayment, currency)} />
            <ResultItem label="Principal borrowed" value={formatMoney(amountV ?? 0, currency)} />
            <ResultItem label="Interest as % of principal" value={`${formatNumber((result.totalInterest / (amountV ?? 1)) * 100, 1)}%`} />
          </ResultGrid>

          <div>
            <button
              type="button"
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-navy-950"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
            >
              Repayment schedule ({schedule.length} months — {showAll ? "collapse" : "first 12 shown"})
              {showAll ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
            </button>
            <div className="mt-2 max-h-96 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-100 text-left text-xs tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Month</th>
                    <th className="px-3 py-2.5">Payment</th>
                    <th className="px-3 py-2.5">Interest</th>
                    <th className="px-3 py-2.5">Principal</th>
                    <th className="px-3 py-2.5">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {visible.map((row) => (
                    <tr key={row.month} className="odd:bg-white even:bg-slate-50/50">
                      <td className="px-3 py-2 font-medium text-slate-500">{row.month}</td>
                      <td className="px-3 py-2 text-navy-950">{formatMoney(row.payment, currency)}</td>
                      <td className="px-3 py-2 text-red-700">{formatMoney(row.interest, currency)}</td>
                      <td className="px-3 py-2 text-emerald-700">{formatMoney(row.principal, currency)}</td>
                      <td className="px-3 py-2 text-slate-600">{formatMoney(row.balance, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Note tone="warn">
            This is an estimate for comparing offers. Lenders may add fees, insurance or different conventions — confirm
            final figures with your lender before signing.
          </Note>
        </div>
      ) : (
        (amountV !== null || rateV !== null || termV !== null) && (
          <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
            Enter a positive loan amount, a valid rate and a term between 1 and 1200 months.
          </p>
        )
      )}
    </div>
  );
}
