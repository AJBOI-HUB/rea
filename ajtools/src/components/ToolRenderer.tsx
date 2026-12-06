"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { ToolComponentKey } from "@/lib/registry";

function ToolSkeleton() {
  return (
    <div className="flex h-56 animate-pulse items-center justify-center rounded-xl bg-slate-100">
      <span className="text-sm font-medium text-slate-400">Loading tool…</span>
    </div>
  );
}

const PercentageCalculator = dynamic(() => import("@/components/tools/PercentageCalculator"), { loading: ToolSkeleton });
const DiscountCalculator = dynamic(() => import("@/components/tools/DiscountCalculator"), { loading: ToolSkeleton });
const LoanCalculator = dynamic(() => import("@/components/tools/LoanCalculator"), { loading: ToolSkeleton });
const SavingsCalculator = dynamic(() => import("@/components/tools/SavingsCalculator"), { loading: ToolSkeleton });
const MarkupCalculator = dynamic(() => import("@/components/tools/MarkupCalculator"), { loading: ToolSkeleton });
const VatCalculator = dynamic(() => import("@/components/tools/VatCalculator"), { loading: ToolSkeleton });
const WhatsAppChatLink = dynamic(() => import("@/components/tools/WhatsAppChatLink"), { loading: ToolSkeleton });
const WhatsAppMessageLink = dynamic(() => import("@/components/tools/WhatsAppMessageLink"), { loading: ToolSkeleton });
const PhoneFormatter = dynamic(() => import("@/components/tools/PhoneFormatter"), { loading: ToolSkeleton });
const CvBuilder = dynamic(() => import("@/components/tools/CvBuilder"), { loading: ToolSkeleton });
const CoverLetterBuilder = dynamic(() => import("@/components/tools/CoverLetterBuilder"), { loading: ToolSkeleton });
const BioGenerator = dynamic(() => import("@/components/tools/BioGenerator"), { loading: ToolSkeleton });
const ImageToPdf = dynamic(() => import("@/components/tools/ImageToPdf"), { loading: ToolSkeleton });
const PdfMerger = dynamic(() => import("@/components/tools/PdfMerger"), { loading: ToolSkeleton });
const ImageCompressor = dynamic(() => import("@/components/tools/ImageCompressor"), { loading: ToolSkeleton });
const WordCounter = dynamic(() => import("@/components/tools/WordCounter"), { loading: ToolSkeleton });
const ReceiptGenerator = dynamic(() => import("@/components/tools/ReceiptGenerator"), { loading: ToolSkeleton });
const InvoiceGenerator = dynamic(() => import("@/components/tools/InvoiceGenerator"), { loading: ToolSkeleton });
const ProfitCalculator = dynamic(() => import("@/components/tools/ProfitCalculator"), { loading: ToolSkeleton });
const QrCodeGenerator = dynamic(() => import("@/components/tools/QrCodeGenerator"), { loading: ToolSkeleton });

const MAP: Record<ToolComponentKey, ComponentType> = {
  percentage: PercentageCalculator,
  discount: DiscountCalculator,
  loan: LoanCalculator,
  savings: SavingsCalculator,
  markup: MarkupCalculator,
  vat: VatCalculator,
  "whatsapp-chat-link": WhatsAppChatLink,
  "whatsapp-message-link": WhatsAppMessageLink,
  "phone-formatter": PhoneFormatter,
  "cv-builder": CvBuilder,
  "cover-letter": CoverLetterBuilder,
  "bio-generator": BioGenerator,
  "image-to-pdf": ImageToPdf,
  "pdf-merger": PdfMerger,
  "image-compressor": ImageCompressor,
  "word-counter": WordCounter,
  receipt: ReceiptGenerator,
  invoice: InvoiceGenerator,
  profit: ProfitCalculator,
  "qr-code": QrCodeGenerator,
};

export default function ToolRenderer({ componentKey }: { componentKey: ToolComponentKey }) {
  const Component = MAP[componentKey];
  return <Component />;
}
