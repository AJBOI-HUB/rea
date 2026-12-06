import type { jsPDF } from "jspdf";

export type RGB = [number, number, number];

export const COLORS: Record<string, RGB> = {
  navy: [18, 38, 74],
  blue: [37, 99, 235],
  slate: [100, 116, 139],
  light: [241, 245, 249],
  white: [255, 255, 255],
  green: [5, 150, 105],
};

/** Money formatted for PDF documents — standard fonts cannot render ₦, so the
 * ISO currency code is used: "NGN 25,000.00". */
export function pdfMoney(amount: number, currency: string): string {
  if (!Number.isFinite(amount)) return `${currency} —`;
  return `${currency} ${amount.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function setPageFill(doc: jsPDF, color: RGB): void {
  const { width, height } = doc.internal.pageSize;
  doc.setFillColor(color[0], color[1], color[2]);
  doc.rect(0, 0, width, height, "F");
}

/** Draws a labelled line-items table; returns the Y cursor after the table. */
export function drawLineItemsTable(
  doc: jsPDF,
  startY: number,
  items: { description: string; quantity: number; unitPrice: number }[],
  currency: string,
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const left = 14;
  const right = pageWidth - 14;
  const descX = left + 2;
  const qtyX = 118;
  const unitX = 138;
  const amountX = right - 2;

  let y = startY;
  // Header row
  doc.setFillColor(...COLORS.light);
  doc.rect(left, y, right - left, 9, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.slate);
  doc.text("DESCRIPTION", descX, y + 6);
  doc.text("QTY", qtyX, y + 6);
  doc.text("UNIT PRICE", unitX, y + 6);
  doc.text("AMOUNT", amountX, y + 6, { align: "right" });
  y += 11;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);

  items.forEach((item, index) => {
    const qty = item.quantity || 0;
    const lineTotal = qty * (item.unitPrice || 0);
    const descLines = doc.splitTextToSize(item.description || "—", qtyX - descX - 4) as string[];
    const rowHeight = Math.max(9, descLines.length * 5 + 4);

    if (y + rowHeight > 270) {
      doc.addPage();
      y = 20;
    }

    if (index % 2 === 1) {
      doc.setFillColor(250, 251, 253);
      doc.rect(left, y - 1, right - left, rowHeight - 1, "F");
    }

    doc.text(descLines, descX, y + 4);
    doc.text(String(qty), qtyX, y + 4);
    doc.text(pdfMoney(item.unitPrice || 0, currency), unitX, y + 4);
    doc.setFont("helvetica", "bold");
    doc.text(pdfMoney(lineTotal, currency), amountX, y + 4, { align: "right" });
    doc.setFont("helvetica", "normal");

    doc.setDrawColor(226, 232, 240);
    doc.line(left, y + rowHeight - 1.5, right, y + rowHeight - 1.5);
    y += rowHeight;
  });

  return y + 4;
}

export interface TotalsRow {
  label: string;
  value: string;
  bold?: boolean;
}

/** Draws right-aligned totals block; returns the Y cursor after it. */
export function drawTotals(doc: jsPDF, startY: number, rows: TotalsRow[]): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const right = pageWidth - 14;
  const labelX = 125;
  let y = startY;

  for (const row of rows) {
    if (row.bold) {
      if (y + 12 > 280) {
        doc.addPage();
        y = 20;
      }
      doc.setFillColor(...COLORS.navy);
      doc.rect(labelX - 4, y, right - labelX + 4, 10, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(255, 255, 255);
      doc.text(row.label.toUpperCase(), labelX, y + 7);
      doc.text(row.value, right - 2, y + 7, { align: "right" });
      y += 14;
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(row.label, labelX, y + 5);
      doc.setTextColor(30, 41, 59);
      doc.text(row.value, right - 2, y + 5, { align: "right" });
      y += 7;
    }
  }
  return y;
}

export function drawFooter(doc: jsPDF, text: string): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(text, pageWidth / 2, pageHeight - 8, { align: "center" });
}

export function pdfFileName(prefix: string, name: string): string {
  const safe = (name || "document").replace(/[^a-z0-9-_ ]/gi, "").trim().replace(/\s+/g, "-").slice(0, 60);
  return `${prefix}-${safe || "ajtools"}.pdf`;
}

export function docToBlob(doc: jsPDF): Blob {
  return new Blob([doc.output("arraybuffer")], { type: "application/pdf" });
}
