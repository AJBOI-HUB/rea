import { describe, it, expect } from "vitest";
import { numberToWords, integerToWords, formatMoney, formatCompact } from "@/lib/format";

describe("integer to words", () => {
  it("handles basics", () => {
    expect(integerToWords(0)).toBe("Zero");
    expect(integerToWords(7)).toBe("Seven");
    expect(integerToWords(15)).toBe("Fifteen");
    expect(integerToWords(21)).toBe("Twenty-One");
    expect(integerToWords(100)).toBe("One Hundred");
    expect(integerToWords(305)).toBe("Three Hundred and Five");
    expect(integerToWords(1000)).toBe("One Thousand");
    expect(integerToWords(29025)).toBe("Twenty-Nine Thousand and Twenty-Five");
    expect(integerToWords(250000)).toBe("Two Hundred and Fifty Thousand");
  });

  it("handles millions and billions", () => {
    expect(integerToWords(1_000_000)).toBe("One Million");
    expect(integerToWords(2_500_000)).toBe("Two Million Five Hundred Thousand");
    expect(integerToWords(1_000_000_000)).toBe("One Billion");
  });
});

describe("numberToWords (amount in words)", () => {
  it("writes Naira amounts", () => {
    expect(numberToWords(250000, "NGN")).toBe("Two Hundred and Fifty Thousand Naira Only");
    expect(numberToWords(1000.5, "NGN")).toBe("One Thousand Naira and Fifty Kobo Only");
    expect(numberToWords(0, "NGN")).toBe("Zero Naira Only");
  });

  it("writes other currencies", () => {
    expect(numberToWords(1200, "USD")).toBe("One Thousand Two Hundred Dollars Only");
    expect(numberToWords(1200.99, "USD")).toBe("One Thousand Two Hundred Dollars and Ninety-Nine Cents Only");
  });

  it("handles negative amounts", () => {
    expect(numberToWords(-500, "NGN")).toBe("Minus Five Hundred Naira Only");
  });
});

describe("money formatting", () => {
  it("formats Naira with the ₦ symbol", () => {
    expect(formatMoney(12500.5, "NGN")).toBe("₦12,500.50");
  });

  it("formats other currencies", () => {
    expect(formatMoney(999, "USD")).toContain("999.00");
  });

  it("handles non-finite input", () => {
    expect(formatMoney(NaN, "NGN")).toBe("—");
    expect(formatMoney(Infinity, "NGN")).toBe("—");
  });
});

describe("compact formatting", () => {
  it("compacts big numbers", () => {
    expect(formatCompact(12854)).toMatch(/12\.9K/);
    expect(formatCompact(0)).toBe("0");
  });
});
