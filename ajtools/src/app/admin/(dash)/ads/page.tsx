import { getSiteConfig } from "@/lib/site";
import AdsForm from "@/components/admin/AdsForm";

export const dynamic = "force-dynamic";

export default async function AdminAdsPage() {
  const config = await getSiteConfig();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-950">Advertising</h1>
        <p className="mt-1 text-sm text-slate-500">Configure real ad network credentials once approved. Nothing renders until you do.</p>
      </div>
      <AdsForm ads={config.ads} />
    </div>
  );
}
