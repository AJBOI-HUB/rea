"use client";

import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Field, TextInput, TextArea, Button, CopyButton, Note } from "./ui";
import { buildWhatsAppLink, buildWhatsAppShareLink, toInternationalDigits } from "@/lib/phone";

export default function WhatsAppMessageLink() {
  const [message, setMessage] = useState("");
  const [phone, setPhone] = useState("");
  const [targeted, setTargeted] = useState(false);

  const link = useMemo(() => {
    const text = message.trim();
    if (!text) return null;
    if (targeted) {
      const raw = phone.trim();
      if (!raw) return null;
      const digits = toInternationalDigits(raw, "234");
      if (!/^\d{10,13}$/.test(digits)) return null;
      return buildWhatsAppLink(digits, text);
    }
    return buildWhatsAppShareLink(text);
  }, [message, phone, targeted]);

  const maxLength = 900;

  return (
    <div className="space-y-5">
      <Field
        label={`Your message (max ${maxLength} characters)`}
        required
        hint="Line breaks, emojis and links are preserved exactly."
      >
        <TextArea
          value={message}
          onChange={(e) => setMessage(e.target.value.slice(0, maxLength))}
          rows={7}
          placeholder={"BIG FRIDAY SALE! 🔥\n\nAll ankara fabrics 30% off this weekend only.\n\nShop now: https://yourshop.com\n\nForward to your groups!"}
        />
      </Field>
      <p className="text-xs text-slate-400" aria-live="polite">
        {message.length}/{maxLength} characters
      </p>

      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold text-navy-950">Where should the link open?</legend>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTargeted(false)}
            aria-pressed={!targeted}
            className={`rounded-full px-3.5 py-2 text-[13px] font-semibold transition ${
              !targeted ? "bg-blue-600 text-white" : "border border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-700"
            }`}
          >
            Let each person choose the chat
          </button>
          <button
            type="button"
            onClick={() => setTargeted(true)}
            aria-pressed={targeted}
            className={`rounded-full px-3.5 py-2 text-[13px] font-semibold transition ${
              targeted ? "bg-blue-600 text-white" : "border border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-700"
            }`}
          >
            Open one specific chat
          </button>
        </div>
        {targeted && (
          <div className="mt-3">
            <Field label="Your WhatsApp number" required hint="Nigerian local format works — 0803… or +234…">
              <TextInput inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0803 123 4567" />
            </Field>
          </div>
        )}
      </fieldset>

      {link ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            {targeted ? "Your direct chat link with the message pre-filled" : "Your share-to-WhatsApp link"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-3 py-2.5 text-sm text-navy-950 ring-1 ring-slate-200" dir="ltr">
              {link}
            </code>
            <div className="flex gap-2">
              <CopyButton text={link} label="Copy link" />
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1FB855]"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" /> Test it
              </a>
            </div>
          </div>
        </div>
      ) : (
        (message.trim() !== "" || (targeted && phone.trim() !== "")) && (
          <Note tone="warn">
            {targeted && message.trim() && !phone.trim()
              ? "Enter your WhatsApp number, or switch back to 'let each person choose the chat'."
              : targeted && phone.trim() && !message.trim()
                ? "Type the message you want the link to carry."
                : "Enter a valid phone number and a message to generate the link."}
          </Note>
        )
      )}

      <Note tone="info">
        <strong>Tip:</strong> use the &ldquo;choose the chat&rdquo; mode for &ldquo;forward to your groups&rdquo;
        campaigns, and the specific-chat mode for customer service links in your bio or adverts.
      </Note>
    </div>
  );
}
