import { jsPDF } from "jspdf";
import { COLORS, drawFooter, drawLineItemsTable, drawTotals, pdfMoney, type TotalsRow } from "./common";

export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceData {
  currency: string;
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  clientName: string;
  clientAddress: string;
  clientEmail: string;
  items: InvoiceItem[];
  taxRatePct: number;
  notes: string;
  terms: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
}

export interface InvoiceTotals {
  subtotal: number;
  tax: number;
  total: number;
}

export function computeInvoiceTotals(data: InvoiceData): InvoiceTotals {
  const subtotal = data.items.reduce((sum, item) => sum + (item.quantity || 0) * (item.unitPrice || 0), 0);
  const tax = (subtotal * (data.taxRatePct || 0)) / 100;
  return { subtotal, tax, total: subtotal + tax };
}

export function buildInvoicePdf(data: InvoiceData, totals: InvoiceTotals): jsPDF {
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
    [data.businessAddress, data.businessPhone, data.businessEmail].filter((v) => v?.trim()).join("  •  ").slice(0, 160) || "—",
    14,
    20,
    { maxWidth: pageWidth - 100 },
  );
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text("INVOICE", pageWidth - 14, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(191, 219, 254);
  doc.text(`No: ${data.invoiceNumber || "—"}`, pageWidth - 14, 20, { align: "right" });

  let y = 44;

  // Dates + client
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Issue date: ${data.issueDate || "—"}`, 14, y);
  doc.text(`Due date: ${data.dueDate || "—"}`, 14, y + 5.5);

  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text("BILLED TO:", 120, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  const clientLines = doc.splitTextToSize(
    [data.clientName, data.clientEmail, data.clientAddress].filter((v) => v?.trim()).join("\n"),
    70,
  ) as string[];
  doc.text(clientLines, 120, y + 5.5);
  y = Math.max(y + 5.5 + clientLines.length * 4.6 + 5, y + 16);

  y = drawLineItemsTable(doc, y, data.items, data.currency);

  y = drawTotals(doc, y + 2, [
    { label: "Subtotal", value: pdfMoney(totals.subtotal, data.currency) },
    ...(totals.tax > 0 ? [{ label: `Tax (${data.taxRatePct}%)`, value: pdfMoney(totals.tax, data.currency) }] : []),
    { label: "Total due", value: pdfMoney(totals.total, data.currency), bold: true },
  ] as TotalsRow[]);

  // Bank details
  if ([data.bankName, data.accountName, data.accountNumber].some((v) => v?.trim())) {
    y += 4;
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    doc.setFillColor(...COLORS.light);
    doc.rect(14, y, pageWidth - 28, 22, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.navy);
    doc.text("PAYMENT DETAILS", 18, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    doc.text(
      [
        data.accountName && `Account name: ${data.accountName}`,
        data.accountNumber && `Account number: ${data.accountNumber}`,
        data.bankName && `Bank: ${data.bankName}`,
      ]
        .filter(Boolean)
        .join("    "),
      18,
      y + 13,
      { maxWidth: pageWidth - 40 },
    );
    y += 28;
  }

  if (data.notes.trim()) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    const noteLines = doc.splitTextToSize(`Notes: ${data.notes.trim()}`, pageWidth - 28) as string[];
    if (y + noteLines.length * 4.2 > 275) {
      doc.addPage();
      y = 20;
    }
    doc.text(noteLines, 14, y);
    y += noteLines.length * 4.2 + 4;
  }

  if (data.terms.trim()) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    const termLines = doc.splitTextToSize(`Terms: ${data.terms.trim()}`, pageWidth - 28) as string[];
    if (y + termLines.length * 4 > 275) {
      doc.addPage();
      y = 20;
    }
    doc.text(termLines, 14, y);
  }

  drawFooter(doc, "Generated with AJTOOLS Nigeria (ajtools.com.ng)");
  return doc;
}
