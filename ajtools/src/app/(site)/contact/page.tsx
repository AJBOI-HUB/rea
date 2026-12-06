import { Clock, Mail, MessageSquareText } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import ContactForm from "@/components/ContactForm";
import { buildPageMetadata } from "@/lib/seo";
import { getSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "contact", config, path: "/contact" });
}

export default async function ContactPage() {
  const config = await getSiteConfig();
  return (
    <>
      <PageHeader
        eyebrow="Contact us"
        title="Get in touch"
        intro="Questions, feedback, tool suggestions or partnership enquiries — we read everything."
      />
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-bold text-navy-950">Send us a message</h2>
          <p className="mt-1.5 mb-7 text-sm text-slate-500">
            Fill the form below — messages go straight to our inbox and are handled by a human.
          </p>
          <ContactForm />
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <Mail className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-navy-950">Email us directly</h2>
            <a href={`mailto:${config.contactEmail}`} className="mt-1 block text-sm font-medium text-blue-600 hover:text-blue-700">
              {config.contactEmail}
            </a>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <Clock className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-navy-950">Response time</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              We typically respond within 2 working days, Monday to Friday.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
            <MessageSquareText className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <h2 className="mt-3 font-bold text-navy-950">Before you write</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Many questions are already answered on the <a href="/faq" className="font-medium text-blue-600 hover:text-blue-700">FAQ page</a> and
              on each tool&rsquo;s page under &ldquo;FAQs&rdquo;.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
