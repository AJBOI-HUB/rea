"use client";

import { useState } from "react";
import { Download, Sparkles } from "lucide-react";
import { Button, Field, TextInput, TextArea, Select, CopyButton, Note } from "./ui";
import { downloadBlob } from "@/lib/client";

interface BioInputs {
  name: string;
  role: string;
  company: string;
  years: string;
  skills: string;
  achievement: string;
  tone: "formal" | "friendly";
  person: "first" | "third";
}

const EMPTY: BioInputs = {
  name: "",
  role: "",
  company: "",
  years: "",
  skills: "",
  achievement: "",
  tone: "formal",
  person: "third",
};

function generateBios(inputs: BioInputs): { title: string; text: string }[] {
  const name = inputs.name.trim() || "Your Name";
  const role = inputs.role.trim() || "professional";
  const company = inputs.company.trim();
  const years = inputs.years.trim();
  const skills = inputs.skills
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const achievement = inputs.achievement.trim();
  const skillPhrase =
    skills.length > 1
      ? `${skills.slice(0, -1).join(", ")} and ${skills[skills.length - 1]}`
      : skills[0] || "their work";
  const yearsPhrase = years ? `${years} years of ` : "";

  const third = inputs.person === "third";
  const formal = inputs.tone === "formal";
  const s = (first: string, thirdForm: string) => (third ? thirdForm : first);
  const possessive = third ? `${name}'s` : "my";
  const subject = third ? name : "I";

  const firstName = name.split(" ")[0];

  const long = formal
    ? third
      ? `${name} is a ${role}${company ? ` at ${company}` : ""} with ${yearsPhrase}hands-on experience in ${skillPhrase}. ${
          achievement
            ? `${possessive} work includes ${achievement}${achievement.endsWith(".") ? "" : "."} `
            : ""
        }${name} brings a practical, results-first approach to every engagement and is known for turning complex problems into clear, deliverable outcomes. ${name} is currently open to collaborations and opportunities that reward craft and accountability.`
      : `I am a ${role}${company ? ` at ${company}` : ""} with ${yearsPhrase}hands-on experience in ${skillPhrase}. ${
          achievement ? `My work includes ${achievement}${achievement.endsWith(".") ? "" : "."} ` : ""
        }I bring a practical, results-first approach to every engagement, and I am known for turning complex problems into clear, deliverable outcomes. I am currently open to collaborations and opportunities that reward craft and accountability.`
    : third
      ? `${name} is a ${role}${company ? ` at ${company}` : ""} who genuinely enjoys the work. With ${yearsPhrase}experience across ${skillPhrase}, ${
          achievement ? `${firstName} is proudest of ${achievement}${achievement.endsWith(".") ? "" : "."} ` : ""
        }Off the clock, you will find ${firstName} learning something new — usually something that makes the job easier.`
      : `I'm a ${role}${company ? ` at ${company}` : ""} who genuinely enjoys the work. With ${yearsPhrase}experience across ${skillPhrase}, ${
          achievement ? `I'm proudest of ${achievement}${achievement.endsWith(".") ? "" : "."} ` : ""
        }Off the clock you'll find me learning something new — usually something that makes the job easier.`;

  const medium = formal
    ? third
      ? `${name} is a ${role}${company ? ` at ${company}` : ""} specialising in ${skillPhrase}. With ${yearsPhrase}experience, ${possessive} focus is on delivering measurable results${achievement ? ` — most recently, ${achievement.toLowerCase().replace(/\.$/, "")}` : ""}.`
      : `I'm a ${role}${company ? ` at ${company}` : ""} specialising in ${skillPhrase}. With ${yearsPhrase}experience, my focus is on delivering measurable results${achievement ? ` — most recently, ${achievement.toLowerCase().replace(/\.$/, "")}` : ""}.`
    : third
      ? `${name} does ${role}${company ? ` at ${company}` : ""} — and does it well. ${yearsPhrase ? `${years} years in, ` : ""}${s("I've", `${name.split(" ")[0]} has`)} built a reputation around ${skillPhrase}${achievement ? `, including ${achievement.toLowerCase().replace(/\.$/, "")}` : ""}.`
      : `I do ${role}${company ? ` at ${company}` : ""} — and do it well. ${years ? `${years} years in, ` : ""}I've built a reputation around ${skillPhrase}${achievement ? `, including ${achievement.toLowerCase().replace(/\.$/, "")}` : ""}.`;

  const short = third
    ? `${name} — ${role}${company ? `, ${company}` : ""}. ${skillPhrase.charAt(0).toUpperCase() + skillPhrase.slice(1)}.${achievement ? ` Recent highlight: ${achievement.replace(/\.$/, "")}.` : ""}`
    : `${role.charAt(0).toUpperCase() + role.slice(1)}${company ? ` at ${company}` : ""}. ${skillPhrase.charAt(0).toUpperCase() + skillPhrase.slice(1)}.${achievement ? ` Recent highlight: ${achievement.replace(/\.$/, "")}.` : ""}`;

  void subject;
  return [
    { title: "Long bio — company pages, speaker profiles", text: long },
    { title: "Medium bio — LinkedIn 'About', proposals", text: medium },
    { title: "Short bio — social handles, intros", text: short },
  ];
}

export default function BioGenerator() {
  const [inputs, setInputs] = useState<BioInputs>(EMPTY);
  const [bios, setBios] = useState<{ title: string; text: string }[] | null>(null);
  const [error, setError] = useState("");

  const set = <K extends keyof BioInputs>(key: K, value: BioInputs[K]) => setInputs((d) => ({ ...d, [key]: value }));

  function generate() {
    if (!inputs.name.trim()) {
      setError("Enter your name — the bio needs it.");
      setBios(null);
      return;
    }
    setError("");
    setBios(generateBios(inputs));
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required>
          <TextInput value={inputs.name} onChange={(e) => set("name", e.target.value)} placeholder="Amina Yusuf" />
        </Field>
        <Field label="Current role / title">
          <TextInput value={inputs.role} onChange={(e) => set("role", e.target.value)} placeholder="Operations Manager" />
        </Field>
        <Field label="Company / organisation (optional)">
          <TextInput value={inputs.company} onChange={(e) => set("company", e.target.value)} placeholder="Sahara Logistics Ltd" />
        </Field>
        <Field label="Years of experience">
          <TextInput inputMode="numeric" value={inputs.years} onChange={(e) => set("years", e.target.value)} placeholder="6" />
        </Field>
        <Field label="Key skills" hint="Comma-separated, up to 4 works best">
          <TextInput value={inputs.skills} onChange={(e) => set("skills", e.target.value)} placeholder="Supply chain, Team leadership, Negotiation" />
        </Field>
        <Field label="Proudest achievement (optional)">
          <TextInput value={inputs.achievement} onChange={(e) => set("achievement", e.target.value)} placeholder="cut delivery times by 30% across 3 states" />
        </Field>
        <Field label="Tone">
          <Select
            value={inputs.tone}
            onChange={(v) => set("tone", v as BioInputs["tone"])}
            aria-label="Tone"
            options={[
              { value: "formal", label: "Formal" },
              { value: "friendly", label: "Friendly" },
            ]}
          />
        </Field>
        <Field label="Point of view">
          <Select
            value={inputs.person}
            onChange={(v) => set("person", v as BioInputs["person"])}
            aria-label="Point of view"
            options={[
              { value: "third", label: "Third person ('Amina is…')" },
              { value: "first", label: "First person ('I am…')" },
            ]}
          />
        </Field>
      </div>

      {error && <Note tone="error">{error}</Note>}

      <Button type="button" onClick={generate}>
        <Sparkles className="h-4 w-4" aria-hidden="true" /> Generate bios
      </Button>

      {bios && (
        <div className="space-y-4">
          {bios.map((bio, i) => (
            <div key={i} className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[13px] font-bold text-navy-950">{bio.title}</p>
                <CopyButton text={bio.text} label="Copy" />
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{bio.text}</p>
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              downloadBlob("professional-bios.txt", new Blob([bios.map((b) => `${b.title}\n\n${b.text}\n\n${"—".repeat(40)}\n\n`).join("")], { type: "text/plain" }))
            }
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Download all (.txt)
          </Button>
          <Note tone="info">
            Everything is generated on your device from the details you entered. Edit the wording until it sounds like
            you — these are strong drafts, not final copies.
          </Note>
        </div>
      )}
    </div>
  );
}
