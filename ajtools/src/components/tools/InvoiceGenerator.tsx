"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Plus, Printer, Trash2 } from "lucide-react";
import { Button, Field, TextInput, TextArea, Select, Note, parseNumber, printArea } from "./ui";
import { formatMoney } from "@/lib/format";
import { buildInvoicePdf, computeInvoiceTotals, type InvoiceData } from "@/lib/pdf/invoice";
import { docToBlob, pdfFileName } from "@/lib/pdf/common";
import { downloadBlob } from "@/lib/client";

const PROFILE_KEY = "ajtools-invoice-profile";

interface Profile {
  currency: string;
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  terms: string;
}

const EMPTY_PROFILE: Profile = {
  currency: "NGN",
  businessName: "",
  businessAddress: "",
  businessPhone: "",
  businessEmail: "",
  bankName: "",
  accountName: "",
  accountNumber: "",
  terms: "Payment due within 7 days of issue.",
};

export default function InvoiceGenerator() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [items, setItems] = useState([{ description: "", quantity: "1", unitPrice: "" }]);
  const [taxRate, setTaxRate] = useState("0");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (raw) setProfile({ ...EMPTY_PROFILE, ...JSON.parse(raw) });
    } catch {
      // ignore
    }
    try {
      const now = new Date();
      const seq = Number(localStorage.getItem("ajtools-invoice-seq") ?? "1");
      setInvoiceNumber(`INV-${now.getFullYear()}-${String(seq).padStart(3, "0")}`);
    } catch {
      setInvoiceNumber("INV-2026-001");
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  const parsedItems = useMemo(
    () =>
      items.map((item) => ({
        description: item.description,
        quantity: parseNumber(item.quantity) ?? 0,
        unitPrice: parseNumber(item.unitPrice) ?? 0,
      })),
    [items],
  );

  const data: InvoiceData = useMemo(
    () => ({
      currency: profile.currency,
      businessName: profile.businessName,
      businessAddress: profile.businessAddress,
      businessPhone: profile.businessPhone,
      businessEmail: profile.businessEmail,
      invoiceNumber,
      issueDate,
      dueDate,
      clientName,
      clientAddress,
      clientEmail,
      items: parsedItems,
      taxRatePct: parseNumber(taxRate) ?? 0,
      notes,
      terms: profile.terms,
      bankName: profile.bankName,
      accountName: profile.accountName,
      accountNumber: profile.accountNumber,
    }),
    [profile, invoiceNumber, issueDate, dueDate, clientName, clientAddress, clientEmail, parsedItems, taxRate, notes],
  );

  const totals = useMemo(() => computeInvoiceTotals(data), [data]);
  const hasItems = parsedItems.some((i) => i.description.trim() && i.quantity > 0);

  async function downloadPdf() {
    if (!profile.businessName.trim()) {
      setError("Enter your business name first.");
      return;
    }
    if (!clientName.trim()) {
      setError("Enter the client's name — every invoice is addressed to someone.");
      return;
    }
    if (!hasItems) {
      setError("Add at least one item with a description and quantity.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const doc = buildInvoicePdf(data, totals);
      downloadBlob(pdfFileName("Invoice", `${invoiceNumber}-${clientName}`), docToBlob(doc));
      try {
        localStorage.setItem("ajtools-invoice-seq", String((Number(localStorage.getItem("ajtools-invoice-seq") ?? "1") || 1) + 1));
      } catch {
        // ignore
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF generation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section aria-label="Business details" className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">1 · Your business & payment details (saved on this device)</h3>
          <Select
            value={profile.currency}
            onChange={(v) => setProfile((p) => ({ ...p, currency: v }))}
            aria-label="Invoice currency"
            className="w-36"
            options={[
              { value: "NGN", label: "₦ Naira" },
              { value: "USD", label: "$ Dollar" },
              { value: "GBP", label: "£ Pound" },
              { value: "EUR", label: "€ Euro" },
              { value: "GHS", label: "GHS Cedi" },
              { value: "ZAR", label: "ZAR Rand" },
            ]}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business name" required>
            <TextInput value={profile.businessName} onChange={(e) => setProfile((p) => ({ ...p, businessName: e.target.value }))} placeholder="Tunde Tech Services" />
          </Field>
          <Field label="Phone">
            <TextInput value={profile.businessPhone} onChange={(e) => setProfile((p) => ({ ...p, businessPhone: e.target.value }))} placeholder="0803 123 4567" />
          </Field>
          <Field label="Address">
            <TextInput value={profile.businessAddress} onChange={(e) => setProfile((p) => ({ ...p, businessAddress: e.target.value }))} placeholder="24 Awolowo Road, Ikoyi, Lagos" />
          </Field>
          <Field label="Email">
            <TextInput type="email" value={profile.businessEmail} onChange={(e) => setProfile((p) => ({ ...p, businessEmail: e.target.value }))} placeholder="billing@business.com" />
          </Field>
          <Field label="Bank name">
            <TextInput value={profile.bankName} onChange={(e) => setProfile((p) => ({ ...p, bankName: e.target.value }))} placeholder="GTBank" />
          </Field>
          <Field label="Account name">
            <TextInput value={profile.accountName} onChange={(e) => setProfile((p) => ({ ...p, accountName: e.target.value }))} placeholder="Tunde Tech Services Ltd" />
          </Field>
          <Field label="Account number">
            <TextInput inputMode="numeric" value={profile.accountNumber} onChange={(e) => setProfile((p) => ({ ...p, accountNumber: e.target.value.replace(/[^\d]/g, "") }))} placeholder="0123456789" />
          </Field>
          <Field label="Payment terms">
            <TextInput value={profile.terms} onChange={(e) => setProfile((p) => ({ ...p, terms: e.target.value }))} />
          </Field>
        </div>
      </section>

      <section aria-label="Invoice details" className="space-y-4">
        <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">2 · Invoice details</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Invoice number">
            <TextInput value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
          </Field>
          <Field label="Issue date">
            <TextInput type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          </Field>
          <Field label="Due date">
            <TextInput type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="Client name" required>
            <TextInput value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Acme Nigeria Ltd" />
          </Field>
          <Field label="Client email (optional)">
            <TextInput type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder="accounts@client.com" />
          </Field>
          <Field label="Client address (optional)">
            <TextInput value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} placeholder="5 Marina Road, Lagos" />
          </Field>
        </div>
      </section>

      <section aria-label="Line items" className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">3 · Line items</h3>
          <Button type="button" variant="secondary" onClick={() => setItems((prev) => [...prev, { description: "", quantity: "1", unitPrice: "" }])}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add item
          </Button>
        </div>
        <div className="space-y-2">
          {items.map((item, i) => (
            <div key={i} className="grid grid-cols-[1fr_72px_110px_36px] items-start gap-2">
              <TextInput
                value={item.description}
                onChange={(e) => setItems((prev) => prev.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))}
                placeholder={`Service or product ${i + 1}`}
                aria-label={`Item ${i + 1} description`}
              />
              <TextInput
                inputMode="decimal"
                value={item.quantity}
                onChange={(e) => setItems((prev) => prev.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))}
                placeholder="Qty"
                aria-label={`Item ${i + 1} quantity`}
              />
              <TextInput
                inputMode="decimal"
                value={item.unitPrice}
                onChange={(e) => setItems((prev) => prev.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value } : x)))}
                placeholder="Unit price"
                aria-label={`Item ${i + 1} unit price`}
              />
              <button
                type="button"
                onClick={() => setItems((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : prev))}
                className="rounded-lg p-2.5 text-red-500 transition hover:bg-red-50 disabled:opacity-30"
                disabled={items.length === 1}
                aria-label={`Remove item ${i + 1}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tax / VAT (%)" hint="0 for none">
            <TextInput inputMode="decimal" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
          </Field>
          <Field label="Notes (optional)">
            <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="50% upfront required before work begins." />
          </Field>
        </div>
      </section>

      {error && <Note tone="error">{error}</Note>}

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={downloadPdf} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
          Download PDF
        </Button>
        <Button type="button" variant="secondary" onClick={printArea}>
          <Printer className="h-4 w-4" aria-hidden="true" /> Print
        </Button>
      </div>

      {hasItems && (
        <section aria-label="Invoice preview" className="print-area rounded-xl border border-slate-200 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="text-lg font-extrabold text-navy-950">{profile.businessName || "Your Business Name"}</p>
              <p className="text-xs text-slate-500">
                {[profile.businessAddress, profile.businessPhone, profile.businessEmail].filter((v) => v?.trim()).join(" · ") || "—"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold tracking-wide text-blue-700 uppercase">Invoice</p>
              <p className="text-xs text-slate-500">{invoiceNumber || "—"}</p>
            </div>
          </div>
          <div className="grid gap-3 border-b border-slate-100 py-3 text-sm sm:grid-cols-2">
            <div className="text-slate-600">
              <p>Issue date: <strong className="text-navy-950">{issueDate || "—"}</strong></p>
              <p>Due date: <strong className="text-navy-950">{dueDate || "—"}</strong></p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Billed to</p>
              <p className="font-bold text-navy-950">{clientName || "—"}</p>
              <p className="text-xs text-slate-500">{[clientEmail, clientAddress].filter((v) => v?.trim()).join(" · ")}</p>
            </div>
          </div>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs tracking-wide text-slate-500 uppercase">
                <th className="py-2">Description</th>
                <th className="py-2 text-center">Qty</th>
                <th className="py-2 text-right">Unit price</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {parsedItems.filter((i) => i.description.trim()).map((item, i) => (
                <tr key={i}>
                  <td className="py-2 text-navy-950">{item.description}</td>
                  <td className="py-2 text-center tabular-nums">{item.quantity}</td>
                  <td className="py-2 text-right tabular-nums">{formatMoney(item.unitPrice, profile.currency)}</td>
                  <td className="py-2 text-right font-semibold tabular-nums text-navy-950">{formatMoney(item.quantity * item.unitPrice, profile.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-sm sm:ml-auto sm:w-64">
            <div className="flex justify-between text-slate-600"><span>Subtotal</span><span className="tabular-nums">{formatMoney(totals.subtotal, profile.currency)}</span></div>
            {totals.tax > 0 && <div className="flex justify-between text-slate-600"><span>Tax ({data.taxRatePct}%)</span><span className="tabular-nums">{formatMoney(totals.tax, profile.currency)}</span></div>}
            <div className="flex justify-between rounded-lg bg-navy-950 px-3 py-2 text-white"><span className="font-semibold">TOTAL DUE</span><span className="font-bold tabular-nums">{formatMoney(totals.total, profile.currency)}</span></div>
          </div>
          {[profile.accountName, profile.accountNumber, profile.bankName].some((v) => v?.trim()) && (
            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <p className="font-bold text-navy-950">PAYMENT DETAILS</p>
              <p className="mt-1">
                {[profile.accountName && `Account name: ${profile.accountName}`, profile.accountNumber && `Number: ${profile.accountNumber}`, profile.bankName && `Bank: ${profile.bankName}`]
                  .filter(Boolean)
                  .join("  ·  ")}
              </p>
            </div>
          )}
          {notes.trim() && <p className="mt-2 text-xs text-slate-500">Notes: {notes}</p>}
          {profile.terms.trim() && <p className="mt-1 text-xs text-slate-400 italic">Terms: {profile.terms}</p>}
        </section>
      )}
    </div>
  );
}
