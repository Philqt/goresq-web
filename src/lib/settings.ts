import { supabase } from "./supabase";

export type SystemSettings = {
  id: string;
  coverage_name: string;
  hq_name: string;
  center_lat: number;
  center_lng: number;
  radius_km: number;
  updated_at?: string;
};

export const DEFAULT_SETTINGS: SystemSettings = {
  id: "default",
  coverage_name: "North Cotabato",
  hq_name: "MDRRMO M'lang",
  center_lat: 6.948,
  center_lng: 124.8819,
  radius_km: 70,
};

export async function fetchSystemSettings() {
  const { data, error } = await supabase
    .from("system_settings")
    .select("*")
    .eq("id", "default")
    .maybeSingle();

  if (error || !data) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...data,
    radius_km: Number(data.radius_km),
    center_lat: Number(data.center_lat),
    center_lng: Number(data.center_lng),
  } as SystemSettings;
}
