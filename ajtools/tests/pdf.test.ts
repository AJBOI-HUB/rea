import { describe, it, expect } from "vitest";
import { buildCvPdf, type CvData } from "@/lib/pdf/cv";
import { buildLetterPdf, type LetterData } from "@/lib/pdf/letter";
import { buildReceiptPdf, computeReceiptTotals, type ReceiptData } from "@/lib/pdf/receipt";
import { buildInvoicePdf, computeInvoiceTotals, type InvoiceData } from "@/lib/pdf/invoice";
import { numberToWords } from "@/lib/format";

const PDF_HEADER = "%PDF-";

function assertValidPdf(doc: { output: (type: string) => ArrayBuffer | Uint8Array | string }, label: string) {
  const buffer = doc.output("arraybuffer") as ArrayBuffer;
  const bytes = new Uint8Array(buffer);
  const header = String.fromCharCode(...bytes.slice(0, 5));
  expect(header, `${label} should start with %PDF-`).toBe(PDF_HEADER);
  expect(bytes.length, `${label} suspiciously small`).toBeGreaterThan(2000);
}

const SAMPLE_CV: CvData = {
  template: "modern",
  fullName: "Test User",
  jobTitle: "Software Engineer",
  email: "test@example.com",
  phone: "0803 123 4567",
  location: "Lagos, Nigeria",
  website: "example.com",
  summary: "Experienced engineer with a focus on reliable web applications and clean architecture.",
  experience: [
    {
      role: "Senior Developer",
      company: "Acme Ltd",
      start: "Jan 2022",
      end: "Present",
      description: "Led the platform team.\nShipped features used by 1M+ people.",
    },
  ],
  education: [{ degree: "B.Sc. Computer Science", school: "University of Lagos", start: "2014", end: "2018" }],
  skills: "TypeScript, React, Node.js",
  languages: "English",
  certifications: "AWS CCP",
  showReferees: false,
  referees: [],
};

describe("CV PDF generation (jsPDF)", () => {
  it("generates valid PDFs for every template", () => {
    for (const template of ["modern", "classic", "compact"] as const) {
      assertValidPdf(buildCvPdf({ ...SAMPLE_CV, template }), `CV ${template}`);
    }
  });

  it("supports multi-page CVs", () => {
    const big: CvData = {
      ...SAMPLE_CV,
      experience: Array.from({ length: 8 }, (_, i) => ({
        role: `Role ${i + 1}`,
        company: `Company ${i + 1}`,
        start: "2020",
        end: "2021",
        description: "Responsibility line one. Responsibility line two with much more text to wrap across the page width.",
      })),
    };
    const doc = buildCvPdf(big);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    assertValidPdf(doc, "multi-page CV");
  });
});

describe("cover letter PDF (jsPDF)", () => {
  it("generates a valid letter", () => {
    const data: LetterData = {
      senderName: "Test User",
      senderAddress: "1 Test Street, Lagos",
      senderPhone: "0803 123 4567",
      senderEmail: "test@example.com",
      date: "6 December 2026",
      recipientName: "The Hiring Manager",
      recipientCompany: "Acme Nigeria Ltd",
      recipientAddress: "5 Marina Road, Lagos",
      subject: "Application for Software Engineer",
      body:
        "I am writing to apply for the Software Engineer position at Acme Nigeria Ltd.\n\nI bring five years of experience building reliable web applications for Nigerian businesses, including a payments dashboard serving thousands of daily users.",
      closing: "Yours faithfully",
    };
    assertValidPdf(buildLetterPdf(data), "cover letter");
  });
});

describe("receipt PDF (jsPDF)", () => {
  const data: ReceiptData = {
    currency: "NGN",
    businessName: "Test Enterprises",
    businessAddress: "1 Test Road, Lagos",
    businessPhone: "0803 123 4567",
    businessEmail: "sales@test.ng",
    receiptNumber: "RCP-0001",
    date: "2026-12-06",
    receivedFrom: "Mr. Customer",
    paymentMethod: "Bank Transfer",
    items: [
      { description: "Ankara fabric (6 yards)", quantity: 2, unitPrice: 12500 },
      { description: "Delivery", quantity: 1, unitPrice: 3000 },
    ],
    taxRatePct: 7.5,
    discountAmount: 1000,
    amountPaid: 50000,
    notes: "Thank you!",
  };

  it("computes totals including tax, discount and change", () => {
    const totals = computeReceiptTotals(data);
    // subtotal 28000, discount 1000, tax 7.5% of 27000 = 2025, total 29025
    expect(totals.subtotal).toBe(28000);
    expect(totals.discount).toBe(1000);
    expect(totals.tax).toBe(2025);
    expect(totals.total).toBe(29025);
    expect(totals.change).toBe(20975);
    expect(numberToWords(totals.total, "NGN")).toBe("Twenty-Nine Thousand and Twenty-Five Naira Only");
  });

  it("generates a valid PDF", () => {
    assertValidPdf(buildReceiptPdf(data, computeReceiptTotals(data)), "receipt");
  });
});

describe("invoice PDF (jsPDF)", () => {
  const data: InvoiceData = {
    currency: "NGN",
    businessName: "Test Services",
    businessAddress: "1 Test Road, Lagos",
    businessPhone: "0803 123 4567",
    businessEmail: "billing@test.ng",
    invoiceNumber: "INV-2026-001",
    issueDate: "2026-12-06",
    dueDate: "2026-12-20",
    clientName: "Client Ltd",
    clientAddress: "2 Client Road, Abuja",
    clientEmail: "accounts@client.com",
    items: [{ description: "Website design", quantity: 1, unitPrice: 450000 }],
    taxRatePct: 7.5,
    notes: "50% upfront.",
    terms: "Payment due within 14 days.",
    bankName: "GTBank",
    accountName: "Test Services",
    accountNumber: "0123456789",
  };

  it("computes totals", () => {
    const totals = computeInvoiceTotals(data);
    expect(totals.subtotal).toBe(450000);
    expect(totals.tax).toBe(33750);
    expect(totals.total).toBe(483750);
  });

  it("generates a valid PDF", () => {
    assertValidPdf(buildInvoicePdf(data, computeInvoiceTotals(data)), "invoice");
  });
});
