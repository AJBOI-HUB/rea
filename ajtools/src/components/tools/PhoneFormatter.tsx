"use client";

import { useMemo, useState } from "react";
import { CheckCheck, PhoneCall } from "lucide-react";
import { Field, TextArea, CopyButton, Note } from "./ui";
import { formatNigerianPhone } from "@/lib/phone";

const FORMAT_LABELS: { key: keyof ReturnType<typeof formatNigerianPhone>["formats"]; label: string; hint: string }[] = [
  { key: "local", label: "Local format", hint: "How Nigerians write it day-to-day" },
  { key: "international", label: "International", hint: "Readable international style" },
  { key: "e164", label: "E.164", hint: "Banks, APIs and payment gateways" },
  { key: "dashed", label: "Dashed", hint: "Forms and spreadsheets" },
  { key: "digits", label: "Digits only", hint: "International, no plus sign" },
];

export default function PhoneFormatter() {
  const [input, setInput] = useState("");

  const result = useMemo(() => (input.trim() ? formatNigerianPhone(input) : null), [input]);

  return (
    <div className="space-y-5">
      <Field
        label="Phone number (any format)"
        required
        hint="0803…, +234 803…, 00234 803…, with spaces, dashes or brackets — all accepted."
      >
        <TextArea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={2}
          placeholder="e.g. 0803-123-4567 or +2348031234567"
          className="text-base"
        />
      </Field>

      {result && (
        <>
          <Note tone={result.valid ? "success" : "error"}>
            {result.valid ? (
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <CheckCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" /> Valid Nigerian number
                </span>
                <span className="text-emerald-800">
                  {result.isMobile ? `Mobile line${result.carrier ? ` — ${result.carrier}` : ""}` : "Landline or non-mobile number"}
                </span>
              </span>
            ) : (
              result.error
            )}
          </Note>

          {result.valid && (
            <div className="grid gap-3 sm:grid-cols-2">
              {FORMAT_LABELS.map(({ key, label, hint }) => (
                <div key={key} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-navy-950">{label}</p>
                      <p className="text-xs text-slate-400">{hint}</p>
                    </div>
                    <CopyButton text={result.formats[key]} label="" className="shrink-0" />
                  </div>
                  <code className="mt-2.5 block truncate rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium text-navy-950 ring-1 ring-slate-100" dir="ltr">
                    {result.formats[key]}
                  </code>
                </div>
              ))}
            </div>
          )}

          {result.valid && result.isMobile && result.carrier && (
            <Note tone="info">
              <span className="inline-flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-blue-600" aria-hidden="true" />
                Prefix allocation suggests this is a <strong>{result.carrier}</strong> line. Numbers ported between
                networks will show the original allocation.
              </span>
            </Note>
          )}
        </>
      )}
    </div>
  );
}
