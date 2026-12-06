"use client";

import { useState } from "react";
import { Download, Loader2, Wand2 } from "lucide-react";
import { Button, Field, TextInput, TextArea, Note } from "./ui";
import { buildLetterPdf } from "@/lib/pdf/letter";
import { docToBlob, pdfFileName } from "@/lib/pdf/common";
import { downloadBlob, copyToClipboard } from "@/lib/client";

function draft(name: string, role: string, company: string, highlights: string, senderTitle: string): string {
  const highlightLines = highlights
    .split("\n")
    .map((h) => h.trim())
    .filter(Boolean);
  const paragraphs: string[] = [
    `I am writing to apply for the ${role || "advertised"} position at ${company || "your organisation"}. ${
      senderTitle ? `As a ${senderTitle}, ` : ""
    }I believe my experience and drive make me a strong match for the role and for your team's ambitions.`,
  ];
  if (highlightLines.length) {
    paragraphs.push(
      `A few highlights from my experience that are directly relevant to this role:\n\n${highlightLines
        .map((h) => `• ${h}`)
        .join("\n")}`,
    );
    paragraphs.push(
      `I am confident that these experiences would allow me to contribute to ${company || "your team"} from day one, and I would welcome the chance to discuss them in an interview.`,
    );
  } else {
    paragraphs.push(
      `In my current role I have built a track record of delivering results, working well under pressure, and collaborating across teams. I would bring the same energy to ${company || "your organisation"} and learn fast where there are gaps.`,
    );
  }
  paragraphs.push(
    `My CV is attached with full details. Thank you for considering my application — I look forward to the opportunity to discuss how I can add value to ${company || "your team"}.`,
  );
  return paragraphs.join("\n\n").replace(/\{name\}/g, name);
}

export default function CoverLetterBuilder() {
  const [senderName, setSenderName] = useState("");
  const [senderTitle, setSenderTitle] = useState("");
  const [senderAddress, setSenderAddress] = useState("");
  const [senderPhone, setSenderPhone] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientCompany, setRecipientCompany] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [role, setRole] = useState("");
  const [highlights, setHighlights] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [closing, setClosing] = useState("Yours faithfully");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const today = new Date().toLocaleDateString("en-NG", { year: "numeric", month: "long", day: "numeric" });

  async function generate() {
    setBody(draft(senderName, role, recipientCompany, highlights, senderTitle));
  }

  async function downloadPdf() {
    if (!senderName.trim() || !body.trim()) {
      setError("Enter your name and the letter body before exporting.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const doc = buildLetterPdf({
        senderName,
        senderAddress,
        senderPhone,
        senderEmail,
        date: today,
        recipientName,
        recipientCompany,
        recipientAddress,
        subject: subject.trim() || `Application for the position of ${role || "…"}`,
        body,
        closing,
      });
      downloadBlob(pdfFileName("Cover-Letter", senderName), docToBlob(doc));
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF generation failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-7">
      <section className="space-y-4" aria-label="Your details">
        <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">1 · Your details</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required>
            <TextInput value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Chinedu Okeke" />
          </Field>
          <Field label="Your current title">
            <TextInput value={senderTitle} onChange={(e) => setSenderTitle(e.target.value)} placeholder="Customer Service Officer" />
          </Field>
          <Field label="Address">
            <TextInput value={senderAddress} onChange={(e) => setSenderAddress(e.target.value)} placeholder="12 Allen Avenue, Ikeja, Lagos" />
          </Field>
          <Field label="Phone">
            <TextInput value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} placeholder="0803 123 4567" />
          </Field>
          <Field label="Email">
            <TextInput type="email" value={senderEmail} onChange={(e) => setSenderEmail(e.target.value)} placeholder="you@example.com" />
          </Field>
        </div>
      </section>

      <section className="space-y-4" aria-label="Recipient and role">
        <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">2 · The role</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hiring manager / recipient (optional)">
            <TextInput value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="The Hiring Manager" />
          </Field>
          <Field label="Company">
            <TextInput value={recipientCompany} onChange={(e) => setRecipientCompany(e.target.value)} placeholder="Zenith Bank Plc" />
          </Field>
          <Field label="Company address (optional)">
            <TextInput value={recipientAddress} onChange={(e) => setRecipientAddress(e.target.value)} placeholder="Adeola Odeku Street, Victoria Island, Lagos" />
          </Field>
          <Field label="Position you are applying for">
            <TextInput value={role} onChange={(e) => setRole(e.target.value)} placeholder="Graduate Trainee (Operations)" />
          </Field>
        </div>
        <Field label="Your key highlights" hint="One per line — the 2–4 achievements that best match this advert.">
          <TextArea
            value={highlights}
            onChange={(e) => setHighlights(e.target.value)}
            rows={4}
            placeholder={"Cut response time by 40% while leading a 5-person support desk\nReconciled monthly accounts for 3 branches without errors"}
          />
        </Field>
        <Button type="button" variant="secondary" onClick={generate}>
          <Wand2 className="h-4 w-4" aria-hidden="true" /> Generate a draft letter
        </Button>
      </section>

      <section className="space-y-4" aria-label="Letter body">
        <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">3 · The letter</h3>
        <Field label="Subject line (optional)" hint="Leave empty to auto-generate from the position">
          <TextInput value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Letter body" required hint="Edit the draft freely — separate paragraphs with a blank line.">
          <TextArea value={body} onChange={(e) => setBody(e.target.value)} rows={10} placeholder="Click 'Generate a draft letter' above, then edit it in your own voice…" />
        </Field>
        <Field label="Closing">
          <TextInput value={closing} onChange={(e) => setClosing(e.target.value)} placeholder="Yours faithfully" />
        </Field>
        {error && <Note tone="error">{error}</Note>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={downloadPdf} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
            Download PDF
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              const ok = await copyToClipboard(body);
              if (ok) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }
            }}
          >
            {copied ? "Copied ✓" : "Copy letter text"}
          </Button>
        </div>
        <p className="text-xs text-slate-400">Letter date is set automatically to {today}.</p>
      </section>
    </div>
  );
}
