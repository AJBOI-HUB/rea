"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SiteConfig } from "@/lib/site";
import { AdminButton, AdminField, Toggle, SaveStatus, adminInputClass, useSaveState } from "./ui";

const CURRENCY_OPTIONS = ["NGN", "USD", "GBP", "EUR", "GHS", "ZAR"];

export default function SettingsForm({ config }: { config: SiteConfig }) {
  const router = useRouter();
  const { state, run } = useSaveState();
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    siteName: config.siteName,
    tagline: config.tagline,
    description: config.description,
    baseUrl: config.baseUrl,
    contactEmail: config.contactEmail,
    defaultCurrency: config.defaultCurrency,
    twitter: config.social.twitter,
    facebook: config.social.facebook,
    instagram: config.social.instagram,
    linkedin: config.social.linkedin,
  });
  const [analytics, setAnalytics] = useState(config.analytics);

  async function save() {
    setError("");
    await run(async () => {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteName: form.siteName,
          tagline: form.tagline,
          description: form.description,
          baseUrl: form.baseUrl,
          contactEmail: form.contactEmail,
          defaultCurrency: form.defaultCurrency,
          social: {
            twitter: form.twitter,
            facebook: form.facebook,
            instagram: form.instagram,
            linkedin: form.linkedin,
          },
          analytics,
        }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Save failed");
      }
      router.refresh();
    }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Save failed");
    });
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-navy-950">Site identity</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <AdminField label="Site name">
            <input value={form.siteName} onChange={(e) => setForm((f) => ({ ...f, siteName: e.target.value }))} className={adminInputClass} />
          </AdminField>
          <AdminField label="Tagline">
            <input value={form.tagline} onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))} className={adminInputClass} />
          </AdminField>
          <div className="sm:col-span-2">
            <AdminField label="Site description" hint="Used as the default meta description">
              <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={2} className={adminInputClass} />
            </AdminField>
          </div>
          <AdminField label="Base URL" hint="Canonical origin, e.g. https://ajtools.com.ng (no trailing slash)">
            <input value={form.baseUrl} onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))} className={adminInputClass} placeholder="https://…" />
          </AdminField>
          <AdminField label="Contact email">
            <input type="email" value={form.contactEmail} onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))} className={adminInputClass} />
          </AdminField>
          <AdminField label="Default currency" hint="Pre-selected in calculators">
            <select value={form.defaultCurrency} onChange={(e) => setForm((f) => ({ ...f, defaultCurrency: e.target.value }))} className={adminInputClass}>
              {CURRENCY_OPTIONS.map((code) => (
                <option key={code} value={code}>{code}</option>
              ))}
            </select>
          </AdminField>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-navy-950">Social profiles</h2>
        <p className="mt-1 text-sm text-slate-500">Empty profiles are simply not rendered in the footer.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <AdminField label="Twitter / X URL">
            <input value={form.twitter} onChange={(e) => setForm((f) => ({ ...f, twitter: e.target.value }))} className={adminInputClass} placeholder="https://x.com/…" />
          </AdminField>
          <AdminField label="Facebook URL">
            <input value={form.facebook} onChange={(e) => setForm((f) => ({ ...f, facebook: e.target.value }))} className={adminInputClass} />
          </AdminField>
          <AdminField label="Instagram URL">
            <input value={form.instagram} onChange={(e) => setForm((f) => ({ ...f, instagram: e.target.value }))} className={adminInputClass} />
          </AdminField>
          <AdminField label="LinkedIn URL">
            <input value={form.linkedin} onChange={(e) => setForm((f) => ({ ...f, linkedin: e.target.value }))} className={adminInputClass} />
          </AdminField>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-navy-950">Analytics integration</h2>
        <div className="mt-4">
          <Toggle checked={analytics.enabled} onChange={(v) => setAnalytics((a) => ({ ...a, enabled: v }))} label="Enable analytics" description="No script is loaded until this is on with real credentials." />
        </div>
        {analytics.enabled && (
          <div className="mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
            <AdminField label="Provider">
              <select value={analytics.provider} onChange={(e) => setAnalytics((a) => ({ ...a, provider: e.target.value as typeof analytics.provider }))} className={adminInputClass}>
                <option value="ga4">Google Analytics 4</option>
                <option value="plausible">Plausible</option>
                <option value="custom">Custom script</option>
              </select>
            </AdminField>
            {analytics.provider !== "custom" && (
              <AdminField label={analytics.provider === "ga4" ? "Measurement ID" : "Domain"} hint={analytics.provider === "ga4" ? "e.g. G-XXXXXXXXXX" : "e.g. ajtools.com.ng"}>
                <input value={analytics.id} onChange={(e) => setAnalytics((a) => ({ ...a, id: e.target.value }))} className={adminInputClass} />
              </AdminField>
            )}
            {analytics.provider === "custom" && (
              <div className="sm:col-span-2">
                <AdminField label="Custom script (JavaScript)" hint="Injected once per page — admin-only, use with care">
                  <textarea value={analytics.customScript} onChange={(e) => setAnalytics((a) => ({ ...a, customScript: e.target.value }))} rows={4} className={`${adminInputClass} font-mono text-xs`} />
                </AdminField>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <AdminButton onClick={save} disabled={state === "saving"}>
          Save settings
        </AdminButton>
        <SaveStatus state={state} />
        {error && <span className="text-xs font-semibold text-red-600">{error}</span>}
      </div>
    </div>
  );
}
