export type UserRole = "admin" | "staff" | "responder" | "resident";
export type IncidentStatus = "pending" | "verified" | "responding" | "resolved";

export type UserProfile = {
  id: string;
  role: UserRole;
  full_name: string | null;
  phone_number: string | null;
  avatar_url?: string | null;
  agency?: string | null;
  push_token?: string | null;
  created_at: string;
  updated_at: string;
};

export type Incident = {
  id: string;
  reported_by: string | null;
  assigned_to: string | null;
  incident_type: string;
  description: string;
  contact_number?: string | null;
  location_lat?: number | null;
  location_lng?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  photo_url?: string | null;
  image_url?: string | null;
  status: IncidentStatus;
  remarks?: string | null;
  assigned_responder_id?: string | null;
  source?: string | null;
  assigned_agency?: string | null;
  responder_status?: string | null;
  priority_level?: string | null;
  barangay?: string | null;
  dispatched_at?: string | null;
  accepted_at?: string | null;
  en_route_at?: string | null;
  on_scene_at?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type CallLog = {
  id: string;
  encoded_by: string | null;
  caller_name: string | null;
  caller_number: string | null;
  incident_id: string | null;
  created_at: string;
  received_at?: string | null;
  channel?: string | null;
  priority?: string | null;
  caller_alt_number?: string | null;
  caller_barangay?: string | null;
  caller_address?: string | null;
  incident_barangay?: string | null;
  sitio?: string | null;
  landmark?: string | null;
  people_count?: number | null;
  injuries?: string | null;
  action_taken?: string | null;
  dispatcher_notes?: string | null;
};

export type CaseNote = {
  id: string;
  incident_id: string;
  author_id: string | null;
  note: string;
  created_at: string;
};

export const STAFF_ROLES: UserRole[] = ["admin", "staff", "responder"];

export function isStaffRole(role?: string | null): boolean {
  return STAFF_ROLES.includes((role || "") as UserRole);
}

export function isAdminRole(role?: string | null): boolean {
  return role === "admin";
}

export function incidentLat(incident: Incident): number | null {
  return incident.latitude ?? incident.location_lat ?? null;
}

export function incidentLng(incident: Incident): number | null {
  return incident.longitude ?? incident.location_lng ?? null;
}

export function incidentPhoto(incident: Incident): string | null {
  return incident.photo_url ?? incident.image_url ?? null;
}

export function isHotlineIncident(incident: Incident): boolean {
  return incident.source === "hotline" || incident.remarks === "Incoming hotline call";
}

export type Responder = {
  id: string;
  full_name: string;
  phone_number: string;
  unit: string;
  quick_info: string | null;
  agency?: string | null;
  profile_id?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
