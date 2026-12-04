import { AGENCIES, type Agency } from "./agency";
import type { CallLog, Incident, Responder } from "./types";

/* ------------------------------------------------------------------ */
/* Agency recommendation                                               */
/* ------------------------------------------------------------------ */

const TYPE_TO_AGENCY: Record<string, { primary: Agency; support: Agency[]; reason: string }> = {
  fire: {
    primary: "BFP",
    support: ["MDRRMO"],
    reason: "Fire incidents are led by BFP; MDRRMO supports with medical and evacuation.",
  },
  crime: {
    primary: "PNP",
    support: [],
    reason: "Crime and peace-and-order cases are handled by PNP.",
  },
  vehicular: {
    primary: "MDRRMO",
    support: ["PNP"],
    reason: "MDRRMO treats and transports the injured; PNP handles traffic and investigation.",
  },
  accident: {
    primary: "MDRRMO",
    support: ["PNP"],
    reason: "MDRRMO handles rescue and first aid; PNP secures the area.",
  },
  medical: {
    primary: "MDRRMO",
    support: [],
    reason: "Medical emergencies go to the MDRRMO ambulance and rescue team.",
  },
  flood: {
    primary: "MDRRMO",
    support: ["BFP"],
    reason: "Flood response and evacuation are led by MDRRMO; BFP assists with water rescue.",
  },
  rescue: {
    primary: "MDRRMO",
    support: ["BFP"],
    reason: "Search and rescue is led by MDRRMO with BFP support.",
  },
};

const KEYWORDS: { agency: Agency; words: string[] }[] = [
  { agency: "BFP", words: ["fire", "sunog", "aso", "smoke", "nasunog", "burn", "lpg", "explosion", "buto"] },
  {
    agency: "PNP",
    words: ["crime", "holdup", "hold-up", "theft", "kawat", "gun", "pusil", "stab", "dunggab", "away", "riot", "drunk", "hubog", "robbery", "missing"],
  },
  {
    agency: "MDRRMO",
    words: ["baha", "flood", "landslide", "injured", "samad", "unconscious", "nalumos", "drown", "ambulance", "pregnant", "manganak"],
  },
];

export type AgencyRecommendation = {
  primary: Agency;
  support: Agency[];
  reason: string;
  confidence: "High" | "Medium";
};

export function recommendAgency(incident: Pick<Incident, "incident_type" | "description">): AgencyRecommendation {
  const type = (incident.incident_type || "").toLowerCase().trim();
  const direct = TYPE_TO_AGENCY[type];
  if (direct) return { ...direct, confidence: "High" };

  const text = `${incident.incident_type || ""} ${incident.description || ""}`.toLowerCase();
  const scores = KEYWORDS.map((group) => ({
    agency: group.agency,
    hits: group.words.filter((word) => text.includes(word)).length,
  })).sort((a, b) => b.hits - a.hits);

  if (scores[0].hits > 0) {
    return {
      primary: scores[0].agency,
      support: scores.filter((item, index) => index > 0 && item.hits > 0).map((item) => item.agency),
      reason: `Report mentions keywords linked to ${scores[0].agency} cases.`,
      confidence: "Medium",
    };
  }

  return {
    primary: "MDRRMO",
    support: [],
    reason: "No specific hazard detected; MDRRMO assesses first and refers if needed.",
    confidence: "Medium",
  };
}

/* ------------------------------------------------------------------ */
/* Priority scoring                                                    */
/* ------------------------------------------------------------------ */

const TYPE_WEIGHT: Record<string, number> = {
  fire: 40,
  crime: 35,
  vehicular: 35,
  medical: 35,
  rescue: 35,
  flood: 30,
  accident: 30,
  others: 15,
};

const SEVERITY_WORDS = [
  "trapped",
  "unconscious",
  "bleeding",
  "dugo",
  "patay",
  "dead",
  "critical",
  "serious",
  "bata",
  "child",
  "pregnant",
  "senior",
  "gun",
  "spreading",
  "daghan",
];

export type PriorityLevel = "Critical" | "High" | "Moderate" | "Low";

export type Priority = {
  score: number;
  level: PriorityLevel;
  factors: string[];
};

export function priorityColor(level: PriorityLevel) {
  switch (level) {
    case "Critical":
      return { bg: "#fde8e8", ink: "#b42318", dot: "#d92d20" };
    case "High":
      return { bg: "#fff1e6", ink: "#b54708", dot: "#f79009" };
    case "Moderate":
      return { bg: "#fef7d6", ink: "#8a6100", dot: "#eaaa08" };
    default:
      return { bg: "#eef2f6", ink: "#475467", dot: "#98a2b3" };
  }
}

export function scorePriority(incident: Incident, now = Date.now()): Priority {
  const factors: string[] = [];
  const type = (incident.incident_type || "others").toLowerCase();
  let score = TYPE_WEIGHT[type] ?? 20;
  factors.push(`${incident.incident_type || "Incident"} base risk +${score}`);

  const text = (incident.description || "").toLowerCase();
  const severityHits = SEVERITY_WORDS.filter((word) => text.includes(word)).length;
  if (severityHits > 0) {
    const bonus = Math.min(30, severityHits * 10);
    score += bonus;
    factors.push(`Severity keywords in report +${bonus}`);
  }

  if (text.includes("hotline critical")) {
    score += 20;
    factors.push("Dispatcher tagged Critical +20");
  } else if (text.includes("hotline urgent")) {
    score += 10;
    factors.push("Dispatcher tagged Urgent +10");
  }

  if (incident.status !== "resolved") {
    const waitingMinutes = Math.max(0, (now - new Date(incident.created_at).getTime()) / 60000);
    const unattended = !incident.assigned_agency;
    if (unattended && waitingMinutes >= 2) {
      const bonus = Math.min(30, Math.round(waitingMinutes / 2));
      score += bonus;
      factors.push(`Waiting ${formatMinutes(waitingMinutes)} without dispatch +${bonus}`);
    }
  }

  score = Math.min(100, score);
  const level: PriorityLevel = score >= 70 ? "Critical" : score >= 50 ? "High" : score >= 30 ? "Moderate" : "Low";
  return { score, level, factors };
}

/* ------------------------------------------------------------------ */
/* Unit recommendation (least-loaded active unit of the agency)        */
/* ------------------------------------------------------------------ */

export function activeLoadByResponder(incidents: Incident[]) {
  const load = new Map<string, number>();
  incidents.forEach((incident) => {
    if (incident.status === "resolved" || !incident.assigned_responder_id) return;
    load.set(incident.assigned_responder_id, (load.get(incident.assigned_responder_id) ?? 0) + 1);
  });
  return load;
}

export function recommendUnit(agency: Agency, responders: Responder[], incidents: Incident[]) {
  const load = activeLoadByResponder(incidents);
  const units = responders
    .filter((item) => item.is_active && (item.agency || "MDRRMO") === agency)
    .map((item) => ({ responder: item, active: load.get(item.id) ?? 0 }))
    .sort((a, b) => a.active - b.active || a.responder.full_name.localeCompare(b.responder.full_name));
  return units[0] ?? null;
}

/* ------------------------------------------------------------------ */
/* Analytics helpers                                                   */
/* ------------------------------------------------------------------ */

export function minutesBetween(start?: string | null, end?: string | null) {
  if (!start || !end) return null;
  const diff = (new Date(end).getTime() - new Date(start).getTime()) / 60000;
  return diff >= 0 && Number.isFinite(diff) ? diff : null;
}

export function average(values: (number | null)[]) {
  const clean = values.filter((value): value is number => value != null);
  if (clean.length === 0) return null;
  return clean.reduce((sum, value) => sum + value, 0) / clean.length;
}

export function formatMinutes(value: number | null) {
  if (value == null) return "—";
  if (value < 1) return "<1 min";
  if (value < 60) return `${Math.round(value)} min`;
  const hours = Math.floor(value / 60);
  const minutes = Math.round(value % 60);
  if (hours < 24) return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export function responseMinutes(incident: Incident) {
  return minutesBetween(incident.created_at, incident.on_scene_at ?? incident.en_route_at ?? null);
}

export function dispatchMinutes(incident: Incident) {
  return minutesBetween(incident.created_at, incident.dispatched_at);
}

export function resolutionMinutes(incident: Incident) {
  return minutesBetween(incident.created_at, incident.resolved_at);
}

export function countBy<T>(items: T[], key: (item: T) => string | null | undefined) {
  const map = new Map<string, number>();
  items.forEach((item) => {
    const value = key(item) || "Not specified";
    map.set(value, (map.get(value) ?? 0) + 1);
  });
  return [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

/** Barangay for an incident: the incident's own field, else its call log. */
export function incidentBarangay(incident: Incident, callsByIncident: Map<string, CallLog>) {
  return incident.barangay || callsByIncident.get(incident.id)?.incident_barangay || null;
}

/* ------------------------------------------------------------------ */
/* Hotspots: grid clustering (~1.1 km cells)                           */
/* ------------------------------------------------------------------ */

export type Hotspot = { lat: number; lng: number; count: number; topType: string };

export function findHotspots(incidents: Incident[], cell = 0.01): Hotspot[] {
  const cells = new Map<string, { lat: number; lng: number; count: number; types: Map<string, number> }>();
  incidents.forEach((incident) => {
    const lat = incident.latitude ?? incident.location_lat;
    const lng = incident.longitude ?? incident.location_lng;
    if (lat == null || lng == null) return;
    const key = `${Math.round(lat / cell)}:${Math.round(lng / cell)}`;
    const entry = cells.get(key) ?? { lat: 0, lng: 0, count: 0, types: new Map() };
    entry.lat += lat;
    entry.lng += lng;
    entry.count += 1;
    entry.types.set(incident.incident_type, (entry.types.get(incident.incident_type) ?? 0) + 1);
    cells.set(key, entry);
  });

  return [...cells.values()]
    .map((entry) => ({
      lat: entry.lat / entry.count,
      lng: entry.lng / entry.count,
      count: entry.count,
      topType: [...entry.types.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Incident",
    }))
    .sort((a, b) => b.count - a.count);
}

/* ------------------------------------------------------------------ */
/* Written insights for the commander                                  */
/* ------------------------------------------------------------------ */

export type Insight = { tone: "alert" | "info" | "good"; title: string; detail: string };

export function buildInsights({
  current,
  previous,
  barangays,
  calls,
}: {
  current: Incident[];
  previous: Incident[];
  barangays: { label: string; value: number }[];
  calls: CallLog[];
}): Insight[] {
  const insights: Insight[] = [];

  const open = current.filter((item) => item.status !== "resolved");
  const undispatched = open.filter((item) => !item.assigned_agency);
  if (undispatched.length > 0) {
    insights.push({
      tone: "alert",
      title: `${undispatched.length} open case${undispatched.length > 1 ? "s" : ""} not yet dispatched`,
      detail: "Open the priority queue and dispatch the highest score first.",
    });
  }

  const typeNow = countBy(current, (item) => item.incident_type);
  const typeBefore = new Map(countBy(previous, (item) => item.incident_type).map((row) => [row.label, row.value]));
  typeNow.slice(0, 4).forEach((row) => {
    const before = typeBefore.get(row.label) ?? 0;
    if (row.value >= 3 && row.value >= before * 1.5 && row.value - before >= 2) {
      const agency = recommendAgency({ incident_type: row.label, description: "" }).primary;
      insights.push({
        tone: "alert",
        title: `${row.label} reports up ${before === 0 ? "from zero" : `${Math.round(((row.value - before) / before) * 100)}%`}`,
        detail: `${row.value} this period vs ${before} before. Consider pre-positioning ${agency} units.`,
      });
    }
  });

  const topBarangay = barangays.find((row) => row.label !== "Not specified");
  if (topBarangay && topBarangay.value >= 2) {
    insights.push({
      tone: "info",
      title: `${topBarangay.label} has the most incidents`,
      detail: `${topBarangay.value} reports. Prioritise information drives and patrols in this barangay.`,
    });
  }

  const hours = new Array(24).fill(0) as number[];
  current.forEach((item) => {
    hours[new Date(item.created_at).getHours()] += 1;
  });
  let bestStart = 0;
  let bestSum = -1;
  for (let start = 0; start < 24; start += 1) {
    const sum = hours[start] + hours[(start + 1) % 24] + hours[(start + 2) % 24];
    if (sum > bestSum) {
      bestSum = sum;
      bestStart = start;
    }
  }
  if (bestSum >= 3) {
    insights.push({
      tone: "info",
      title: `Peak hours: ${hourLabel(bestStart)}–${hourLabel((bestStart + 3) % 24)}`,
      detail: `${bestSum} of ${current.length} reports came in this window. Keep full duty staff on these hours.`,
    });
  }

  AGENCIES.forEach((agency) => {
    const rows = current.filter((item) => item.assigned_agency === agency);
    const avg = average(rows.map(responseMinutes));
    if (avg != null && avg > 30) {
      insights.push({
        tone: "alert",
        title: `${agency} average response is ${formatMinutes(avg)}`,
        detail: "Above the 30-minute target. Review unit availability and travel routes.",
      });
    }
  });

  const critical = calls.filter((call) => call.priority === "Critical").length;
  if (critical > 0) {
    insights.push({
      tone: "info",
      title: `${critical} critical hotline call${critical > 1 ? "s" : ""} logged`,
      detail: "Check that each one has a dispatched unit and a closing note.",
    });
  }

  const resolved = current.filter((item) => item.status === "resolved").length;
  if (current.length >= 5 && resolved / current.length >= 0.8) {
    insights.push({
      tone: "good",
      title: `${Math.round((resolved / current.length) * 100)}% of cases resolved`,
      detail: "Strong closure rate for this period.",
    });
  }

  if (insights.length === 0) {
    insights.push({
      tone: "good",
      title: "No unusual patterns",
      detail: "Incident volume and response times are within normal range for this period.",
    });
  }

  return insights;
}

export function hourLabel(hour: number) {
  const suffix = hour < 12 ? "AM" : "PM";
  const value = hour % 12 === 0 ? 12 : hour % 12;
  return `${value}${suffix}`;
}
