import { jsPDF } from "jspdf";
import { COLORS, drawFooter, drawLineItemsTable, drawTotals, pdfMoney, type TotalsRow } from "./common";
import { numberToWords } from "@/lib/format";

export interface ReceiptItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ReceiptData {
  currency: string;
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail: string;
  receiptNumber: string;
  date: string;
  receivedFrom: string;
  paymentMethod: string;
  items: ReceiptItem[];
  taxRatePct: number;
  discountAmount: number;
  amountPaid: number;
  notes: string;
}

export interface ReceiptTotals {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  change: number;
}

export function computeReceiptTotals(data: ReceiptData): ReceiptTotals {
  const subtotal = data.items.reduce((sum, item) => sum + (item.quantity || 0) * (item.unitPrice || 0), 0);
  const discount = Math.min(Math.max(data.discountAmount || 0, 0), subtotal);
  const taxable = subtotal - discount;
  const tax = (taxable * (data.taxRatePct || 0)) / 100;
  const total = taxable + tax;
  const change = Math.max((data.amountPaid || 0) - total, 0);
  return { subtotal, discount, tax, total, change };
}

export function buildReceiptPdf(data: ReceiptData, totals: ReceiptTotals): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(...COLORS.navy);
  doc.rect(0, 0, pageWidth, 30, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(data.businessName || "Business Name", 14, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(191, 219, 254);
  doc.text(
    [data.businessAddress, data.businessPhone, data.businessEmail].filter((v) => v?.trim()).join("  •  ").slice(0, 160) ||
      "—",
    14,
    20,
    { maxWidth: pageWidth - 100 },
  );
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text("OFFICIAL RECEIPT", pageWidth - 14, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(191, 219, 254);
  doc.text([`No: ${data.receiptNumber || "—"}`, `Date: ${data.date || "—"}`].join("   "), pageWidth - 14, 20, {
    align: "right",
  });

  let y = 44;

  // Received from
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text("RECEIVED FROM:", 14, y);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(data.receivedFrom || "—", 47, y);
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text("PAYMENT METHOD:", 14, y);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(data.paymentMethod || "—", 47, y);
  y += 10;

  y = drawLineItemsTable(doc, y, data.items, data.currency);

  y = drawTotals(doc, y + 2, [
    { label: "Subtotal", value: pdfMoney(totals.subtotal, data.currency) },
    ...(totals.discount > 0 ? [{ label: "Discount", value: `- ${pdfMoney(totals.discount, data.currency)}` }] : []),
    ...(totals.tax > 0 ? [{ label: `Tax (${data.taxRatePct}%)`, value: pdfMoney(totals.tax, data.currency) }] : []),
    { label: "Total", value: pdfMoney(totals.total, data.currency), bold: true },
    ...(data.amountPaid > 0
      ? [
          { label: "Amount paid", value: pdfMoney(data.amountPaid, data.currency) },
          { label: "Change due", value: pdfMoney(totals.change, data.currency) },
        ]
      : []),
  ] as TotalsRow[]);

  // Amount in words
  y += 4;
  if (y > 262) {
    doc.addPage();
    y = 20;
  }
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const words = doc.splitTextToSize(
    `Amount in words: ${numberToWords(totals.total, data.currency)}`,
    pageWidth - 28,
  ) as string[];
  doc.text(words, 14, y);
  y += words.length * 4.4 + 4;

  if (data.notes.trim()) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    const noteLines = doc.splitTextToSize(`Notes: ${data.notes.trim()}`, pageWidth - 28) as string[];
    doc.text(noteLines, 14, y);
    y += noteLines.length * 4.2 + 6;
  }

  // Signature
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(14, 278, 70, 278);
  doc.text("Authorised signature", 14, 283);

  drawFooter(doc, "Thank you for your patronage · Generated with AJTOOLS Nigeria (ajtools.com.ng)");
  return doc;
}
