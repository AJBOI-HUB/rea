"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Plus, Printer, Trash2 } from "lucide-react";
import { Button, Field, TextInput, TextArea, Select, Note, parseNumber, printArea } from "./ui";
import { formatMoney, numberToWords } from "@/lib/format";
import { buildReceiptPdf, computeReceiptTotals, type ReceiptData } from "@/lib/pdf/receipt";
import { docToBlob, pdfFileName } from "@/lib/pdf/common";
import { downloadBlob } from "@/lib/client";

const PROFILE_KEY = "ajtools-receipt-profile";

interface Profile {
  currency: string;
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail: string;
}

const EMPTY_PROFILE: Profile = { currency: "NGN", businessName: "", businessAddress: "", businessPhone: "", businessEmail: "" };

const PAYMENT_METHODS = ["Cash", "Bank Transfer", "POS", "Card", "USSD", "Cheque", "Mobile Money"];

export default function ReceiptGenerator() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  const [receiptNumber, setReceiptNumber] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receivedFrom, setReceivedFrom] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Bank Transfer");
  const [items, setItems] = useState([{ description: "", quantity: "1", unitPrice: "" }]);
  const [taxRate, setTaxRate] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [amountPaid, setAmountPaid] = useState("");
  const [notes, setNotes] = useState("Thank you for your patronage.");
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
      const seq = Number(localStorage.getItem("ajtools-receipt-seq") ?? "1");
      setReceiptNumber(`RCP-${String(seq).padStart(4, "0")}`);
    } catch {
      setReceiptNumber("RCP-0001");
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

  const data: ReceiptData = useMemo(
    () => ({
      currency: profile.currency,
      businessName: profile.businessName,
      businessAddress: profile.businessAddress,
      businessPhone: profile.businessPhone,
      businessEmail: profile.businessEmail,
      receiptNumber,
      date,
      receivedFrom,
      paymentMethod,
      items: parsedItems,
      taxRatePct: parseNumber(taxRate) ?? 0,
      discountAmount: parseNumber(discount) ?? 0,
      amountPaid: parseNumber(amountPaid) ?? 0,
      notes,
    }),
    [profile, receiptNumber, date, receivedFrom, paymentMethod, parsedItems, taxRate, discount, amountPaid, notes],
  );

  const totals = useMemo(() => computeReceiptTotals(data), [data]);
  const hasItems = parsedItems.some((i) => i.description.trim() && i.quantity > 0);

  async function downloadPdf() {
    if (!profile.businessName.trim()) {
      setError("Enter your business name first — it appears at the top of the receipt.");
      return;
    }
    if (!hasItems) {
      setError("Add at least one item with a description and quantity.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const doc = buildReceiptPdf(data, totals);
      downloadBlob(pdfFileName("Receipt", `${receiptNumber}-${receivedFrom || profile.businessName}`), docToBlob(doc));
      try {
        localStorage.setItem("ajtools-receipt-seq", String((Number(localStorage.getItem("ajtools-receipt-seq") ?? "1") || 1) + 1));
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
          <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">1 · Your business (saved on this device)</h3>
          <Select
            value={profile.currency}
            onChange={(v) => setProfile((p) => ({ ...p, currency: v }))}
            aria-label="Receipt currency"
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
            <TextInput value={profile.businessName} onChange={(e) => setProfile((p) => ({ ...p, businessName: e.target.value }))} placeholder="Mama T Enterprises" />
          </Field>
          <Field label="Phone">
            <TextInput value={profile.businessPhone} onChange={(e) => setProfile((p) => ({ ...p, businessPhone: e.target.value }))} placeholder="0803 123 4567" />
          </Field>
          <Field label="Address">
            <TextInput value={profile.businessAddress} onChange={(e) => setProfile((p) => ({ ...p, businessAddress: e.target.value }))} placeholder="15 Market Road, Onitsha" />
          </Field>
          <Field label="Email">
            <TextInput type="email" value={profile.businessEmail} onChange={(e) => setProfile((p) => ({ ...p, businessEmail: e.target.value }))} placeholder="sales@business.com" />
          </Field>
        </div>
      </section>

      <section aria-label="Receipt details" className="space-y-4">
        <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">2 · Receipt details</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Receipt number">
            <TextInput value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} />
          </Field>
          <Field label="Date">
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Received from" required>
            <TextInput value={receivedFrom} onChange={(e) => setReceivedFrom(e.target.value)} placeholder="Mr. Emeka Obi" />
          </Field>
          <Field label="Payment method">
            <Select value={paymentMethod} onChange={setPaymentMethod} aria-label="Payment method" options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))} />
          </Field>
        </div>
      </section>

      <section aria-label="Items" className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">3 · Items</h3>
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
                placeholder={`Item ${i + 1} description`}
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
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Tax / VAT (%)" hint="0 for none">
            <TextInput inputMode="decimal" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} />
          </Field>
          <Field label="Discount (amount)" hint="Flat amount off the subtotal">
            <TextInput inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </Field>
          <Field label="Amount paid (optional)" hint="Change is calculated automatically">
            <TextInput inputMode="decimal" value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} />
          </Field>
        </div>
        <Field label="Notes (optional)">
          <TextArea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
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

      {/* Live preview */}
      {hasItems && (
        <section aria-label="Receipt preview" className="print-area rounded-xl border border-slate-200 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="text-lg font-extrabold text-navy-950">{profile.businessName || "Your Business Name"}</p>
              <p className="text-xs text-slate-500">
                {[profile.businessAddress, profile.businessPhone, profile.businessEmail].filter((v) => v?.trim()).join(" · ") || "—"}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold tracking-wide text-blue-700 uppercase">Official receipt</p>
              <p className="text-xs text-slate-500">No: {receiptNumber || "—"} · Date: {date || "—"}</p>
            </div>
          </div>
          <div className="grid gap-2 border-b border-slate-100 py-3 text-sm sm:grid-cols-2">
            <p className="text-slate-600">Received from: <strong className="text-navy-950">{receivedFrom || "—"}</strong></p>
            <p className="text-slate-600 sm:text-right">Payment method: <strong className="text-navy-950">{paymentMethod}</strong></p>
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
            {totals.discount > 0 && <div className="flex justify-between text-slate-600"><span>Discount</span><span className="tabular-nums">- {formatMoney(totals.discount, profile.currency)}</span></div>}
            {totals.tax > 0 && <div className="flex justify-between text-slate-600"><span>Tax ({data.taxRatePct}%)</span><span className="tabular-nums">{formatMoney(totals.tax, profile.currency)}</span></div>}
            <div className="flex justify-between rounded-lg bg-navy-950 px-3 py-2 text-white"><span className="font-semibold">TOTAL</span><span className="font-bold tabular-nums">{formatMoney(totals.total, profile.currency)}</span></div>
            {data.amountPaid > 0 && (
              <>
                <div className="flex justify-between text-slate-600"><span>Amount paid</span><span className="tabular-nums">{formatMoney(data.amountPaid, profile.currency)}</span></div>
                <div className="flex justify-between font-semibold text-emerald-700"><span>Change due</span><span className="tabular-nums">{formatMoney(totals.change, profile.currency)}</span></div>
              </>
            )}
          </div>
          <p className="mt-3 text-xs text-slate-500 italic">Amount in words: {numberToWords(totals.total, profile.currency)}</p>
          {notes.trim() && <p className="mt-2 text-xs text-slate-500">Notes: {notes}</p>}
        </section>
      )}
    </div>
  );
}
