const statusStyles: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  INACTIVE: "bg-slate-100 text-slate-600 ring-slate-500/20",
  PLANNED: "bg-slate-100 text-slate-700 ring-slate-500/20",
  TODO: "bg-slate-100 text-slate-700 ring-slate-500/20",
  PENDING: "bg-amber-50 text-amber-700 ring-amber-600/20",
  IN_PROGRESS: "bg-blue-50 text-blue-700 ring-blue-600/20",
  IN_REVIEW: "bg-violet-50 text-violet-700 ring-violet-600/20",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  ACCEPTED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  SUCCESS: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  BLOCKED: "bg-red-50 text-red-700 ring-red-600/20",
  FAILURE: "bg-red-50 text-red-700 ring-red-600/20",
  DENIED: "bg-red-50 text-red-700 ring-red-600/20",
  CANCELLED: "bg-slate-100 text-slate-600 ring-slate-500/20",
  ARCHIVED: "bg-slate-100 text-slate-600 ring-slate-500/20",
  ON_HOLD: "bg-amber-50 text-amber-700 ring-amber-600/20",
  REVOKED: "bg-red-50 text-red-700 ring-red-600/20",
  EXPIRED: "bg-slate-100 text-slate-600 ring-slate-500/20",
  LOW: "bg-slate-100 text-slate-600 ring-slate-500/20",
  MEDIUM: "bg-blue-50 text-blue-700 ring-blue-600/20",
  HIGH: "bg-orange-50 text-orange-700 ring-orange-600/20",
  URGENT: "bg-red-50 text-red-700 ring-red-600/20",
};
export function StatusBadge({ status }: { status: string }) {
  const style =
    statusStyles[status] ??
    "bg-slate-100 text-slate-700 ring-slate-500/20";
  const label = status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, character => character.toUpperCase());
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${style}`}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-current"
      />
      {label}
    </span>
  );
}
