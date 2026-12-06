import { jsPDF } from "jspdf";
import { COLORS, type RGB } from "./common";

export type CvTemplate = "modern" | "classic" | "compact";

export interface CvExperience {
  role: string;
  company: string;
  start: string;
  end: string;
  description: string;
}

export interface CvEducation {
  degree: string;
  school: string;
  start: string;
  end: string;
}

export interface CvReferee {
  name: string;
  role: string;
  contact: string;
}

export interface CvData {
  template: CvTemplate;
  fullName: string;
  jobTitle: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  experience: CvExperience[];
  education: CvEducation[];
  skills: string;
  languages: string;
  certifications: string;
  showReferees: boolean;
  referees: CvReferee[];
}

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 18;

function contactLine(data: CvData): string {
  return [data.email, data.phone, data.location, data.website].filter((v) => v && v.trim()).join("  •  ");
}

function ensureSpace(doc: jsPDF, y: number, needed: number, bottom = PAGE_H - MARGIN): number {
  if (y + needed > bottom) {
    doc.addPage();
    return MARGIN;
  }
  return y;
}

export function buildCvPdf(data: CvData): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  if (data.template === "modern") buildModern(doc, data);
  else if (data.template === "compact") buildCompact(doc, data);
  else buildClassic(doc, data);
  return doc;
}

// -------------------------------------------------------------- MODERN
function drawModernSidebar(doc: jsPDF, data: CvData, page: number): void {
  const sidebarW = 72;
  doc.setFillColor(...COLORS.navy);
  doc.rect(0, 0, sidebarW, PAGE_H, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  const nameLines = doc.splitTextToSize(data.fullName || "Your Name", sidebarW - 14) as string[];
  doc.text(nameLines, 12, 24);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(147, 197, 253);
  doc.text(data.jobTitle || "", 12, 24 + nameLines.length * 7 + 4);

  let y = 46;
  const section = (title: string) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(96, 165, 250);
    doc.text(title.toUpperCase(), 12, y);
    doc.setDrawColor(59, 130, 246);
    doc.setLineWidth(0.5);
    doc.line(12, y + 1.8, 12 + 12, y + 1.8);
    y += 8;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(226, 232, 240);
  };

  const items = (list: string[], bullet = "• ") => {
    for (const item of list) {
      const lines = doc.splitTextToSize(bullet + item, sidebarW - 24) as string[];
      if (y + lines.length * 4.6 > PAGE_H - 16) break;
      doc.text(lines, 12, y);
      y += lines.length * 4.6 + 1.6;
    }
  };

  section("Contact");
  items([data.email, data.phone, data.location, data.website].filter((v) => v?.trim()));

  const skills = data.skills.split(",").map((s) => s.trim()).filter(Boolean);
  if (skills.length) {
    y = Math.max(y + 4, 0);
    section("Skills");
    items(skills);
  }

  const languages = data.languages.split(",").map((s) => s.trim()).filter(Boolean);
  if (languages.length) {
    y += 2;
    section("Languages");
    items(languages);
  }

  if (data.showReferees && data.referees.some((r) => r.name.trim())) {
    y += 2;
    section("Referees");
    for (const ref of data.referees) {
      if (!ref.name.trim()) continue;
      if (y + 12 > PAGE_H - 16) break;
      doc.setFont("helvetica", "bold");
      doc.text(ref.name, 12, y);
      doc.setFont("helvetica", "normal");
      doc.text(doc.splitTextToSize(`${ref.role}\n${ref.contact}`, sidebarW - 24) as string[], 12, y + 4.4);
      y += 15;
    }
  }
  void page;
}

function buildModern(doc: jsPDF, data: CvData): void {
  drawModernSidebar(doc, data, 1);
  let y = MARGIN + 6;
  const left = 82;
  const width = PAGE_W - left - MARGIN;

  const heading = (title: string) => {
    y = ensureSpace(doc, y, 14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.navy);
    doc.text(title.toUpperCase(), left, y);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.line(left, y + 1.6, left + width, y + 1.6);
    y += 9;
  };

  const paragraph = (text: string, size = 9.8, color: RGB = [51, 65, 85]) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, width) as string[];
    for (const line of lines) {
      y = ensureSpace(doc, y, 5);
      doc.text(line, left, y);
      y += 4.8;
    }
    y += 2;
  };

  if (data.summary.trim()) {
    heading("Profile");
    paragraph(data.summary.trim());
  }

  if (data.experience.some((e) => e.role.trim() || e.company.trim())) {
    heading("Work Experience");
    for (const exp of data.experience) {
      if (!exp.role.trim() && !exp.company.trim()) continue;
      y = ensureSpace(doc, y, 18);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(exp.role || "Role", left, y);
      const dates = [exp.start, exp.end].filter((d) => d?.trim()).join(" — ");
      if (dates) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(148, 163, 184);
        doc.text(dates, PAGE_W - MARGIN, y, { align: "right" });
      }
      y += 5.4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(...COLORS.blue);
      doc.text(exp.company, left, y);
      y += 5.6;
      if (exp.description.trim()) paragraph(exp.description.trim());
      y += 2;
    }
  }

  if (data.education.some((e) => e.degree.trim() || e.school.trim())) {
    heading("Education");
    for (const ed of data.education) {
      if (!ed.degree.trim() && !ed.school.trim()) continue;
      y = ensureSpace(doc, y, 14);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(ed.degree || "Qualification", left, y);
      const dates = [ed.start, ed.end].filter((d) => d?.trim()).join(" — ");
      if (dates) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(148, 163, 184);
        doc.text(dates, PAGE_W - MARGIN, y, { align: "right" });
      }
      y += 5.4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(ed.school, left, y);
      y += 8;
    }
  }

  const certifications = data.certifications.split(",").map((s) => s.trim()).filter(Boolean);
  if (certifications.length) {
    heading("Certifications");
    paragraph(certifications.join(" • "));
  }
}

// -------------------------------------------------------------- CLASSIC
function buildClassic(doc: jsPDF, data: CvData): void {
  let y = MARGIN + 8;
  const width = PAGE_W - MARGIN * 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.navy);
  doc.text((data.fullName || "Your Name").toUpperCase(), PAGE_W / 2, y, { align: "center" });
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11.5);
  doc.setTextColor(...COLORS.blue);
  doc.text(data.jobTitle || "", PAGE_W / 2, y, { align: "center" });
  y += 6.5;
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(contactLine(data), PAGE_W / 2, y, { align: "center" });
  y += 9;

  const heading = (title: string) => {
    y = ensureSpace(doc, y, 14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...COLORS.navy);
    doc.text(title.toUpperCase(), MARGIN, y);
    doc.setDrawColor(...COLORS.navy);
    doc.setLineWidth(0.6);
    doc.line(MARGIN, y + 1.6, MARGIN + width, y + 1.6);
    y += 9;
  };

  const paragraph = (text: string, size = 10) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(text, width) as string[];
    for (const line of lines) {
      y = ensureSpace(doc, y, 5);
      doc.text(line, MARGIN, y);
      y += 4.9;
    }
    y += 2;
  };

  if (data.summary.trim()) {
    heading("Professional Summary");
    paragraph(data.summary.trim());
  }

  if (data.experience.some((e) => e.role.trim() || e.company.trim())) {
    heading("Work Experience");
    for (const exp of data.experience) {
      if (!exp.role.trim() && !exp.company.trim()) continue;
      y = ensureSpace(doc, y, 16);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(exp.role || "Role", MARGIN, y);
      y += 5.2;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(...COLORS.blue);
      const dates = [exp.start, exp.end].filter((d) => d?.trim()).join(" — ");
      doc.text([exp.company, dates].filter(Boolean).join("  |  "), MARGIN, y);
      y += 5.4;
      if (exp.description.trim()) paragraph(exp.description.trim());
      y += 1.5;
    }
  }

  if (data.education.some((e) => e.degree.trim() || e.school.trim())) {
    heading("Education");
    for (const ed of data.education) {
      if (!ed.degree.trim() && !ed.school.trim()) continue;
      y = ensureSpace(doc, y, 12);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(ed.degree || "Qualification", MARGIN, y);
      y += 5;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      const dates = [ed.start, ed.end].filter((d) => d?.trim()).join(" — ");
      doc.text([ed.school, dates].filter(Boolean).join("  |  "), MARGIN, y);
      y += 7;
    }
  }

  const skills = data.skills.split(",").map((s) => s.trim()).filter(Boolean);
  if (skills.length) {
    heading("Skills");
    paragraph(skills.join("  •  "));
  }

  const languages = data.languages.split(",").map((s) => s.trim()).filter(Boolean);
  if (languages.length) {
    heading("Languages");
    paragraph(languages.join("  •  "));
  }

  const certifications = data.certifications.split(",").map((s) => s.trim()).filter(Boolean);
  if (certifications.length) {
    heading("Certifications");
    paragraph(certifications.join("  •  "));
  }

  if (data.showReferees && data.referees.some((r) => r.name.trim())) {
    heading("Referees");
    for (const ref of data.referees) {
      if (!ref.name.trim()) continue;
      y = ensureSpace(doc, y, 14);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(ref.name, MARGIN, y);
      y += 4.6;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text([ref.role, ref.contact].filter((v) => v?.trim()).join("  |  "), MARGIN, y);
      y += 6.5;
    }
  }
}

// -------------------------------------------------------------- COMPACT
function buildCompact(doc: jsPDF, data: CvData): void {
  let y = MARGIN;
  const width = PAGE_W - MARGIN * 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(data.fullName || "Your Name", MARGIN, y);
  y += 6.4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  const contact = contactLine(data);
  const contactLines = doc.splitTextToSize(contact, width) as string[];
  doc.text(contactLines, MARGIN, y);
  y += contactLines.length * 4.4 + 3;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y, MARGIN + width, y);
  y += 7;

  const heading = (title: string) => {
    y = ensureSpace(doc, y, 10);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.blue);
    doc.text(title.toUpperCase(), MARGIN, y);
    y += 6;
  };

  const paragraph = (text: string, size = 9.5) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(text, width) as string[];
    for (const line of lines) {
      y = ensureSpace(doc, y, 4.5);
      doc.text(line, MARGIN, y);
      y += 4.4;
    }
    y += 1.6;
  };

  if (data.summary.trim()) {
    heading("Summary");
    paragraph(data.summary.trim());
  }

  if (data.experience.some((e) => e.role.trim() || e.company.trim())) {
    heading("Experience");
    for (const exp of data.experience) {
      if (!exp.role.trim() && !exp.company.trim()) continue;
      y = ensureSpace(doc, y, 12);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      const dates = [exp.start, exp.end].filter((d) => d?.trim()).join(" — ");
      doc.text(`${exp.role || "Role"} — ${exp.company}${dates ? ` (${dates})` : ""}`, MARGIN, y);
      y += 5;
      if (exp.description.trim()) paragraph(exp.description.trim());
    }
  }

  if (data.education.some((e) => e.degree.trim() || e.school.trim())) {
    heading("Education");
    for (const ed of data.education) {
      if (!ed.degree.trim() && !ed.school.trim()) continue;
      y = ensureSpace(doc, y, 10);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      const dates = [ed.start, ed.end].filter((d) => d?.trim()).join(" — ");
      doc.text(`${ed.degree || "Qualification"} — ${ed.school}${dates ? ` (${dates})` : ""}`, MARGIN, y);
      y += 5.4;
    }
  }

  const skills = data.skills.split(",").map((s) => s.trim()).filter(Boolean);
  const languages = data.languages.split(",").map((s) => s.trim()).filter(Boolean);
  const certifications = data.certifications.split(",").map((s) => s.trim()).filter(Boolean);
  if (skills.length) {
    heading("Skills");
    paragraph(skills.join(" • "));
  }
  if (languages.length) {
    heading("Languages");
    paragraph(languages.join(" • "));
  }
  if (certifications.length) {
    heading("Certifications");
    paragraph(certifications.join(" • "));
  }
}
