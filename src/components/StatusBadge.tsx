import { statusColor } from "@/lib/status";

export function StatusBadge({ status }: { status: string }) {
  const color = statusColor(status);
  return (
    <span
      className="rounded-lg px-2.5 py-1 text-[10px] font-extrabold tracking-wide"
      style={{ backgroundColor: `${color}15`, color }}
    >
      {status.toUpperCase()}
    </span>
  );
}
