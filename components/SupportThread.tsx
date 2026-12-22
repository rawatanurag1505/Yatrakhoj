// The first message and the replies after it, oldest first. `you` is who is reading: "owner" or "admin".
const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default function SupportThread({ m, you }: { m: { message: string; createdAt: Date; name: string; replies: { id: number; fromAdmin: boolean; body: string; createdAt: Date }[] }; you: "owner" | "admin" }) {
  const rows = [{ id: 0, fromAdmin: false, body: m.message, createdAt: m.createdAt }, ...m.replies];
  return (
    <ol className="space-y-2">
      {rows.map((r) => (
        <li key={r.id} className={`rounded-2xl border px-4 py-3 ${r.fromAdmin ? "border-pine-200 bg-pine-50" : "border-gray-200 bg-white"}`}>
          <p className="text-xs text-gray-500"><b className="text-gray-800">{r.fromAdmin ? "YatraKhoj" : you === "owner" ? "You" : m.name}</b> · {when(r.createdAt)}</p>
          <p className="mt-1 text-sm break-words whitespace-pre-wrap text-gray-800">{r.body}</p>
        </li>
      ))}
    </ol>
  );
}
