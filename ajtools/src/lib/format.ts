export interface CurrencyOption {
  code: string;
  name: string;
}

/** Currencies offered in calculators. Nigerian Naira is the default. */
export const CURRENCIES: CurrencyOption[] = [
  { code: "NGN", name: "Nigerian Naira (₦)" },
  { code: "USD", name: "US Dollar ($)" },
  { code: "GBP", name: "British Pound (£)" },
  { code: "EUR", name: "Euro (€)" },
  { code: "GHS", name: "Ghanaian Cedi" },
  { code: "ZAR", name: "South African Rand" },
];

const CURRENCY_WORDS: Record<string, { single: string; plural: string; minor: string; minorPlural: string }> = {
  NGN: { single: "Naira", plural: "Naira", minor: "Kobo", minorPlural: "Kobo" },
  USD: { single: "Dollar", plural: "Dollars", minor: "Cent", minorPlural: "Cents" },
  GBP: { single: "Pound", plural: "Pounds", minor: "Pence", minorPlural: "Pence" },
  EUR: { single: "Euro", plural: "Euros", minor: "Cent", minorPlural: "Cents" },
  GHS: { single: "Cedi", plural: "Cedis", minor: "Pesewa", minorPlural: "Pesewas" },
  ZAR: { single: "Rand", plural: "Rands", minor: "Cent", minorPlural: "Cents" },
};

/** Format a money amount, e.g. NGN 12500.5 -> "₦12,500.50". */
export function formatMoney(value: number, currency = "NGN", opts?: { decimals?: number }): string {
  if (!Number.isFinite(value)) return "—";
  const decimals = opts?.decimals ?? 2;
  try {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString("en-NG", { maximumFractionDigits: decimals })}`;
  }
}

/** Format a plain number with Nigerian/English grouping. */
export function formatNumber(value: number, maxDigits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-NG", { maximumFractionDigits: maxDigits }).format(value);
}

/** Compact form for counters, e.g. 12854 -> "12.9K". */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

const ONES = [
  "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const SCALES = ["", "Thousand", "Million", "Billion", "Trillion"];

function threeToWords(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds > 0) parts.push(ONES[hundreds], "Hundred");
  if (rest > 0) {
    if (hundreds > 0) parts.push("and");
    if (rest < 20) parts.push(ONES[rest]);
    else {
      const tens = Math.floor(rest / 10);
      const ones = rest % 10;
      parts.push(TENS[tens] + (ones > 0 ? `-${ONES[ones]}` : ""));
    }
  }
  return parts.join(" ");
}

export function integerToWords(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "Zero";
  if (n >= 1e15) return `${n.toLocaleString("en-NG")}`;
  const chunks: number[] = [];
  while (n > 0) {
    chunks.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const words: string[] = [];
  for (let i = chunks.length - 1; i >= 0; i--) {
    if (chunks[i] === 0) continue;
    const scale = SCALES[i] ? ` ${SCALES[i]}` : "";
    // British convention: "Twenty-Nine Thousand and Twenty-Five"
    const needsAnd = words.length > 0 && chunks[i] < 100;
    words.push(`${needsAnd ? "and " : ""}${threeToWords(chunks[i])}${scale}`);
  }
  return words.join(" ");
}

/**
 * "Amount in words" for receipts/invoices:
 * numberToWords(250000.5, "NGN") -> "Two Hundred and Fifty Thousand Naira and Fifty Kobo Only"
 */
export function numberToWords(amount: number, currency = "NGN"): string {
  if (!Number.isFinite(amount)) return "";
  const words = CURRENCY_WORDS[currency] ?? { single: currency, plural: currency, minor: "", minorPlural: "" };
  const sign = amount < 0 ? "Minus " : "";
  const abs = Math.abs(amount);
  const whole = Math.floor(abs);
  const minor = Math.round((abs - whole) * 100);
  let text: string;
  if (minor > 0 && words.minor) {
    const minorWord = minor === 1 ? words.minor : words.minorPlural;
    text = `${integerToWords(whole)} ${whole === 1 ? words.single : words.plural} and ${integerToWords(minor)} ${minorWord}`;
  } else {
    text = `${integerToWords(whole)} ${whole === 1 ? words.single : words.plural}`;
  }
  return `${sign}${text} Only`;
}
