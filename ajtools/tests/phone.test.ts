import { describe, it, expect } from "vitest";
import {
  toNigerianNsn,
  formatNigerianPhone,
  buildWhatsAppLink,
  buildWhatsAppShareLink,
  toInternationalDigits,
  detectCarrier,
} from "@/lib/phone";

describe("Nigerian phone parsing", () => {
  it("parses all common formats to the same NSN", () => {
    for (const input of ["08031234567", "8031234567", "+2348031234567", "2348031234567", "002348031234567", "0803 123 4567", "+234 803-123-4567"]) {
      expect(toNigerianNsn(input)).toBe("8031234567");
    }
  });

  it("rejects invalid numbers", () => {
    expect(toNigerianNsn("")).toBeNull();
    expect(toNigerianNsn("12345")).toBeNull();
    expect(toNigerianNsn("abcdefghijk")).toBeNull();
    expect(toNigerianNsn("+447911123456")).toBeNull();
    expect(toNigerianNsn("0803123456")).toBeNull(); // 9 digits after trunk
  });

  it("formats into all standard styles", () => {
    const r = formatNigerianPhone("08031234567");
    expect(r.valid).toBe(true);
    expect(r.isMobile).toBe(true);
    expect(r.formats.local).toBe("0803 123 4567");
    expect(r.formats.international).toBe("+234 803 123 4567");
    expect(r.formats.e164).toBe("+2348031234567");
    expect(r.formats.dashed).toBe("+234-803-123-4567");
    expect(r.formats.digits).toBe("2348031234567");
  });

  it("returns an error result for garbage", () => {
    const r = formatNigerianPhone("hello");
    expect(r.valid).toBe(false);
    expect(r.error).toBeTruthy();
    expect(r.formats.e164).toBe("—");
  });

  it("detects carriers from NCC prefixes", () => {
    expect(detectCarrier("8031234567")).toBe("MTN");
    expect(detectCarrier("8051234567")).toBe("Glo");
    expect(detectCarrier("8021234567")).toBe("Airtel");
    expect(detectCarrier("8091234567")).toBe("9mobile");
    expect(detectCarrier("1234567890")).toBeUndefined();
  });
});

describe("international digit normalisation", () => {
  it("normalises Nigerian input", () => {
    expect(toInternationalDigits("08031234567", "234")).toBe("2348031234567");
    expect(toInternationalDigits("+2348031234567", "234")).toBe("2348031234567");
  });

  it("handles other country dial codes", () => {
    expect(toInternationalDigits("0770090000", "44")).toBe("44770090000");
    expect(toInternationalDigits("44770090000", "44")).toBe("44770090000");
  });
});

describe("WhatsApp link builders", () => {
  it("builds a plain wa.me link", () => {
    expect(buildWhatsAppLink("2348031234567")).toBe("https://wa.me/2348031234567");
  });

  it("URL-encodes the pre-filled message preserving line breaks", () => {
    const link = buildWhatsAppLink("2348031234567", "Hello\nSecond line");
    expect(link.startsWith("https://wa.me/2348031234567?text=")).toBe(true);
    const text = decodeURIComponent(link.split("?text=")[1]);
    expect(text).toBe("Hello\nSecond line");
  });

  it("ignores empty messages", () => {
    expect(buildWhatsAppLink("2348031234567", "   ")).toBe("https://wa.me/2348031234567");
  });

  it("builds share links without a recipient", () => {
    const link = buildWhatsAppShareLink("Big sale! 🔥");
    expect(link.startsWith("https://api.whatsapp.com/send?text=")).toBe(true);
    expect(decodeURIComponent(link.split("?text=")[1])).toBe("Big sale! 🔥");
  });
});
