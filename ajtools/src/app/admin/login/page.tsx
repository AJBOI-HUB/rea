import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminExists, getAdminSession } from "@/lib/auth";
import { Logo } from "@/components/Header";
import { AdminLoginForm } from "@/components/admin/AdminForms";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  if (!(await adminExists())) redirect("/admin/setup");
  if (await getAdminSession()) redirect("/admin");

  return (
    <main className="hero-bg flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <Logo siteName="AJTOOLS Nigeria" />
          <h1 className="text-xl font-extrabold text-navy-950">Administrator sign in</h1>
          <p className="text-sm text-slate-500">Restricted area — authorised staff only.</p>
        </div>
        <AdminLoginForm />
      </div>
    </main>
  );
}
