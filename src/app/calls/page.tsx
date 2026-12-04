"use client";

import { FormEvent, useEffect, useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ClipboardList, MapPin, PhoneIncoming, UserRound } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { supabase } from "@/lib/supabase";
import { DEFAULT_SETTINGS, fetchSystemSettings } from "@/lib/settings";
import {
  CALL_ACTIONS,
  CALL_CHANNELS,
  CALL_PRIORITIES,
  INCIDENT_TYPES,
  INJURY_LEVELS,
  MLANG_BARANGAYS,
} from "@/lib/call-intake";
import type { CallLog, Incident } from "@/lib/types";

const CallLocationPicker = dynamic(
  () => import("@/components/CallLocationPicker").then((mod) => mod.CallLocationPicker),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[320px] place-items-center rounded-2xl bg-[#e2e8f0] text-sm text-muted">
        Loading map...
      </div>
    ),
  },
);

type LoggedCall = CallLog & { incidents?: Pick<Incident, "incident_type" | "status"> | null };

function localDateTimeValue(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function emptyForm() {
  return {
    received_at: localDateTimeValue(),
    channel: "Hotline",
    priority: "Urgent",
    caller_name: "",
    caller_number: "",
    caller_alt_number: "",
    caller_barangay: "",
    caller_address: "",
    incident_type: "Medical",
    incident_barangay: "",
    sitio: "",
    landmark: "",
    people_count: "1",
    injuries: "Unknown",
    description: "",
    action_taken: "Dispatch unit",
    dispatcher_notes: "",
    lat: null as number | null,
    lng: null as number | null,
  };
}

function Field({
  label,
  required,
  children,
  className = "",
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-muted">
        {label}
        {required ? <span className="text-red-500"> *</span> : null}
      </span>
      {children}
    </label>
  );
}

export default function CallLogPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const [center, setCenter] = useState({
    lat: DEFAULT_SETTINGS.center_lat,
    lng: DEFAULT_SETTINGS.center_lng,
  });
  const [form, setForm] = useState(emptyForm);
  const [logs, setLogs] = useState<LoggedCall[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const receivedBy = profile?.full_name || profile?.role || "Command staff";

  const peopleCount = useMemo(() => {
    const parsed = Number(form.people_count);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
  }, [form.people_count]);

  async function loadLogs() {
    const withIncidents = await supabase
      .from("call_logs")
      .select("*, incidents(incident_type, status)")
      .order("created_at", { ascending: false })
      .limit(20);
    if (!withIncidents.error) {
      setLogs((withIncidents.data as LoggedCall[]) ?? []);
      return;
    }
    const fallback = await supabase
      .from("call_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20);
    setLogs((fallback.data as LoggedCall[]) ?? []);
  }

  useEffect(() => {
    fetchSystemSettings().then((settings) => {
      setCenter({ lat: settings.center_lat, lng: settings.center_lng });
    });
    loadLogs();
  }, []);

  function buildNarrative() {
    const lines = [
      `HOTLINE ${form.priority.toUpperCase()} — ${form.channel}`,
      `Caller: ${form.caller_name.trim()} · ${form.caller_number.trim()}${
        form.caller_alt_number.trim() ? ` / ${form.caller_alt_number.trim()}` : ""
      }`,
    ];
    if (form.caller_barangay || form.caller_address.trim()) {
      lines.push(
        `Caller address: ${[form.caller_barangay, form.caller_address.trim()].filter(Boolean).join(", ")}`,
      );
    }
    lines.push(
      `Incident location: Brgy ${form.incident_barangay}${form.sitio.trim() ? `, ${form.sitio.trim()}` : ""}${
        form.landmark.trim() ? ` · Landmark: ${form.landmark.trim()}` : ""
      }`,
    );
    lines.push(
      `People involved: ${peopleCount ?? "—"} · Injuries: ${form.injuries}`,
    );
    lines.push("");
    lines.push(form.description.trim());
    lines.push("");
    lines.push(`Action: ${form.action_taken}`);
    if (form.dispatcher_notes.trim()) {
      lines.push(`Dispatcher notes: ${form.dispatcher_notes.trim()}`);
    }
    lines.push(`Received by: ${receivedBy}`);
    return lines.join("\n");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!user) {
      setError("Sign in again to encode this call.");
      return;
    }
    if (
      !form.caller_name.trim() ||
      !form.caller_number.trim() ||
      !form.incident_barangay ||
      !form.landmark.trim() ||
      !form.description.trim()
    ) {
      setError("Complete the required fields: caller name, number, barangay, landmark, and what happened.");
      return;
    }

    setSaving(true);
    const stamp = new Date().toISOString();
    const receivedAt = form.received_at
      ? new Date(form.received_at).toISOString()
      : stamp;
    const incidentPayload = {
      reported_by: user.id,
      incident_type: form.incident_type,
      description: buildNarrative(),
      contact_number: form.caller_number.trim(),
      location_lat: form.lat,
      location_lng: form.lng,
      status: "pending" as const,
      remarks: "Incoming hotline call",
      source: "hotline",
      barangay: form.incident_barangay || null,
      updated_at: stamp,
    };

    let { data: incident, error: incidentError } = await supabase
      .from("incidents")
      .insert(incidentPayload)
      .select("id")
      .single();

    if (incidentError && /source|barangay/i.test(incidentError.message)) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { source: _source, barangay: _barangay, ...withoutSource } = incidentPayload;
      ({ data: incident, error: incidentError } = await supabase
        .from("incidents")
        .insert(withoutSource)
        .select("id")
        .single());
    }

    if (incidentError || !incident) {
      setSaving(false);
      setError(
        incidentError?.message.includes("row-level security")
          ? "No permission to encode calls. Run supabase/call_logging.sql, then try again."
          : incidentError?.message || "Could not save incident.",
      );
      return;
    }

    const logPayload = {
      encoded_by: user.id,
      caller_name: form.caller_name.trim(),
      caller_number: form.caller_number.trim(),
      incident_id: incident.id,
      received_at: receivedAt,
      channel: form.channel,
      priority: form.priority,
      caller_alt_number: form.caller_alt_number.trim() || null,
      caller_barangay: form.caller_barangay || null,
      caller_address: form.caller_address.trim() || null,
      incident_barangay: form.incident_barangay,
      sitio: form.sitio.trim() || null,
      landmark: form.landmark.trim(),
      people_count: peopleCount,
      injuries: form.injuries,
      action_taken: form.action_taken,
      dispatcher_notes: form.dispatcher_notes.trim() || null,
    };

    let { error: logError } = await supabase.from("call_logs").insert(logPayload);
    if (logError && /column|schema cache/i.test(logError.message)) {
      ({ error: logError } = await supabase.from("call_logs").insert({
        encoded_by: user.id,
        caller_name: form.caller_name.trim(),
        caller_number: form.caller_number.trim(),
        incident_id: incident.id,
      }));
    }

    if (form.dispatcher_notes.trim() || form.action_taken) {
      await supabase.from("case_notes").insert({
        incident_id: incident.id,
        author_id: user.id,
        note: `${form.action_taken}${
          form.dispatcher_notes.trim() ? ` — ${form.dispatcher_notes.trim()}` : ""
        }`,
      });
    }

    setSaving(false);
    if (logError) {
      setError(
        `Incident saved, but call log failed: ${
          logError.message.includes("row-level security")
            ? "run supabase/call_logging.sql"
            : logError.message
        }`,
      );
      router.push(`/reports/${incident.id}`);
      return;
    }

    router.push(`/reports/${incident.id}`);
  }

  const inputClass = "brand-input w-full rounded-xl px-3 py-2.5 text-sm";

  return (
    <AppShell
      title="Call Log"
      subtitle="Complete MDRRMO hotline intake — saved as a live incident"
    >
      <form
        onSubmit={onSubmit}
        className="card-shadow mb-6 overflow-hidden rounded-2xl border border-line bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 bg-brand px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <PhoneIncoming size={20} />
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-white/70">
                MDRRMO M&apos;lang command
              </p>
              <h2 className="text-lg font-extrabold">Incoming call intake</h2>
            </div>
          </div>
          <p className="text-xs font-semibold text-white/80">
            Received by {receivedBy}
          </p>
        </div>

        <section className="border-b border-line p-5">
          <p className="mb-4 flex items-center gap-2 text-sm font-extrabold text-ink">
            <ClipboardList size={16} className="text-brand" />
            1. Call details
          </p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Time received" required>
              <input
                type="datetime-local"
                className={inputClass}
                value={form.received_at}
                onChange={(event) =>
                  setForm((current) => ({ ...current, received_at: event.target.value }))
                }
                required
              />
            </Field>
            <Field label="Channel" required>
              <select
                className={inputClass}
                value={form.channel}
                onChange={(event) =>
                  setForm((current) => ({ ...current, channel: event.target.value }))
                }
              >
                {CALL_CHANNELS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Priority" required>
              <select
                className={inputClass}
                value={form.priority}
                onChange={(event) =>
                  setForm((current) => ({ ...current, priority: event.target.value }))
                }
              >
                {CALL_PRIORITIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Received by">
              <input className={inputClass} value={receivedBy} readOnly />
            </Field>
          </div>
        </section>

        <section className="border-b border-line p-5">
          <p className="mb-4 flex items-center gap-2 text-sm font-extrabold text-ink">
            <UserRound size={16} className="text-brand" />
            2. Caller
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Full name" required>
              <input
                className={inputClass}
                value={form.caller_name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, caller_name: event.target.value }))
                }
                placeholder="Name of the person calling"
                required
              />
            </Field>
            <Field label="Contact number" required>
              <input
                className={inputClass}
                value={form.caller_number}
                onChange={(event) =>
                  setForm((current) => ({ ...current, caller_number: event.target.value }))
                }
                placeholder="09XXXXXXXXX"
                required
              />
            </Field>
            <Field label="Alternate number">
              <input
                className={inputClass}
                value={form.caller_alt_number}
                onChange={(event) =>
                  setForm((current) => ({ ...current, caller_alt_number: event.target.value }))
                }
                placeholder="Optional"
              />
            </Field>
            <Field label="Caller barangay">
              <select
                className={inputClass}
                value={form.caller_barangay}
                onChange={(event) =>
                  setForm((current) => ({ ...current, caller_barangay: event.target.value }))
                }
              >
                <option value="">Select barangay</option>
                {MLANG_BARANGAYS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Caller address" className="md:col-span-2">
              <input
                className={inputClass}
                value={form.caller_address}
                onChange={(event) =>
                  setForm((current) => ({ ...current, caller_address: event.target.value }))
                }
                placeholder="Purok, street, house description"
              />
            </Field>
          </div>
        </section>

        <section className="border-b border-line p-5">
          <p className="mb-4 flex items-center gap-2 text-sm font-extrabold text-ink">
            <MapPin size={16} className="text-brand" />
            3. Incident
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Incident type" required>
              <select
                className={inputClass}
                value={form.incident_type}
                onChange={(event) =>
                  setForm((current) => ({ ...current, incident_type: event.target.value }))
                }
              >
                {INCIDENT_TYPES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Incident barangay" required>
              <select
                className={inputClass}
                value={form.incident_barangay}
                onChange={(event) =>
                  setForm((current) => ({ ...current, incident_barangay: event.target.value }))
                }
                required
              >
                <option value="">Select barangay</option>
                {MLANG_BARANGAYS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Sitio / purok">
              <input
                className={inputClass}
                value={form.sitio}
                onChange={(event) =>
                  setForm((current) => ({ ...current, sitio: event.target.value }))
                }
                placeholder="Sitio or purok"
              />
            </Field>
            <Field label="Landmark" required>
              <input
                className={inputClass}
                value={form.landmark}
                onChange={(event) =>
                  setForm((current) => ({ ...current, landmark: event.target.value }))
                }
                placeholder="School, gym, bridge, store..."
                required
              />
            </Field>
            <Field label="People involved">
              <input
                type="number"
                min={0}
                className={inputClass}
                value={form.people_count}
                onChange={(event) =>
                  setForm((current) => ({ ...current, people_count: event.target.value }))
                }
              />
            </Field>
            <Field label="Injuries">
              <select
                className={inputClass}
                value={form.injuries}
                onChange={(event) =>
                  setForm((current) => ({ ...current, injuries: event.target.value }))
                }
              >
                {INJURY_LEVELS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="What happened" required className="md:col-span-2">
              <textarea
                className={`${inputClass} min-h-[110px]`}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
                placeholder="Narrative from the caller — what happened, who needs help, hazards on site."
                required
              />
            </Field>
          </div>
        </section>

        <section className="border-b border-line p-5">
          <p className="text-sm font-extrabold text-ink">4. Map pin for navigation</p>
          <p className="mt-1 text-sm text-muted">
            Tap the caller&apos;s area so responders can open Google Maps or Waze.
          </p>
          <div className="mt-3 overflow-hidden rounded-2xl border border-line">
            <CallLocationPicker
              lat={form.lat}
              lng={form.lng}
              centerLat={center.lat}
              centerLng={center.lng}
              onPick={(lat, lng) => setForm((current) => ({ ...current, lat, lng }))}
            />
          </div>
          <p className="mt-2 text-xs font-semibold text-muted">
            {form.lat != null && form.lng != null
              ? `${form.lat.toFixed(6)}, ${form.lng.toFixed(6)}`
              : "No pin yet — barangay and landmark are still required."}
          </p>
        </section>

        <section className="p-5">
          <p className="mb-4 text-sm font-extrabold text-ink">5. Immediate action</p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Action taken" required>
              <select
                className={inputClass}
                value={form.action_taken}
                onChange={(event) =>
                  setForm((current) => ({ ...current, action_taken: event.target.value }))
                }
              >
                {CALL_ACTIONS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="Dispatcher notes">
              <input
                className={inputClass}
                value={form.dispatcher_notes}
                onChange={(event) =>
                  setForm((current) => ({ ...current, dispatcher_notes: event.target.value }))
                }
                placeholder="Unit advised, ambulance requested..."
              />
            </Field>
          </div>
        </section>

        {error ? (
          <p className="mx-5 mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">
            {error}
          </p>
        ) : null}

        <div className="border-t border-line px-5 py-4">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save complete call log as incident"}
          </button>
        </div>
      </form>

      <h2 className="mb-3 text-lg font-extrabold text-ink">Recent encoded calls</h2>
      {logs.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-line bg-white px-8 py-10 text-center text-muted">
          No hotline calls encoded yet.
        </div>
      ) : (
        <div className="grid gap-3">
          {logs.map((item) => (
            <article
              key={item.id}
              className="card-shadow flex items-center justify-between gap-4 rounded-2xl border border-line bg-white p-4"
            >
              <div className="min-w-0">
                <p className="font-extrabold text-ink">
                  {item.incidents?.incident_type || "Hotline call"}
                  {item.priority ? (
                    <span className="ml-2 text-[10px] font-extrabold uppercase tracking-wide text-brand">
                      {item.priority}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {item.caller_name || "Unknown caller"} · {item.caller_number}
                  {item.incident_barangay ? ` · Brgy ${item.incident_barangay}` : ""}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {new Date(item.received_at || item.created_at).toLocaleString()}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {item.incidents?.status ? (
                  <StatusBadge status={item.incidents.status} />
                ) : null}
                {item.incident_id ? (
                  <Link
                    href={`/reports/${item.incident_id}`}
                    className="text-sm font-bold text-brand"
                  >
                    Open
                  </Link>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
