"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2, Download, Sparkles, Eraser } from "lucide-react";
import { Button, Field, TextInput, TextArea, Select, Note, parseNumber } from "./ui";
import { buildCvPdf, type CvData, type CvTemplate } from "@/lib/pdf/cv";
import { docToBlob, pdfFileName } from "@/lib/pdf/common";
import { downloadBlob } from "@/lib/client";

const STORAGE_KEY = "ajtools-cv-draft";

const EMPTY: CvData = {
  template: "modern",
  fullName: "",
  jobTitle: "",
  email: "",
  phone: "",
  location: "",
  website: "",
  summary: "",
  experience: [{ role: "", company: "", start: "", end: "", description: "" }],
  education: [{ degree: "", school: "", start: "", end: "" }],
  skills: "",
  languages: "",
  certifications: "",
  showReferees: false,
  referees: [{ name: "", role: "", contact: "" }],
};

const SAMPLE: CvData = {
  template: "modern",
  fullName: "Adaeze Chidinma Okafor",
  jobTitle: "Digital Marketing Specialist",
  email: "adaeze.okafor@example.com",
  phone: "0803 123 4567",
  location: "Lekki, Lagos, Nigeria",
  website: "linkedin.com/in/adaezeokafor",
  summary:
    "Results-driven digital marketer with 6+ years of experience growing Nigerian consumer brands online. I combine data-led campaign management with a deep understanding of local market behaviour, and I have managed combined ad budgets of over ₦150 million with measurable ROI.",
  experience: [
    {
      role: "Digital Marketing Lead",
      company: "Brightwave Consumer Brands Ltd, Lagos",
      start: "Jan 2022",
      end: "Present",
      description:
        "Lead a team of four running paid social, search and influencer campaigns across Nigeria and Ghana.\nGrew combined social audience from 80k to 620k in 18 months.\nCut cost-per-acquisition by 34% by rebuilding the campaign structure.",
    },
    {
      role: "Marketing Executive",
      company: "Kola Digital Agency, Lagos",
      start: "Mar 2019",
      end: "Dec 2021",
      description:
        "Managed digital campaigns for 12 SME clients in retail, food and fintech.\nIntroduced monthly analytics reporting adopted agency-wide.",
    },
  ],
  education: [
    { degree: "B.Sc. Marketing", school: "University of Lagos", start: "2014", end: "2018" },
    { degree: "Digital Marketing Specialisation", school: "Google / Coursera", start: "2019", end: "2019" },
  ],
  skills: "Meta Ads, Google Ads, SEO, Analytics, Copywriting, Influencer Marketing, Email Marketing",
  languages: "English (fluent), Igbo (native), Yoruba (conversational)",
  certifications: "Google Ads Certification, Meta Blueprint",
  showReferees: true,
  referees: [{ name: "Mrs. Funke Adeleke", role: "Marketing Director, Brightwave", contact: "funke.adeleke@example.com · 0802 000 1111" }],
};

const TEMPLATES: { id: CvTemplate; label: string; hint: string }[] = [
  { id: "modern", label: "Modern", hint: "Navy sidebar — tech, marketing, creative roles" },
  { id: "classic", label: "Classic", hint: "Centred header — banking, government, formal sectors" },
  { id: "compact", label: "Compact", hint: "Tight single column — early-career, one-page" },
];

function RepeaterCard({
  title,
  onRemove,
  children,
}: {
  title: string;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-bold text-navy-950">{title}</p>
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50"
          aria-label={`Remove ${title}`}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
        </button>
      </div>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

export default function CvBuilder() {
  const [data, setData] = useState<CvData>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // Load draft
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setData({ ...EMPTY, ...(JSON.parse(raw) as CvData) });
    } catch {
      // corrupted draft — start fresh
    }
  }, []);

  // Autosave
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setSaved(true);
      const t = setTimeout(() => setSaved(false), 1500);
      return () => clearTimeout(t);
    } catch {
      // storage full/unavailable
    }
  }, [data]);

  const set = <K extends keyof CvData>(key: K, value: CvData[K]) => setData((d) => ({ ...d, [key]: value }));

  async function downloadPdf() {
    if (!data.fullName.trim()) {
      setError("Enter at least your full name before exporting.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const doc = buildCvPdf(data);
      downloadBlob(pdfFileName("CV", data.fullName), docToBlob(doc));
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF generation failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const filled = data.fullName.trim().length > 0;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-navy-950">Template</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => set("template", t.id)}
                title={t.hint}
                aria-pressed={data.template === t.id}
                className={`rounded-xl border px-4 py-2.5 text-left text-sm transition ${
                  data.template === t.id
                    ? "border-blue-600 bg-blue-50 font-bold text-blue-700"
                    : "border-slate-200 bg-white text-slate-600 hover:border-blue-300"
                }`}
              >
                <span className="block font-bold">{t.label}</span>
                <span className="block text-[11px] font-medium text-slate-500">{t.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {saved && <span className="text-xs font-medium text-emerald-600" role="status">Saved ✓</span>}
          <Button type="button" variant="secondary" onClick={() => setData(SAMPLE)}>
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Load sample
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              if (confirm("Clear all CV data from this device?")) setData(EMPTY);
            }}
          >
            <Eraser className="h-4 w-4" aria-hidden="true" /> Clear
          </Button>
          <Button type="button" onClick={downloadPdf} disabled={!filled || busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
            Download PDF
          </Button>
        </div>
      </div>

      {error && <Note tone="error">{error}</Note>}

      <section className="space-y-4" aria-label="Personal details">
        <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">1 · Personal details</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required>
            <TextInput value={data.fullName} onChange={(e) => set("fullName", e.target.value)} placeholder="Adaeze Chidinma Okafor" />
          </Field>
          <Field label="Job title / headline">
            <TextInput value={data.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} placeholder="Digital Marketing Specialist" />
          </Field>
          <Field label="Email">
            <TextInput type="email" value={data.email} onChange={(e) => set("email", e.target.value)} placeholder="you@example.com" />
          </Field>
          <Field label="Phone">
            <TextInput value={data.phone} onChange={(e) => set("phone", e.target.value)} placeholder="0803 123 4567" />
          </Field>
          <Field label="Location">
            <TextInput value={data.location} onChange={(e) => set("location", e.target.value)} placeholder="Yaba, Lagos, Nigeria" />
          </Field>
          <Field label="LinkedIn / portfolio (optional)">
            <TextInput value={data.website} onChange={(e) => set("website", e.target.value)} placeholder="linkedin.com/in/username" />
          </Field>
        </div>
        <Field label="Professional summary" hint="3–5 sentences: who you are, your strongest skill, and a measurable achievement.">
          <TextArea value={data.summary} onChange={(e) => set("summary", e.target.value)} rows={4} />
        </Field>
      </section>

      <section className="space-y-4" aria-label="Work experience">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">2 · Work experience</h3>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              set("experience", [...data.experience, { role: "", company: "", start: "", end: "", description: "" }])
            }
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add experience
          </Button>
        </div>
        {data.experience.map((exp, i) => (
          <RepeaterCard
            key={i}
            title={exp.role ? `Experience ${i + 1}: ${exp.role}` : `Experience ${i + 1}`}
            onRemove={() => set("experience", data.experience.filter((_, j) => j !== i))}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Job title">
                <TextInput
                  value={exp.role}
                  onChange={(e) => set("experience", data.experience.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
                  placeholder="Marketing Executive"
                />
              </Field>
              <Field label="Company">
                <TextInput
                  value={exp.company}
                  onChange={(e) => set("experience", data.experience.map((x, j) => (j === i ? { ...x, company: e.target.value } : x)))}
                  placeholder="Acme Ltd, Lagos"
                />
              </Field>
              <Field label="Start (e.g. Jan 2021)">
                <TextInput
                  value={exp.start}
                  onChange={(e) => set("experience", data.experience.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))}
                />
              </Field>
              <Field label="End (or 'Present')">
                <TextInput
                  value={exp.end}
                  onChange={(e) => set("experience", data.experience.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))}
                />
              </Field>
            </div>
            <Field label="Achievements / responsibilities" hint="One achievement per line. Start with action verbs and add numbers where possible.">
              <TextArea
                value={exp.description}
                onChange={(e) => set("experience", data.experience.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))}
                rows={3}
              />
            </Field>
          </RepeaterCard>
        ))}
      </section>

      <section className="space-y-4" aria-label="Education">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">3 · Education</h3>
          <Button
            type="button"
            variant="secondary"
            onClick={() => set("education", [...data.education, { degree: "", school: "", start: "", end: "" }])}
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Add education
          </Button>
        </div>
        {data.education.map((ed, i) => (
          <RepeaterCard
            key={i}
            title={ed.degree ? `Education ${i + 1}: ${ed.degree}` : `Education ${i + 1}`}
            onRemove={() => set("education", data.education.filter((_, j) => j !== i))}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Qualification">
                <TextInput
                  value={ed.degree}
                  onChange={(e) => set("education", data.education.map((x, j) => (j === i ? { ...x, degree: e.target.value } : x)))}
                  placeholder="B.Sc. Computer Science"
                />
              </Field>
              <Field label="Institution">
                <TextInput
                  value={ed.school}
                  onChange={(e) => set("education", data.education.map((x, j) => (j === i ? { ...x, school: e.target.value } : x)))}
                  placeholder="University of Ibadan"
                />
              </Field>
              <Field label="Start year">
                <TextInput
                  value={ed.start}
                  onChange={(e) => set("education", data.education.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))}
                  placeholder="2016"
                />
              </Field>
              <Field label="End year">
                <TextInput
                  value={ed.end}
                  onChange={(e) => set("education", data.education.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))}
                  placeholder="2021"
                />
              </Field>
            </div>
          </RepeaterCard>
        ))}
      </section>

      <section className="space-y-4" aria-label="Skills and extra sections">
        <h3 className="text-sm font-bold tracking-wide text-slate-500 uppercase">4 · Skills & extras</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Skills" hint="Comma-separated">
            <TextInput value={data.skills} onChange={(e) => set("skills", e.target.value)} placeholder="Excel, Bookkeeping, Customer Service" />
          </Field>
          <Field label="Languages" hint="Comma-separated">
            <TextInput value={data.languages} onChange={(e) => set("languages", e.target.value)} placeholder="English (fluent), Pidgin, Yoruba" />
          </Field>
          <Field label="Certifications" hint="Comma-separated">
            <TextInput value={data.certifications} onChange={(e) => set("certifications", e.target.value)} placeholder="ICAN, Google Data Analytics" />
          </Field>
          <Field label="Show referees section?">
            <Select
              value={data.showReferees ? "yes" : "no"}
              onChange={(v) => set("showReferees", v === "yes")}
              aria-label="Show referees"
              options={[
                { value: "no", label: "No — 'Available on request'" },
                { value: "yes", label: "Yes — list referees" },
              ]}
            />
          </Field>
        </div>
        {data.showReferees &&
          data.referees.map((ref, i) => (
            <RepeaterCard
              key={i}
              title={`Referee ${i + 1}`}
              onRemove={() => set("referees", data.referees.filter((_, j) => j !== i))}
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Name">
                  <TextInput
                    value={ref.name}
                    onChange={(e) => set("referees", data.referees.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  />
                </Field>
                <Field label="Role / company">
                  <TextInput
                    value={ref.role}
                    onChange={(e) => set("referees", data.referees.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
                  />
                </Field>
                <Field label="Contact">
                  <TextInput
                    value={ref.contact}
                    onChange={(e) => set("referees", data.referees.map((x, j) => (j === i ? { ...x, contact: e.target.value } : x)))}
                  />
                </Field>
              </div>
            </RepeaterCard>
          ))}
      </section>

      <Note tone="info">
        Your CV draft autosaves in this browser only — nothing is uploaded. Use &ldquo;Load sample&rdquo; to see a fully
        filled example before entering your own details. In the PDF, phone numbers and prices use international text so
        they render correctly in every PDF reader.
      </Note>
    </div>
  );
}
