import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { adminExists, getAdminSession } from "@/lib/auth";
import { Logo } from "@/components/Header";
import { LogoutButton } from "@/components/admin/AdminForms";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin dashboard",
  robots: { index: false, follow: false },
};

const NAV = [
  { href: "/admin", label: "Overview", icon: "📊" },
  { href: "/admin/tools", label: "Tools", icon: "🧰" },
  { href: "/admin/categories", label: "Categories", icon: "🗂️" },
  { href: "/admin/messages", label: "Messages", icon: "✉️" },
  { href: "/admin/seo", label: "SEO", icon: "🔍" },
  { href: "/admin/ads", label: "Ads", icon: "📣" },
  { href: "/admin/settings", label: "Settings", icon: "⚙️" },
];

export default async function AdminDashLayout({ children }: { children: React.ReactNode }) {
  // Server-side authorization for every admin page
  if (!(await adminExists())) redirect("/admin/setup");
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  return (
    <div className="flex min-h-screen bg-slate-100">
      <aside className="flex w-60 shrink-0 flex-col justify-between bg-navy-950 p-5 text-white max-lg:hidden">
        <div>
          <div className="mb-8">
            <Logo siteName="AJTOOLS Nigeria" inverted />
          </div>
          <nav className="space-y-1" aria-label="Admin navigation">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <span aria-hidden="true">{item.icon}</span>
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="space-y-3 border-t border-white/10 pt-4">
          <p className="px-1 text-xs text-slate-400">
            Signed in as <strong className="text-slate-200">{session}</strong>
          </p>
          <Link href="/" className="block rounded-lg px-1 text-xs font-medium text-blue-300 hover:text-blue-200">
            ← View public site
          </Link>
          <LogoutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-3 lg:px-8">
          <div className="flex items-center gap-3 lg:hidden">
            <Logo siteName="AJTOOLS" />
          </div>
          <p className="hidden text-sm font-semibold text-slate-500 lg:block">Admin dashboard</p>
          <nav className="flex flex-wrap gap-1 lg:hidden" aria-label="Admin navigation">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                {item.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="min-w-0 flex-1 p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
