import { describe, it, expect } from "vitest";
import {
  loanAmortized,
  loanFlat,
  savingsFutureValue,
  percentOf,
  whatPercentOf,
  percentageChange,
  addPercent,
  subtractPercent,
  discountFromRate,
  discountFromPrices,
  markupFromCost,
  markupFromPrices,
  vatAdded,
  vatRemoved,
  profitCalculate,
} from "@/lib/calc";

const near = (a: number, b: number, eps = 0.01) => Math.abs(a - b) < eps;

describe("percentage helpers", () => {
  it("computes X% of Y", () => {
    expect(percentOf(7.5, 20000)).toBe(1500);
    expect(percentOf(50, 80)).toBe(40);
  });

  it("computes X is what % of Y", () => {
    expect(whatPercentOf(1500, 20000)).toBe(7.5);
    expect(whatPercentOf(25, 50)).toBe(50);
    expect(whatPercentOf(10, 0)).toBeNull();
  });

  it("computes percentage change", () => {
    expect(near(percentageChange(200, 250) ?? NaN, 25)).toBe(true);
    expect(near(percentageChange(250, 200) ?? NaN, -20)).toBe(true);
    expect(percentageChange(0, 10)).toBeNull();
  });

  it("adds and removes a percentage", () => {
    expect(addPercent(100, 7.5)).toBe(107.5);
    expect(subtractPercent(100, 30)).toBe(70);
  });
});

describe("discount calculator", () => {
  it("applies a rate", () => {
    const r = discountFromRate(15000, 30);
    expect(r.savings).toBe(4500);
    expect(r.finalPrice).toBe(10500);
    expect(r.discountPct).toBe(30);
  });

  it("finds the rate from prices", () => {
    const r = discountFromPrices(12000, 9000);
    expect(r).not.toBeNull();
    expect(r!.discountPct).toBe(25);
    expect(r!.savings).toBe(3000);
  });

  it("rejects zero original price", () => {
    expect(discountFromPrices(0, 500)).toBeNull();
  });
});

describe("loan calculators", () => {
  it("amortises a reducing-balance loan correctly", () => {
    // ₦2,000,000 at 18% p.a. for 24 months, reducing balance
    const r = loanAmortized(2000000, 18, 24);
    const rMonthly = 18 / 100 / 12;
    const expectedMonthly = (2000000 * rMonthly * Math.pow(1 + rMonthly, 24)) / (Math.pow(1 + rMonthly, 24) - 1);
    expect(near(r.monthlyPayment, expectedMonthly, 0.01)).toBe(true);
    expect(r.schedule).toHaveLength(24);
    // final balance must be zero
    expect(r.schedule[r.schedule.length - 1].balance).toBe(0);
    // total = principal + interest
    expect(near(r.totalPayment, r.schedule.reduce((s, row) => s + row.payment, 0), 0.02)).toBe(true);
    expect(near(r.totalInterest, r.totalPayment - 2000000, 0.02)).toBe(true);
    // interest decreases over time for reducing balance
    expect(r.schedule[1].interest).toBeLessThan(r.schedule[0].interest);
  });

  it("handles zero interest", () => {
    const r = loanAmortized(120000, 0, 12);
    expect(near(r.monthlyPayment, 10000)).toBe(true);
    expect(r.totalInterest).toBe(0);
  });

  it("computes flat-rate loans", () => {
    // ₦500,000 at 20% p.a. flat for 12 months
    const r = loanFlat(500000, 20, 12);
    expect(r.totalInterest).toBe(100000); // P * rate * years
    expect(r.totalPayment).toBe(600000);
    expect(near(r.monthlyPayment, 50000, 0.01)).toBe(true);
    expect(r.schedule).toHaveLength(12);
    expect(r.schedule[11].balance).toBe(0);
  });
});

describe("savings calculator", () => {
  it("projects compound growth", () => {
    // ₦100,000 initial, 10% p.a., monthly compounding, 1 year, no deposits
    const r = savingsFutureValue(100000, 0, 10, 1, 12);
    const expected = 100000 * Math.pow(1 + 10 / 100 / 12, 12);
    expect(near(r.futureValue, expected, 1)).toBe(true);
    expect(r.totalDeposits).toBe(100000);
    expect(near(r.interestEarned, expected - 100000, 1)).toBe(true);
    expect(r.yearly).toHaveLength(1);
  });

  it("adds monthly deposits at end of period", () => {
    // 0 initial, 1000/month, 0% interest, 2 years monthly compounding
    const r = savingsFutureValue(0, 1000, 0, 2, 12);
    expect(r.futureValue).toBe(24000);
    expect(r.totalDeposits).toBe(24000);
    expect(r.interestEarned).toBe(0);
  });

  it("produces a yearly table", () => {
    const r = savingsFutureValue(0, 12000, 12, 3, 12);
    expect(r.yearly).toHaveLength(3);
    expect(r.yearly[2].year).toBe(3);
    expect(r.yearly[2].balance).toBeCloseTo(r.futureValue, 0);
  });
});

describe("markup calculator", () => {
  it("converts cost + markup to price", () => {
    const r = markupFromCost(1000, 30);
    expect(r.sellingPrice).toBe(1300);
    expect(r.profit).toBe(300);
    expect(near(r.marginPct, 300 / 1300 * 100, 0.001)).toBe(true);
  });

  it("reverse-calculates markup from prices", () => {
    const r = markupFromPrices(1000, 1300);
    expect(r).not.toBeNull();
    expect(r!.profit).toBe(300);
    expect(near(r!.marginPct, 300 / 1300 * 100, 0.001)).toBe(true);
    expect(markupPctHelper(1000, 1300)).toBe(30);
  });

  it("rejects zero cost", () => {
    expect(markupFromPrices(0, 500)).toBeNull();
  });
});

function markupPctHelper(cost: number, selling: number): number {
  return ((selling - cost) / cost) * 100;
}

describe("VAT calculator", () => {
  it("adds VAT", () => {
    const r = vatAdded(100000, 7.5);
    expect(r.vat).toBe(7500);
    expect(r.gross).toBe(107500);
    expect(r.net).toBe(100000);
  });

  it("removes VAT", () => {
    const r = vatRemoved(107500, 7.5);
    expect(near(r.net, 100000, 0.01)).toBe(true);
    expect(near(r.vat, 7500, 0.01)).toBe(true);
    expect(r.gross).toBe(107500);
  });

  it("is self-consistent at any rate", () => {
    const added = vatAdded(4321.5, 20);
    const removed = vatRemoved(added.gross, 20);
    expect(near(removed.net, 4321.5, 0.0001)).toBe(true);
  });
});

describe("profit calculator", () => {
  it("walks the profit ladder", () => {
    const r = profitCalculate(1000000, 600000, 200000, 10);
    expect(r.grossProfit).toBe(400000);
    expect(near(r.grossMarginPct, 40, 0.001)).toBe(true);
    expect(r.operatingProfit).toBe(200000);
    expect(r.profitBeforeTax).toBe(200000);
    expect(r.tax).toBe(20000);
    expect(r.netProfit).toBe(180000);
    expect(near(r.netMarginPct, 18, 0.001)).toBe(true);
  });

  it("handles zero revenue without division errors", () => {
    const r = profitCalculate(0, 0, 0, 0);
    expect(r.grossMarginPct).toBe(0);
    expect(r.netMarginPct).toBe(0);
  });
});
