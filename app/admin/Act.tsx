// One form per button with hidden inputs: the clicked button's own name/value isn't reliably sent with a server action.
// With `ask`, the button first opens a reason box (the reason goes to the audit trail); with `sure`, a second button to confirm.
const QUIET = { go: "border border-pine-800 bg-pine-800 text-white hover:bg-pine-900", danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50", plain: "border border-gray-200 bg-white text-gray-800 hover:bg-gray-50" };
const SOLID = { go: "bg-pine-800 text-white hover:bg-pine-900", danger: "bg-red-700 text-white hover:bg-red-800", plain: "bg-gray-800 text-white hover:bg-gray-900" };

export default function Act({ action, fields, ask, sure, tone = "plain", children }: {
  action: (fd: FormData) => Promise<void>; fields: Record<string, string | number>; ask?: string; sure?: string; tone?: keyof typeof QUIET; children: React.ReactNode;
}) {
  const hidden = Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);
  if (!ask && !sure) return <form action={action}>{hidden}<button className={`btn h-9 px-3.5 text-sm ${QUIET[tone]}`}>{children}</button></form>;
  return (
    <details className="max-w-full">
      <summary className={`btn h-9 cursor-pointer list-none px-3.5 text-sm [&::-webkit-details-marker]:hidden ${QUIET[tone === "go" ? "plain" : tone]}`}>{children}</summary>
      <form action={action} className="mt-2 flex max-w-full">
        {hidden}
        {ask && <input name="reason" required maxLength={300} aria-label={ask} placeholder={ask} className="h-9 w-60 min-w-0 rounded-r-none px-3 text-sm" />}
        <button className={`btn h-9 shrink-0 px-3.5 text-sm ${ask ? "rounded-l-none" : ""} ${SOLID[tone]}`}>{sure ?? "Confirm"}</button>
      </form>
    </details>
  );
}
