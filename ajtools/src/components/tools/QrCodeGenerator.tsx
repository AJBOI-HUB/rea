"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileCode2 } from "lucide-react";
import { Field, TextInput, Select, Button, Note, Tabs } from "./ui";
import { downloadBlob } from "@/lib/client";

const PRESETS = [
  { id: "url", label: "URL" },
  { id: "text", label: "Text" },
  { id: "wifi", label: "Wi-Fi" },
  { id: "phone", label: "Phone" },
  { id: "sms", label: "SMS" },
  { id: "email", label: "Email" },
];

function buildContent(preset: string, v: WifiState & UrlState & PhoneState & SmsState & EmailState & TextState): string {
  switch (preset) {
    case "url":
      return v.url.trim();
    case "text":
      return v.text.trim();
    case "wifi": {
      const ssid = v.ssid.replace(/([\\;,:"])/g, "\\$1");
      const pass = v.password.replace(/([\\;,:"])/g, "\\$1");
      const type = v.encryption === "nopass" ? "nopass" : v.encryption;
      return `WIFI:T:${type};S:${ssid};${type === "nopass" ? "" : `P:${pass};`}${v.hidden ? "H:true;" : ""}`;
    }
    case "phone":
      return `tel:${v.phone.replace(/\s/g, "")}`;
    case "sms":
      return `SMSTO:${v.smsPhone.replace(/\s/g, "")}:${v.smsBody}`;
    case "email":
      return `mailto:${v.email}?subject=${encodeURIComponent(v.emailSubject)}&body=${encodeURIComponent(v.emailBody)}`;
    default:
      return "";
  }
}

interface UrlState { url: string }
interface TextState { text: string }
interface WifiState { ssid: string; password: string; encryption: string; hidden: boolean }
interface PhoneState { phone: string }
interface SmsState { smsPhone: string; smsBody: string }
interface EmailState { email: string; emailSubject: string; emailBody: string }

export default function QrCodeGenerator() {
  const [preset, setPreset] = useState("url");
  const [url, setUrl] = useState("https://");
  const [text, setText] = useState("");
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [encryption, setEncryption] = useState("WPA");
  const [hidden, setHidden] = useState(false);
  const [phone, setPhone] = useState("");
  const [smsPhone, setSmsPhone] = useState("");
  const [smsBody, setSmsBody] = useState("");
  const [email, setEmail] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [size, setSize] = useState("512");
  const [ecc, setEcc] = useState("M");

  const [pngDataUrl, setPngDataUrl] = useState<string | null>(null);
  const [svgString, setSvgString] = useState<string | null>(null);
  const [error, setError] = useState("");

  const content = useMemo(
    () => buildContent(preset, { url, text, ssid, password, encryption, hidden, phone, smsPhone, smsBody, email, emailSubject, emailBody }),
    [preset, url, text, ssid, password, encryption, hidden, phone, smsPhone, smsBody, email, emailSubject, emailBody],
  );

  useEffect(() => {
    let active = true;
    setError("");
    setPngDataUrl(null);
    setSvgString(null);
    if (!content.trim()) return;
    Promise.all([
      import("qrcode").then((mod) => mod.default.toDataURL(content, { width: Number(size), margin: 2, errorCorrectionLevel: ecc as "L" | "M" | "Q" | "H" })),
      import("qrcode").then((mod) => mod.default.toString(content, { type: "svg", width: Number(size), margin: 2, errorCorrectionLevel: ecc as "L" | "M" | "Q" | "H" })),
    ])
      .then(([png, svg]) => {
        if (!active) return;
        setPngDataUrl(png);
        setSvgString(svg);
      })
      .catch(() => {
        if (active) setError("Could not generate the QR code — check your input.");
      });
    return () => {
      active = false;
    };
  }, [content, size, ecc]);

  return (
    <div className="space-y-5">
      <Tabs tabs={PRESETS} active={preset} onChange={setPreset} label="QR code content type" />

      {preset === "url" && (
        <Field label="Website / link" required hint="Include https:// — e.g. your shop, menu, portfolio or payment page">
          <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourshop.com" />
        </Field>
      )}
      {preset === "text" && (
        <Field label="Text" required hint="Any text — a short message, account details, coordinates…">
          <TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder="Account: 0123456789, GTBank" />
        </Field>
      )}
      {preset === "wifi" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Network name (SSID)" required>
            <TextInput value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="MamaT-WiFi" />
          </Field>
          <Field label="Password" hint="Leave empty when encryption is 'None'">
            <TextInput value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </Field>
          <Field label="Security type">
            <Select
              value={encryption}
              onChange={setEncryption}
              aria-label="Wi-Fi security type"
              options={[
                { value: "WPA", label: "WPA / WPA2 / WPA3" },
                { value: "WEP", label: "WEP (legacy)" },
                { value: "nopass", label: "None (open network)" },
              ]}
            />
          </Field>
          <Field label="Hidden network?">
            <Select
              value={hidden ? "yes" : "no"}
              onChange={(v) => setHidden(v === "yes")}
              aria-label="Hidden network"
              options={[
                { value: "no", label: "No — visible network" },
                { value: "yes", label: "Yes — hidden SSID" },
              ]}
            />
          </Field>
        </div>
      )}
      {preset === "phone" && (
        <Field label="Phone number" required hint="Scanning dials this number">
          <TextInput inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+2348031234567" />
        </Field>
      )}
      {preset === "sms" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone number" required>
            <TextInput inputMode="tel" value={smsPhone} onChange={(e) => setSmsPhone(e.target.value)} placeholder="0803 123 4567" />
          </Field>
          <Field label="Pre-filled message">
            <TextInput value={smsBody} onChange={(e) => setSmsBody(e.target.value)} placeholder="JOIN to subscribe" />
          </Field>
        </div>
      )}
      {preset === "email" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email address" required>
            <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="orders@business.com" />
          </Field>
          <Field label="Subject">
            <TextInput value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} placeholder="New order enquiry" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Pre-filled body">
              <TextInput value={emailBody} onChange={(e) => setEmailBody(e.target.value)} placeholder="Hello, I would like to order…" />
            </Field>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Size — ${size}px`} hint="Larger = sharper for print">
          <input type="range" min={128} max={1024} step={64} value={size} onChange={(e) => setSize(e.target.value)} className="mt-2 w-full accent-blue-600" aria-label="QR code size" />
        </Field>
        <Field label="Error correction" hint="Higher survives damage and logos">
          <Select
            value={ecc}
            onChange={setEcc}
            aria-label="Error correction level"
            options={[
              { value: "L", label: "L — 7% (smallest)" },
              { value: "M", label: "M — 15% (recommended)" },
              { value: "Q", label: "Q — 25%" },
              { value: "H", label: "H — 30% (toughest)" },
            ]}
          />
        </Field>
      </div>

      {error && <Note tone="error">{error}</Note>}

      {pngDataUrl ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pngDataUrl} alt="Generated QR code" width={200} height={200} className="rounded-lg bg-white p-2 shadow-sm" />
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              onClick={() => downloadBlob("ajtools-qr.png", dataUrlToBlob(pngDataUrl))}
            >
              <Download className="h-4 w-4" aria-hidden="true" /> Download PNG
            </Button>
            {svgString && (
              <Button type="button" variant="secondary" onClick={() => downloadBlob("ajtools-qr.svg", new Blob([svgString], { type: "image/svg+xml" }))}>
                <FileCode2 className="h-4 w-4" aria-hidden="true" /> Download SVG (print)
              </Button>
            )}
          </div>
          <p className="max-w-sm text-center text-xs text-slate-400">
            The code encodes your content directly — it never expires and works offline once printed or saved.
          </p>
        </div>
      ) : (
        !error && <Note tone="info">Fill in the fields above — your QR code appears here instantly.</Note>
      )}
    </div>
  );
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, base64] = dataUrl.split(",");
  const mime = meta.match(/:(.*?);/)?.[1] ?? "image/png";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
