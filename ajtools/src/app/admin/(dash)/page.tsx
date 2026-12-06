import Link from "next/link";
import { getAdminCategories, getAdminTools } from "@/lib/tools";
import { readJson } from "@/lib/store";
import type { ContactMessage } from "@/app/api/contact/route";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const [tools, categories, messages] = await Promise.all([
    getAdminTools(),
    getAdminCategories(),
    readJson<ContactMessage[]>("messages.json", []),
  ]);

  const enabled = tools.filter((t) => t.enabled).length;
  const featured = tools.filter((t) => t.featured).length;
  const totalViews = tools.reduce((sum, t) => sum + t.views, 0);
  const unread = messages.filter((m) => !m.read).length;
  const topTools = [...tools].sort((a, b) => b.views - a.views).slice(0, 5);

  const stats = [
    { label: "Total tools", value: tools.length, sub: `${enabled} enabled · ${tools.length - enabled} disabled` },
    { label: "Featured on homepage", value: featured, sub: "Managed under Tools" },
    { label: "Total tool views", value: totalViews.toLocaleString("en-NG"), sub: "Counted per browser session" },
    { label: "Contact messages", value: messages.length, sub: `${unread} unread` },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-950">Overview</h1>
        <p className="mt-1 text-sm text-slate-500">Everything on AJTOOLS at a glance.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{stat.label}</p>
            <p className="mt-1.5 text-3xl font-extrabold tabular-nums text-navy-950">{stat.value}</p>
            <p className="mt-1 text-xs text-slate-400">{stat.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-navy-950">Most viewed tools</h2>
            <Link href="/admin/tools" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
              Manage →
            </Link>
          </div>
          {topTools.every((t) => t.views === 0) ? (
            <p className="mt-3 text-sm text-slate-500">No views recorded yet — data appears as visitors use the tools.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {topTools.map((tool) => (
                <li key={tool.slug} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-slate-700">{tool.name}</span>
                  <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 tabular-nums">
                    {tool.views.toLocaleString("en-NG")} views
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-navy-950">Recent messages</h2>
            <Link href="/admin/messages" className="text-sm font-semibold text-blue-600 hover:text-blue-700">
              Inbox →
            </Link>
          </div>
          {messages.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No contact messages yet.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {messages.slice(0, 5).map((message) => (
                <li key={message.id} className="flex items-start gap-3 text-sm">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${message.read ? "bg-slate-300" : "bg-blue-600"}`} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-navy-950">{message.subject}</span>
                    <span className="block text-xs text-slate-400">
                      {message.name} · {new Date(message.createdAt).toLocaleDateString("en-NG")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-navy-950">Categories</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((category) => (
            <span key={category.slug} className="rounded-full bg-slate-100 px-3.5 py-1.5 text-sm font-medium text-slate-700">
              {category.name} <span className="text-slate-400">· {category.toolCount}</span>
            </span>
          ))}
        </div>
        <Link href="/admin/categories" className="mt-4 inline-block text-sm font-semibold text-blue-600 hover:text-blue-700">
          Manage categories →
        </Link>
      </div>
    </div>
  );
}
