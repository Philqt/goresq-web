import { agencyMeta } from "@/lib/agency";
import { priorityColor, type PriorityLevel } from "@/lib/dss";

export function AgencyBadge({ agency, size = "sm" }: { agency?: string | null; size?: "sm" | "md" }) {
  const meta = agencyMeta(agency);
  if (!meta) return null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-extrabold tracking-wide ${
        size === "md" ? "px-3 py-1 text-xs" : "px-2 py-0.5 text-[10px]"
      }`}
      style={{ backgroundColor: meta.soft, color: meta.ink }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.code}
    </span>
  );
}

export function PriorityBadge({ level, score }: { level: PriorityLevel; score?: number }) {
  const color = priorityColor(level);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide"
      style={{ backgroundColor: color.bg, color: color.ink }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color.dot }} />
      {level}
      {score != null ? <span className="font-bold opacity-70">· {score}</span> : null}
    </span>
  );
}
