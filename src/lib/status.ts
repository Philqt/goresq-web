import type { IncidentStatus } from "./types";

export function statusColor(status: string): string {
  switch (status.toLowerCase()) {
    case "resolved":
      return "#10b981";
    case "responding":
      return "#f59e0b";
    case "verified":
      return "#3b82f6";
    default:
      return "#ef4444";
  }
}

export const STATUS_FILTERS = [
  "all",
  "pending",
  "responding",
  "resolved",
] as const;

export type StatusFilter = (typeof STATUS_FILTERS)[number];

export function matchesFilter(status: IncidentStatus, filter: StatusFilter) {
  if (filter === "all") return true;
  if (filter === "pending") return status === "pending" || status === "verified";
  return status === filter;
}
