"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Field, TextInput, TextArea, Select, Button, CopyButton, Note, parseNumber } from "./ui";
import { buildWhatsAppLink, toInternationalDigits, WHATSAPP_COUNTRIES } from "@/lib/phone";

export default function WhatsAppChatLink() {
  const [country, setCountry] = useState("234");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [qr, setQr] = useState<string | null>(null);

  const link = useMemo(() => {
    const raw = phone.trim();
    if (!raw) return null;
    const digits = toInternationalDigits(raw, country);
    if (country === "234" && !/^\d{10,13}$/.test(digits)) return null;
    if (digits.length < 8 || digits.length > 15) return null;
    return buildWhatsAppLink(digits, message);
  }, [phone, country, message]);

  useEffect(() => {
    let active = true;
    if (!link) {
      setQr(null);
      return;
    }
    import("qrcode")
      .then((mod) => mod.default.toDataURL(link, { width: 240, margin: 1 }))
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {
        if (active) setQr(null);
      });
    return () => {
      active = false;
    };
  }, [link]);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <Field label="Country" hint="Calling code">
          <Select
            value={country}
            onChange={setCountry}
            aria-label="Country calling code"
            options={WHATSAPP_COUNTRIES.map((c) => ({ value: c.dial, label: `+${c.dial} — ${c.name}` }))}
          />
        </Field>
        <Field label="WhatsApp number" required hint="Local format (0803…) is converted automatically for Nigeria">
          <TextInput inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0803 123 4567" />
        </Field>
      </div>

      <Field label="Pre-filled first message (optional)" hint="The customer can edit it before sending">
        <TextArea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Hello! I saw your contact and I would like to make an enquiry." />
      </Field>

      {link ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Your click-to-chat link</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-3 py-2.5 text-sm text-navy-950 ring-1 ring-slate-200" dir="ltr">
                {link}
              </code>
              <div className="flex gap-2">
                <CopyButton text={link} label="Copy link" />
                <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1FB855]">
                  <ExternalLink className="h-4 w-4" aria-hidden="true" /> Test it
                </a>
              </div>
            </div>
          </div>

          {qr && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 p-5 sm:flex-row sm:items-center sm:gap-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="QR code linking to your WhatsApp chat" width={120} height={120} className="rounded-lg border border-slate-100" />
              <div className="text-center sm:text-left">
                <p className="font-semibold text-navy-950">QR code for print</p>
                <p className="mt-1 text-sm text-slate-500">
                  Add this to flyers, receipts, table tents or shop signage — one scan opens the chat.
                </p>
                <div className="mt-3 flex justify-center gap-2 sm:justify-start">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = qr;
                      a.download = "whatsapp-qr.png";
                      a.click();
                    }}
                  >
                    Download QR (PNG)
                  </Button>
                </div>
              </div>
            </div>
          )}

          <Note tone="success">
            Paste this link in your Instagram bio, WhatsApp status, website, email signature or SMS campaigns. It works
            on phones and desktops, with or without WhatsApp Business.
          </Note>
        </div>
      ) : (
        (phone.trim() !== "" || message.trim() !== "") && (
          <Note tone="warn">Enter a valid phone number for the selected country to generate your link.</Note>
        )
      )}
    </div>
  );
}
