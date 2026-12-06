import { getSiteConfig } from "@/lib/site";
import SettingsForm from "@/components/admin/SettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const config = await getSiteConfig();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-950">Site settings</h1>
        <p className="mt-1 text-sm text-slate-500">Identity, contact details, social profiles and analytics.</p>
      </div>
      <SettingsForm config={config} />
    </div>
  );
}
