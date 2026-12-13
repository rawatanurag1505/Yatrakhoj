// One block of a workspace page: a heavy rule, a heading with its count, then rows. `empty` shows when there are none.
export default function Section({ title, count, sub, empty, children }: { title: string; count?: number; sub?: React.ReactNode; empty?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="border-t-2 border-pine-900 pt-3 text-sm">
      <h2 className="text-base font-bold text-pine-900">{title} {count !== undefined && <span className="font-mono text-sm text-gray-500">{count}</span>}</h2>
      {sub && <p className="text-gray-600">{sub}</p>}
      {count === 0 ? <p className="border-b border-gray-200 py-8 text-gray-500">{empty}</p> : <div className="divide-y divide-gray-200">{children}</div>}
    </section>
  );
}
