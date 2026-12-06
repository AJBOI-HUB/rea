import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminExists, ensureAdminFromEnv } from "@/lib/auth";
import { Logo } from "@/components/Header";
import { AdminSetupForm } from "@/components/admin/AdminForms";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin setup",
  robots: { index: false, follow: false },
};

export default async function AdminSetupPage() {
  await ensureAdminFromEnv();
  if (await adminExists()) redirect("/admin/login");

  return (
    <main className="hero-bg flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <Logo siteName="AJTOOLS Nigeria" />
          <h1 className="text-xl font-extrabold text-navy-950">Create the administrator account</h1>
          <p className="text-sm text-slate-500">
            One-time setup. This account manages tools, content, ads and site settings.
          </p>
        </div>
        <AdminSetupForm />
      </div>
    </main>
  );
}
