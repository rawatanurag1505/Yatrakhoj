// One form per button with hidden inputs: the clicked button's own name/value isn't reliably sent with a server action.
// With `ask`, the admin must type a reason (logged to the audit trail).
export default function Act({ action, fields, ask, className = "bg-gray-700", children }: {
  action: (fd: FormData) => Promise<void>; fields: Record<string, string | number>; ask?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <form action={action} className="flex flex-wrap gap-1">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {ask && <input name="reason" required maxLength={300} aria-label={ask} placeholder={ask} className="h-9 w-44 px-3 text-sm" />}
      <button className={`btn h-9 px-4 text-white ${className}`}>{children}</button>
    </form>
  );
}
