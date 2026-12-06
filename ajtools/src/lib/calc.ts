/**
 * Pure calculation engine for AJTOOLS financial calculators.
 * All functions are deterministic and unit-tested in tests/calc.test.ts.
 * No Nigerian assumptions are hardcoded — currency is a presentation concern.
 */

export interface LoanScheduleRow {
  month: number;
  payment: number;
  interest: number;
  principal: number;
  balance: number;
}

export interface LoanResult {
  monthlyPayment: number;
  totalInterest: number;
  totalPayment: number;
  schedule: LoanScheduleRow[];
}

export function loanAmortized(principal: number, annualRatePct: number, months: number): LoanResult {
  const r = annualRatePct / 100 / 12;
  const growth = Math.pow(1 + r, months);
  const monthlyPayment = r === 0 ? principal / months : (principal * r * growth) / (growth - 1);
  const schedule: LoanScheduleRow[] = [];
  let balance = principal;
  for (let m = 1; m <= months; m++) {
    const interest = balance * r;
    let principalPart = monthlyPayment - interest;
    if (m === months) {
      principalPart = balance; // absorb rounding in the final month
    }
    balance = Math.max(0, balance - principalPart);
    schedule.push({
      month: m,
      payment: m === months ? principalPart + interest : monthlyPayment,
      interest,
      principal: principalPart,
      balance,
    });
  }
  const totalPayment = schedule.reduce((sum, row) => sum + row.payment, 0);
  return {
    monthlyPayment,
    totalInterest: totalPayment - principal,
    totalPayment,
    schedule,
  };
}

export function loanFlat(principal: number, annualRatePct: number, months: number): LoanResult {
  const totalInterest = principal * (annualRatePct / 100) * (months / 12);
  const totalPayment = principal + totalInterest;
  const monthlyPayment = totalPayment / months;
  const interestPerMonth = totalInterest / months;
  const schedule: LoanScheduleRow[] = [];
  let balance = principal;
  for (let m = 1; m <= months; m++) {
    const principalPart = m === months ? balance : principal / months;
    balance = Math.max(0, balance - principalPart);
    schedule.push({ month: m, payment: principalPart + interestPerMonth, interest: interestPerMonth, principal: principalPart, balance });
  }
  return { monthlyPayment, totalInterest, totalPayment, schedule };
}

export interface SavingsResult {
  futureValue: number;
  totalDeposits: number;
  interestEarned: number;
  yearly: { year: number; deposits: number; balance: number; interest: number }[];
}

export function savingsFutureValue(
  initial: number,
  monthlyDeposit: number,
  annualRatePct: number,
  years: number,
  compoundsPerYear: 1 | 2 | 4 | 12,
): SavingsResult {
  const periods = Math.round(years * compoundsPerYear);
  const periodRate = annualRatePct / 100 / compoundsPerYear;
  const depositPerPeriod = monthlyDeposit * (12 / compoundsPerYear);
  let balance = initial;
  let deposits = initial;
  const yearly: SavingsResult["yearly"] = [];
  for (let p = 1; p <= periods; p++) {
    balance = balance * (1 + periodRate) + depositPerPeriod;
    deposits += depositPerPeriod;
    if (p % compoundsPerYear === 0 || p === periods) {
      const year = Math.ceil(p / compoundsPerYear);
      yearly.push({ year, deposits, balance, interest: balance - deposits });
    }
  }
  const futureValue = balance;
  return { futureValue, totalDeposits: deposits, interestEarned: futureValue - deposits, yearly };
}

export function percentOf(x: number, y: number): number {
  return (x / 100) * y;
}

export function whatPercentOf(part: number, whole: number): number | null {
  if (whole === 0) return null;
  return (part / whole) * 100;
}

export function percentageChange(from: number, to: number): number | null {
  if (from === 0) return null;
  return ((to - from) / Math.abs(from)) * 100;
}

export function addPercent(value: number, pct: number): number {
  return value * (1 + pct / 100);
}

export function subtractPercent(value: number, pct: number): number {
  return value * (1 - pct / 100);
}

export interface DiscountResult {
  finalPrice: number;
  savings: number;
  discountPct: number;
}

export function discountFromRate(price: number, discountPct: number): DiscountResult {
  const savings = (discountPct / 100) * price;
  return { finalPrice: price - savings, savings, discountPct };
}

export function discountFromPrices(price: number, finalPrice: number): DiscountResult | null {
  if (price === 0) return null;
  const discountPct = ((price - finalPrice) / price) * 100;
  return { finalPrice, savings: price - finalPrice, discountPct };
}

export interface MarkupResult {
  sellingPrice: number;
  profit: number;
  marginPct: number;
}

export function markupFromCost(cost: number, markupPct: number): MarkupResult {
  const profit = (markupPct / 100) * cost;
  const sellingPrice = cost + profit;
  return { sellingPrice, profit, marginPct: sellingPrice === 0 ? 0 : (profit / sellingPrice) * 100 };
}

export function markupFromPrices(cost: number, sellingPrice: number): MarkupResult | null {
  if (cost === 0) return null;
  const profit = sellingPrice - cost;
  return {
    sellingPrice,
    profit,
    marginPct: sellingPrice === 0 ? 0 : (profit / sellingPrice) * 100,
  };
}

export function markupPctFromPrices(cost: number, sellingPrice: number): number | null {
  if (cost === 0) return null;
  return ((sellingPrice - cost) / cost) * 100;
}

export interface VatResult {
  net: number;
  vat: number;
  gross: number;
}

export function vatAdded(net: number, ratePct: number): VatResult {
  const vat = (ratePct / 100) * net;
  return { net, vat, gross: net + vat };
}

export function vatRemoved(gross: number, ratePct: number): VatResult {
  const net = gross / (1 + ratePct / 100);
  return { net, vat: gross - net, gross };
}

export interface ProfitResult {
  grossProfit: number;
  grossMarginPct: number;
  operatingProfit: number;
  profitBeforeTax: number;
  tax: number;
  netProfit: number;
  netMarginPct: number;
}

export function profitCalculate(
  revenue: number,
  cogs: number,
  operatingExpenses: number,
  taxRatePct: number,
): ProfitResult {
  const grossProfit = revenue - cogs;
  const operatingProfit = grossProfit - operatingExpenses;
  const profitBeforeTax = operatingProfit;
  const tax = (taxRatePct / 100) * profitBeforeTax;
  const netProfit = profitBeforeTax - tax;
  return {
    grossProfit,
    grossMarginPct: revenue === 0 ? 0 : (grossProfit / revenue) * 100,
    operatingProfit,
    profitBeforeTax,
    tax,
    netProfit,
    netMarginPct: revenue === 0 ? 0 : (netProfit / revenue) * 100,
  };
}

/** VAT presets with clear effective-date information. */
export interface VatPreset {
  label: string;
  rate: number;
  note: string;
}

export const VAT_PRESETS: VatPreset[] = [
  {
    label: "Nigeria — 7.5%",
    rate: 7.5,
    note: "Nigeria's current national VAT rate of 7.5% took effect on 1 February 2020 under the Finance Act 2019 and applies to taxable goods and services unless a specific exemption applies.",
  },
  {
    label: "Nigeria — 5% (historical)",
    rate: 5,
    note: "Nigeria's VAT rate was 5% until 31 January 2020. Use this rate only for transactions that occurred before the Finance Act 2019 change took effect on 1 February 2020.",
  },
  {
    label: "Ghana — 15%",
    rate: 15,
    note: "Ghana's standard VAT rate of 15% (including the COVID-19 Health Recovery Levy) has applied since 1 November 2023.",
  },
  {
    label: "United Kingdom — 20%",
    rate: 20,
    note: "The UK standard VAT rate of 20% has applied since 4 January 2011.",
  },
];
