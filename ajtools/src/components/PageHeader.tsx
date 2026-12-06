export default function PageHeader({
  eyebrow,
  title,
  intro,
}: {
  eyebrow: string;
  title: string;
  intro?: string;
}) {
  return (
    <div className="border-b border-slate-200 bg-slate-50">
      <div className="container-page py-12 sm:py-14">
        <p className="text-xs font-bold tracking-widest text-blue-600 uppercase">{eyebrow}</p>
        <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">{title}</h1>
        {intro && <p className="mt-3 max-w-2xl text-slate-600">{intro}</p>}
      </div>
    </div>
  );
}
