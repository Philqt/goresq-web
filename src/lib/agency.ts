export const AGENCIES = ["MDRRMO", "BFP", "PNP"] as const;
export type Agency = (typeof AGENCIES)[number];

type AgencyMeta = {
  code: Agency;
  name: string;
  short: string;
  /** Identity color — validated categorical slots 1–3 (blue, orange, aqua). */
  color: string;
  soft: string;
  ink: string;
};

export const AGENCY_META: Record<Agency, AgencyMeta> = {
  MDRRMO: {
    code: "MDRRMO",
    name: "Municipal Disaster Risk Reduction & Management Office",
    short: "Rescue · Medical · Disaster",
    color: "#257de0",
    soft: "#eaf3fd",
    ink: "#1b4f94",
  },
  BFP: {
    code: "BFP",
    name: "Bureau of Fire Protection",
    short: "Fire suppression · Rescue",
    color: "#f47230",
    soft: "#fef0e8",
    ink: "#9a3d0d",
  },
  PNP: {
    code: "PNP",
    name: "Philippine National Police",
    short: "Peace & order · Traffic",
    color: "#00b894",
    soft: "#e3f8f3",
    ink: "#05634f",
  },
};

export function isAgency(value?: string | null): value is Agency {
  return AGENCIES.includes((value || "") as Agency);
}

export function agencyMeta(value?: string | null) {
  return isAgency(value) ? AGENCY_META[value] : null;
}

export const RESPONDER_STEPS = [
  { key: "dispatched", label: "Dispatched" },
  { key: "accepted", label: "Accepted" },
  { key: "en_route", label: "En route" },
  { key: "on_scene", label: "On scene" },
  { key: "resolved", label: "Resolved" },
] as const;

export function responderStepIndex(
  responderStatus?: string | null,
  status?: string | null,
) {
  if (status === "resolved") return RESPONDER_STEPS.length - 1;
  const index = RESPONDER_STEPS.findIndex((step) => step.key === responderStatus);
  return index;
}

export function responderStatusLabel(value?: string | null) {
  return RESPONDER_STEPS.find((step) => step.key === value)?.label ?? "Not dispatched";
}
