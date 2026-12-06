"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { Button, inputClass, Note } from "@/components/tools/ui";

type Status = "idle" | "sending" | "sent" | "error";

export default function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    setError("");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          subject: data.get("subject"),
          message: data.get("message"),
          website: data.get("website"), // honeypot
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Something went wrong. Please try again.");
      }
      setStatus("sent");
      form.reset();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  if (status === "sent") {
    return (
      <Note tone="success">
        <span className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>
            <strong className="font-semibold">Message received — thank you!</strong>
            <br />
            We read every message and typically respond within 2 working days.
          </span>
        </span>
      </Note>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate={false}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="contact-name" className="block text-[13px] font-semibold text-navy-950">
            Your name<span className="ml-0.5 text-blue-600" aria-hidden="true">*</span>
          </label>
          <input id="contact-name" name="name" type="text" required maxLength={100} autoComplete="name" className={inputClass} placeholder="Adaeze Okafor" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="contact-email" className="block text-[13px] font-semibold text-navy-950">
            Email address<span className="ml-0.5 text-blue-600" aria-hidden="true">*</span>
          </label>
          <input id="contact-email" name="email" type="email" required maxLength={200} autoComplete="email" className={inputClass} placeholder="you@example.com" />
        </div>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="contact-subject" className="block text-[13px] font-semibold text-navy-950">
          Subject<span className="ml-0.5 text-blue-600" aria-hidden="true">*</span>
        </label>
        <input id="contact-subject" name="subject" type="text" required maxLength={150} className={inputClass} placeholder="Suggestion: receipt generator improvement" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="contact-message" className="block text-[13px] font-semibold text-navy-950">
          Message<span className="ml-0.5 text-blue-600" aria-hidden="true">*</span>
        </label>
        <textarea id="contact-message" name="message" required minLength={10} maxLength={5000} rows={6} className={inputClass} placeholder="Tell us what you need — the more detail, the better." />
      </div>

      {/* Honeypot — invisible to humans, catches naive bots */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {status === "error" && <Note tone="error">{error}</Note>}

      <Button type="submit" disabled={status === "sending"} className="w-full sm:w-auto">
        {status === "sending" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
        {status === "sending" ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}
