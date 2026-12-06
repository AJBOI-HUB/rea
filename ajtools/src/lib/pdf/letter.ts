import { jsPDF } from "jspdf";
import { COLORS } from "./common";

export interface LetterData {
  senderName: string;
  senderAddress: string;
  senderPhone: string;
  senderEmail: string;
  date: string;
  recipientName: string;
  recipientCompany: string;
  recipientAddress: string;
  subject: string;
  body: string;
  closing: string;
}

const PAGE_W = 210;
const MARGIN = 22;
const WIDTH = PAGE_W - MARGIN * 2;

export function buildLetterPdf(data: LetterData): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = MARGIN + 4;

  // Sender block
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...COLORS.navy);
  doc.text(data.senderName || "Your Name", MARGIN, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  const senderLines = doc.splitTextToSize(
    [data.senderAddress, data.senderPhone, data.senderEmail].filter((v) => v?.trim()).join("\n"),
    WIDTH,
  ) as string[];
  doc.text(senderLines, MARGIN, y);
  y += senderLines.length * 4.4 + 6;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y, MARGIN + WIDTH, y);
  y += 9;

  // Date
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(data.date, MARGIN, y);
  y += 9;

  // Recipient block
  doc.setTextColor(30, 41, 59);
  const recipientLines = doc.splitTextToSize(
    [data.recipientName, data.recipientCompany, data.recipientAddress].filter((v) => v?.trim()).join("\n"),
    WIDTH,
  ) as string[];
  doc.text(recipientLines, MARGIN, y);
  y += recipientLines.length * 4.8 + 6;

  // Subject
  if (data.subject.trim()) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.navy);
    const subjectLines = doc.splitTextToSize(`RE: ${data.subject.trim()}`, WIDTH) as string[];
    doc.text(subjectLines, MARGIN, y);
    y += subjectLines.length * 5.2 + 5;
  }

  // Body
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  const paragraphs = data.body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  for (const para of paragraphs) {
    const lines = doc.splitTextToSize(para.replace(/\n/g, " "), WIDTH) as string[];
    for (const line of lines) {
      if (y > 280) {
        doc.addPage();
        y = MARGIN;
      }
      doc.text(line, MARGIN, y);
      y += 5.2;
    }
    y += 3.4;
  }
  y += 3;

  // Closing + signature
  if (data.closing.trim()) {
    if (y > 275) {
      doc.addPage();
      y = MARGIN;
    }
    doc.text(data.closing.trim() + ",", MARGIN, y);
    y += 14;
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLORS.navy);
    doc.text(data.senderName || "", MARGIN, y);
    y += 5;
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, y + 1, MARGIN + 60, y + 1);
  }

  return doc;
}
