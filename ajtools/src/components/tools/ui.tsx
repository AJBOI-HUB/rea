"use client";

import { useState, type ChangeEvent, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { CURRENCIES } from "@/lib/format";
import { copyToClipboard, downloadBlob } from "@/lib/client";

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-navy-950 shadow-xs transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500";

export function parseNumber(raw: string): number | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[, ]/g, "").trim();
  if (cleaned === "" || !/^-?\d*\.?\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function Field({
  label,
  hint,
  error,
  required = false,
  children,
  id,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
  id?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-semibold text-navy-950">
        {label}
        {required && <span className="ml-0.5 text-blue-600" aria-hidden="true">*</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && (
        <p className="text-xs font-medium text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputClass} min-h-24 resize-y ${props.className ?? ""}`} />;
}

export function Select({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <select
      value={value}
      aria-label={ariaLabel}
      onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value)}
      className={`${inputClass} ${className ?? ""}`}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

export function CurrencySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select
      value={value}
      onChange={onChange}
      aria-label="Currency"
      options={CURRENCIES.map((c) => ({ value: c.code, label: c.name }))}
    />
  );
}

export function Button({
  variant = "primary",
  className = "",
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  const variants = {
    primary: "bg-blue-600 text-white hover:bg-blue-700 active:scale-[0.99] shadow-sm",
    secondary: "bg-white text-navy-950 border border-slate-300 hover:border-blue-400 hover:text-blue-700 shadow-xs",
    ghost: "text-slate-600 hover:bg-slate-100 hover:text-navy-950",
    danger: "bg-red-600 text-white hover:bg-red-700",
  };
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function CopyButton({ text, label = "Copy", className = "" }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant={copied ? "secondary" : "ghost"}
      className={className}
      onClick={async () => {
        const ok = await copyToClipboard(text);
        if (ok) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }
      }}
      aria-live="polite"
    >
      {copied ? <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      {copied ? "Copied" : label}
    </Button>
  );
}

export function DownloadButton({ filename, blob, children, variant = "primary", disabled }: {
  filename: string;
  blob: Blob | null;
  children: ReactNode;
  variant?: "primary" | "secondary";
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant={variant}
      disabled={disabled || !blob}
      onClick={() => blob && downloadBlob(filename, blob)}
    >
      {children}
    </Button>
  );
}

export function ResultGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}

export function ResultItem({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "positive" | "negative" }) {
  const tones = {
    default: "text-navy-950",
    positive: "text-emerald-700",
    negative: "text-red-700",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
      <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
      <p className={`mt-1 text-lg font-bold tabular-nums ${tones[tone]}`}>{value}</p>
    </div>
  );
}

export function BigResult({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-blue-600 px-5 py-4 text-white">
      <p className="text-xs font-medium tracking-wide text-blue-200 uppercase">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums sm:text-3xl">{value}</p>
      {sub && <p className="mt-1 text-sm text-blue-100">{sub}</p>}
    </div>
  );
}

export function Note({ tone = "info", children }: { tone?: "info" | "warn" | "error" | "success"; children: ReactNode }) {
  const tones = {
    info: "border-blue-200 bg-blue-50 text-blue-900",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
    error: "border-red-200 bg-red-50 text-red-900",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  };
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm leading-relaxed ${tones[tone]}`} role={tone === "error" ? "alert" : undefined}>
      {children}
    </div>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          type="button"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={`flex-1 rounded-lg px-3 py-2 text-[13px] font-semibold transition ${
            active === tab.id ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-navy-950"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">{message}</p>;
}

export function printArea() {
  document.body.classList.add("printing-tool");
  window.print();
  setTimeout(() => document.body.classList.remove("printing-tool"), 800);
}
