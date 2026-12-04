"use client";

import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { MapPin, Phone } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { NavigateButtons } from "@/components/NavigateButtons";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { StatusBadge } from "@/components/StatusBadge";
import { DispatchPanel } from "@/components/DispatchPanel";
import { AgencyBadge } from "@/components/AgencyBadge";
import { responderStatusLabel } from "@/lib/agency";
import { supabase } from "@/lib/supabase";
import { sendExpoPush } from "@/lib/push";
import {
  incidentLat,
  incidentLng,
  incidentPhoto,
  isHotlineIncident,
  type CaseNote,
  type Incident,
  type IncidentStatus,
  type Responder,
} from "@/lib/types";

export default function IncidentDetailPage() {
  const params = useParams<{ id: string }>();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [responders, setResponders] = useState<Responder[]>([]);
  const [notes, setNotes] = useState<CaseNote[]>([]);
  const [openIncidents, setOpenIncidents] = useState<Incident[]>([]);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionOk, setActionOk] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);

  async function loadNotes(id: string) {
    const { data } = await supabase
      .from("case_notes")
      .select("*")
      .eq("incident_id", id)
      .order("created_at", { ascending: true });
    setNotes((data as CaseNote[]) ?? []);
  }

  useEffect(() => {
    async function load() {
      const [{ data }, responderResult, openResult] = await Promise.all([
        supabase.from("incidents").select("*").eq("id", params.id).single(),
        supabase
          .from("responders")
          .select("*")
          .eq("is_active", true)
          .order("unit", { ascending: true }),
        supabase.from("incidents").select("*").neq("status", "resolved"),
      ]);
      const next = (data as Incident) ?? null;
      setIncident(next);
      setResponders((responderResult.data as Responder[]) ?? []);
      setOpenIncidents((openResult.data as Incident[]) ?? []);
      if (params.id) await loadNotes(params.id);
      setLoading(false);
    }

    if (!params.id) return;
    load();

    const channel = supabase
      .channel(`admin-incident-${params.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "incidents",
          filter: `id=eq.${params.id}`,
        },
        (payload) => {
          if (payload.new) {
            setIncident(payload.new as Incident);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "case_notes",
          filter: `incident_id=eq.${params.id}`,
        },
        () => {
          loadNotes(params.id);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [params.id]);

  async function notifyResident(status: IncidentStatus) {
    if (!incident?.reported_by) return;
    const { data } = await supabase
      .from("profiles")
      .select("push_token")
      .eq("id", incident.reported_by)
      .maybeSingle();
    const token = data?.push_token;
    if (!token) return;
    const agency = incident.assigned_agency || "MDRRMO";
    const title =
      status === "responding" ? `${agency} is responding` : "Report resolved";
    const body =
      status === "responding"
        ? `${incident.incident_type} unit is on the way.`
        : `${incident.incident_type} is now resolved.`;
    await sendExpoPush([token], title, body, { incidentId: incident.id });
  }

  async function updateStatus(status: IncidentStatus) {
    if (!incident) return;
    setUpdating(true);
    setActionError(null);
    setActionOk(null);

    const stamp = new Date().toISOString();
    const { error } = await supabase
      .from("incidents")
      .update({ status, updated_at: stamp })
      .eq("id", incident.id);

    if (error) {
      setActionError(
        error.message.includes("row-level security") ||
          error.message.toLowerCase().includes("policy")
          ? "No permission to update this report. Run supabase/fix_admin_status.sql, then try again."
          : error.message,
      );
      setUpdating(false);
      return;
    }

    setIncident({ ...incident, status });
    setActionOk(
      status === "responding"
        ? "Marked responding. Resident sees this live."
        : "Marked resolved. Resident can send a new SOS.",
    );
    await notifyResident(status);
    setUpdating(false);
  }

  async function addNote(event: FormEvent) {
    event.preventDefault();
    if (!incident || !note.trim()) return;
    const { data: sessionData } = await supabase.auth.getUser();
    await supabase.from("case_notes").insert({
      incident_id: incident.id,
      author_id: sessionData.user?.id ?? null,
      note: note.trim(),
    });
    setNote("");
    loadNotes(incident.id);
  }

  const shortId = incident?.id.split("-")[0].toUpperCase();

  if (loading) {
    return (
      <AppShell title="Incident Details" subtitle="Loading report...">
        <div className="card-shadow rounded-2xl border border-line bg-white p-8 text-muted">
          Loading incident...
        </div>
      </AppShell>
    );
  }

  if (!incident) {
    return (
      <AppShell title="Incident Details" subtitle="Report not found">
        <div className="card-shadow rounded-2xl border border-line bg-white p-8">
          <p className="text-ink">Incident not found.</p>
          <Link href="/reports" className="mt-4 inline-block font-bold text-brand">
            Go Back
          </Link>
        </div>
      </AppShell>
    );
  }

  const lat = incidentLat(incident);
  const lng = incidentLng(incident);
  const photo = incidentPhoto(incident);

  return (
    <AppShell title="Incident Details" subtitle={`Case ${shortId}`}>
      <Link href="/reports" className="mb-5 inline-block text-sm font-bold text-brand">
        ← Back to reports
      </Link>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="card-shadow rounded-2xl border border-line bg-white p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-brand">
                Incident type
              </p>
              <p className="mt-1 text-xl font-extrabold text-ink">
                {incident.incident_type || "General Emergency"}
              </p>
              {isHotlineIncident(incident) ? (
                <p className="mt-1 text-xs font-extrabold uppercase tracking-wide text-brand">
                  Encoded from hotline call
                </p>
              ) : null}
              <p className="mt-1 text-xs font-medium text-muted">
                {new Date(incident.created_at).toLocaleString()}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <StatusBadge status={incident.status} />
              {incident.assigned_agency ? (
                <>
                  <AgencyBadge agency={incident.assigned_agency} size="md" />
                  <span className="text-[11px] font-bold text-muted">
                    {responderStatusLabel(incident.responder_status)}
                  </span>
                </>
              ) : null}
            </div>
          </div>
          <p className="text-[15px] leading-[22px] text-ink">
            {incident.description || "No description provided."}
          </p>
          {incident.contact_number ? (
            <a
              href={`tel:${incident.contact_number.replace(/[^\d+]/g, "")}`}
              className="mt-5 inline-flex items-center gap-2 text-sm font-extrabold text-brand"
            >
              <Phone size={16} />
              {incident.contact_number}
            </a>
          ) : null}
        </section>

        <section className="card-shadow rounded-2xl border border-line bg-white p-5">
          <h2 className="mb-3 text-base font-bold text-ink">Attached Photo</h2>
          {photo ? (
            <PhotoThumb
              src={photo}
              heightClass="h-[280px]"
              onOpen={() => setPhotoOpen(true)}
            />
          ) : (
            <p className="rounded-xl bg-[#f8fafc] py-16 text-center text-sm text-muted">
              No photo attached
            </p>
          )}
        </section>
      </div>

      {lat != null && lng != null ? (
        <section className="card-shadow mt-5 overflow-hidden rounded-2xl border border-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <div className="flex items-center gap-2 text-base font-bold text-ink">
              <MapPin size={16} className="text-brand" />
              Location
            </div>
            <NavigateButtons lat={lat} lng={lng} />
          </div>
          <iframe
            title="Incident location"
            className="h-72 w-full border-0"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.01}%2C${lat - 0.01}%2C${lng + 0.01}%2C${lat + 0.01}&layer=mapnik&marker=${lat}%2C${lng}`}
          />
        </section>
      ) : null}

      <DispatchPanel
        key={incident.id}
        incident={incident}
        responders={responders}
        openIncidents={openIncidents}
        onChanged={(next) => setIncident((current) => (current ? { ...current, ...next } : current))}
      />

      <section className="card-shadow mt-5 rounded-2xl border border-line bg-white p-5">
        <h2 className="mb-3 text-base font-bold text-ink">Case notes</h2>
        <div className="mb-4 space-y-3">
          {notes.length === 0 ? (
            <p className="text-sm text-muted">No notes yet.</p>
          ) : (
            notes.map((item) => (
              <article key={item.id} className="rounded-xl bg-[#f8fafc] p-3">
                <p className="text-sm text-ink">{item.note}</p>
                <p className="mt-1 text-xs text-muted">
                  {new Date(item.created_at).toLocaleString()}
                </p>
              </article>
            ))
          )}
        </div>
        <form onSubmit={addNote} className="flex flex-col gap-2 sm:flex-row">
          <input
            className="brand-input min-w-0 flex-1 rounded-xl px-3 py-2.5 text-sm"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Ambulance left HQ"
          />
          <button
            type="submit"
            className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white"
          >
            Post note
          </button>
        </form>
      </section>

      <section className="card-shadow mt-5 overflow-hidden rounded-2xl border border-line bg-white">
        <div className="bg-brand px-5 py-4 text-white">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-white/70">
            Command action
          </p>
          <h2 className="mt-1 text-lg font-extrabold">Update case status</h2>
          <p className="mt-1 text-sm text-white/80">
            Residents see this live on the app. Responders can also update
            this from their phones.
          </p>
        </div>
        <div className="p-5">
          {actionError ? (
            <p className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">
              {actionError}
            </p>
          ) : null}
          {actionOk ? (
            <p className="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
              {actionOk}
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={updating}
              onClick={() => updateStatus("responding")}
              className="rounded-xl bg-[#f59e0b] py-4 text-base font-bold text-white shadow-[0_8px_18px_rgba(245,158,11,0.28)] disabled:opacity-50"
            >
              {updating ? "Updating..." : incident.status === "responding" ? "Responding" : "Mark as Responding"}
            </button>
            <button
              type="button"
              disabled={updating}
              onClick={() => updateStatus("resolved")}
              className="rounded-xl bg-[#10b981] py-4 text-base font-bold text-white shadow-[0_8px_18px_rgba(16,185,129,0.28)] disabled:opacity-50"
            >
              {updating ? "Updating..." : incident.status === "resolved" ? "Resolved" : "Mark as Resolved"}
            </button>
          </div>
        </div>
      </section>

      {photoOpen && photo ? (
        <PhotoLightbox src={photo} onClose={() => setPhotoOpen(false)} />
      ) : null}
    </AppShell>
  );
}
