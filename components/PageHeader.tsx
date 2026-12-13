// Every workspace page starts the same way: what you are looking at on the left, what you can do on the right.
export default function PageHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-5">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-pine-900">{title}</h1>
        {sub && <p className="mt-1 max-w-[65ch] text-sm text-gray-600">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
