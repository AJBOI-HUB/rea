"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AdsConfig, AdSlotConfig, AdPlacement } from "@/lib/site";
import { AdminButton, AdminField, Toggle, SaveStatus, adminInputClass, useSaveState } from "./ui";

const SLOTS: { key: AdPlacement; label: string; description: string }[] = [
  { key: "header", label: "Header / banner", description: "Below the site header on every page." },
  { key: "inContent", label: "In-content", description: "Between a tool and its instructions on tool pages." },
  { key: "sidebar", label: "Sidebar", description: "Desktop sidebar of tool pages (sticky)." },
  { key: "footer", label: "Footer", description: "Above the footer on every page." },
];

export default function AdsForm({ ads }: { ads: AdsConfig }) {
  const router = useRouter();
  const { state, run } = useSaveState();
  const [error, setError] = useState("");
  const [enabled, setEnabled] = useState(ads.enabled);
  const [slots, setSlots] = useState<Record<AdPlacement, AdSlotConfig>>(ads.slots);

  function updateSlot(key: AdPlacement, patch: Partial<AdSlotConfig>) {
    setSlots((s) => ({ ...s, [key]: { ...s[key], ...patch } }));
  }

  async function save() {
    setError("");
    await run(async () => {
      const response = await fetch("/api/admin/ads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled, slots }),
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
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-relaxed text-amber-900">
        <strong className="font-bold">Honest advertising policy.</strong> Nothing is rendered in ad slots until you
        enter real network credentials after approval. The platform never fakes publisher IDs or shows placeholder
        &ldquo;ads&rdquo;. Containers are reserved with fixed heights only when active, so they never shift content or
        hurt Core Web Vitals.
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <Toggle
          checked={enabled}
          onChange={setEnabled}
          label="Enable advertising globally"
          description="Master switch — when off, no ad markup is rendered anywhere."
        />
      </div>

      {SLOTS.map((slot) => (
        <div key={slot.key} className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-bold text-navy-950">{slot.label}</h2>
              <p className="mt-0.5 text-sm text-slate-500">{slot.description}</p>
            </div>
            <Toggle
              checked={slots[slot.key].enabled}
              onChange={(v) => updateSlot(slot.key, { enabled: v })}
              label={`${slot.label} active`}
            />
          </div>

          {slots[slot.key].enabled && (
            <div className="mt-5 space-y-4 border-t border-slate-100 pt-5">
              <AdminField label="Provider">
                <select
                  value={slots[slot.key].provider}
                  onChange={(e) => updateSlot(slot.key, { provider: e.target.value as AdSlotConfig["provider"] })}
                  className={`${adminInputClass} max-w-xs`}
                >
                  <option value="adsense">Google AdSense</option>
                  <option value="custom">Custom HTML snippet</option>
                </select>
              </AdminField>
              {slots[slot.key].provider === "adsense" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <AdminField label="AdSense client ID" hint="From your AdSense account, e.g. ca-pub-XXXXXXXXXXXXXXXX">
                    <input
                      value={slots[slot.key].clientId}
                      onChange={(e) => updateSlot(slot.key, { clientId: e.target.value })}
                      className={adminInputClass}
                      placeholder="ca-pub-…"
                    />
                  </AdminField>
                  <AdminField label="Ad unit slot ID" hint="The data-ad-slot value of your ad unit">
                    <input
                      value={slots[slot.key].slotId}
                      onChange={(e) => updateSlot(slot.key, { slotId: e.target.value })}
                      className={adminInputClass}
                      placeholder="1234567890"
                    />
                  </AdminField>
                </div>
              ) : (
                <AdminField label="Custom HTML snippet" hint="Trusted admin-only markup (e.g. an affiliate banner or another network's tag)">
                  <textarea
                    value={slots[slot.key].html}
                    onChange={(e) => updateSlot(slot.key, { html: e.target.value })}
                    className={`${adminInputClass} font-mono text-xs`}
                    rows={4}
                  />
                </AdminField>
              )}
            </div>
          )}
        </div>
      ))}

      <div className="flex items-center gap-3">
        <AdminButton onClick={save} disabled={state === "saving"}>
          Save ad configuration
        </AdminButton>
        <SaveStatus state={state} />
        {error && <span className="text-xs font-semibold text-red-600">{error}</span>}
      </div>
    </div>
  );
}
