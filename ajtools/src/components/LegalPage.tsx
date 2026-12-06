import PageHeader from "@/components/PageHeader";

export default function LegalPage({
  eyebrow,
  title,
  intro,
  updated,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} intro={intro} />
      <div className="container-page max-w-3xl py-12">
        <p className="mb-8 text-xs font-medium tracking-wide text-slate-400 uppercase">Last updated: {updated}</p>
        <div className="prose prose-slate prose-sm prose-headings:font-bold prose-headings:text-navy-950 prose-p:leading-relaxed prose-li:leading-relaxed">
          {children}
        </div>
      </div>
    </>
  );
}
