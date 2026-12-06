/**
 * Nigerian phone number parsing/formatting + WhatsApp link helpers.
 * Mobile prefixes follow the current NCC allocations for the major networks.
 */

export interface PhoneFormats {
  local: string; // 0803 123 4567
  international: string; // +234 803 123 4567
  e164: string; // +2348031234567
  dashed: string; // +234-803-123-4567
  digits: string; // 2348031234567 (international, no plus)
}

export interface PhoneResult {
  valid: boolean;
  isMobile: boolean;
  error?: string;
  carrier?: string;
  formats: PhoneFormats;
}

const NETWORK_PREFIXES: Record<string, string[]> = {
  MTN: ["803", "806", "810", "813", "814", "816", "903", "906", "913", "916"],
  Glo: ["805", "807", "811", "815", "905", "915"],
  Airtel: ["802", "808", "812", "701", "708", "901", "902", "904", "907", "912"],
  "9mobile": ["809", "817", "818", "908", "909"],
};

/**
 * Accepts 0803..., 803..., +234803..., 00234803... and digits with spaces or
 * dashes. Returns the 10-digit national significant number (e.g. 8031234567)
 * or null when the input cannot be interpreted.
 */
export function toNigerianNsn(input: string): string | null {
  if (!input) return null;
  let cleaned = input.replace(/[\s()\-.]/g, "");
  let countryPrefix = "";
  if (cleaned.startsWith("+")) {
    countryPrefix = cleaned.slice(1, 4);
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith("00234")) {
    cleaned = cleaned.slice(2);
  }
  if (cleaned.startsWith("234")) {
    countryPrefix = "234";
    cleaned = cleaned.slice(3);
  }
  if (countryPrefix && countryPrefix !== "234") return null;
  if (cleaned.startsWith("0")) cleaned = cleaned.slice(1);
  if (!/^\d+$/.test(cleaned)) return null;
  if (cleaned.length === 11 && cleaned.startsWith("0")) cleaned = cleaned.slice(1);
  if (cleaned.length !== 10) return null;
  return cleaned;
}

export function detectCarrier(nsn: string): string | undefined {
  const prefix = nsn.slice(0, 3);
  for (const [carrier, prefixes] of Object.entries(NETWORK_PREFIXES)) {
    if (prefixes.includes(prefix)) return carrier;
  }
  return undefined;
}

export function isMobileNsn(nsn: string): boolean {
  const firstTwo = nsn.slice(0, 2);
  return ["70", "80", "81", "90", "91"].includes(firstTwo);
}

export function formatNigerianPhone(input: string): PhoneResult {
  const nsn = toNigerianNsn(input);
  if (!nsn) {
    return {
      valid: false,
      isMobile: false,
      error: "Enter a valid Nigerian number, e.g. 0803 123 4567 or +234 803 123 4567.",
      formats: { local: "—", international: "—", e164: "—", dashed: "—", digits: "—" },
    };
  }
  const local = `0${nsn.slice(0, 3)} ${nsn.slice(3, 6)} ${nsn.slice(6)}`;
  const international = `+234 ${nsn.slice(0, 3)} ${nsn.slice(3, 6)} ${nsn.slice(6)}`;
  return {
    valid: true,
    isMobile: isMobileNsn(nsn),
    carrier: detectCarrier(nsn),
    formats: {
      local,
      international,
      e164: `+234${nsn}`,
      dashed: `+234-${nsn.slice(0, 3)}-${nsn.slice(3, 6)}-${nsn.slice(6)}`,
      digits: `234${nsn}`,
    },
  };
}

export interface CountryOption {
  code: string;
  name: string;
  dial: string;
}

/** Common calling codes for the WhatsApp link generator (Nigeria first). */
export const WHATSAPP_COUNTRIES: CountryOption[] = [
  { code: "NG", name: "Nigeria", dial: "234" },
  { code: "GH", name: "Ghana", dial: "233" },
  { code: "KE", name: "Kenya", dial: "254" },
  { code: "ZA", name: "South Africa", dial: "27" },
  { code: "GB", name: "United Kingdom", dial: "44" },
  { code: "US", name: "United States", dial: "1" },
  { code: "CA", name: "Canada", dial: "1" },
  { code: "IN", name: "India", dial: "91" },
];

export function cleanDigits(input: string): string {
  return input.replace(/\D/g, "");
}

/**
 * Normalise a phone number typed with an optional trunk prefix (e.g. "0803…"
 * for Nigeria or "080…" for Ghana) into pure international digits.
 */
export function toInternationalDigits(phone: string, countryDial: string): string {
  let digits = cleanDigits(phone);
  if (countryDial === "234") {
    const nsn = toNigerianNsn(phone);
    if (nsn) return `234${nsn}`;
  }
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith(countryDial)) return digits;
  if (digits.startsWith("0")) digits = digits.slice(1);
  return `${countryDial}${digits}`;
}

export function buildWhatsAppLink(internationalDigits: string, message?: string): string {
  const base = `https://wa.me/${internationalDigits}`;
  const trimmed = message?.trim();
  return trimmed ? `${base}?text=${encodeURIComponent(trimmed)}` : base;
}

/** Link for sharing a message without a specific recipient. */
export function buildWhatsAppShareLink(message: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message.trim())}`;
}
