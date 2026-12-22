const TONE: Record<string, string> = {
  approved: "bg-pine-50 text-pine-800", live: "bg-pine-50 text-pine-800", paid: "bg-pine-50 text-pine-800", published: "bg-pine-50 text-pine-800",
  pending: "bg-amber-50 text-amber-800", pending_approval: "bg-amber-50 text-amber-800", under_review: "bg-amber-50 text-amber-800", created: "bg-gray-100 text-gray-700",
  waiting: "bg-amber-50 text-amber-800", replied: "bg-pine-50 text-pine-800",
  rejected: "bg-red-50 text-red-700", suspended: "bg-red-50 text-red-700", failed: "bg-red-50 text-red-700", hidden: "bg-red-50 text-red-700",
};

export default function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${TONE[status] ?? "bg-gray-100 text-gray-700"}`}>
      <span className="size-1.5 rounded-full bg-current opacity-70" />{status.replace(/_/g, " ")}
    </span>
  );
}
