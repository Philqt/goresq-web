"use client";

import { useMemo, useState } from "react";
import { BrainCircuit, Check, Phone, Radio, Send, ShieldCheck } from "lucide-react";
import { AGENCIES, AGENCY_META, RESPONDER_STEPS, responderStepIndex, type Agency } from "@/lib/agency";
import { formatMinutes, minutesBetween, recommendAgency, recommendUnit, scorePriority } from "@/lib/dss";
import { sendExpoPush } from "@/lib/push";
import { supabase } from "@/lib/supabase";
import type { Incident, Responder } from "@/lib/types";
import { PriorityBadge } from "./AgencyBadge";

type Props = {
  incident: Incident;
  responders: Responder[];
  openIncidents: Incident[];
  onChanged: (next: Partial<Incident>) => void;
};

export function DispatchPanel({ incident, responders, openIncidents, onChanged }: Props) {
  const recommendation = useMemo(() => recommendAgency(incident), [incident]);
  const priority = useMemo(() => scorePriority(incident), [incident]);
  const [agency, setAgency] = useState<Agency>(
    (incident.assigned_agency as Agency) || recommendation.primary,
  );
  const suggested = useMemo(
    () => recommendUnit(agency, responders, openIncidents),
    [agency, responders, openIncidents],
  );
  const [unitId, setUnitId] = useState<string>(incident.assigned_responder_id || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const agencyUnits = responders.filter(
    (item) => item.is_active && (item.agency || "MDRRMO") === agency,
  );
  const chosenUnitId = unitId && agencyUnits.some((item) => item.id === unitId)
    ? unitId
    : suggested?.responder.id || "";
  const chosenUnit = responders.find((item) => item.id === chosenUnitId);

  async function dispatch() {
    setBusy(true);
    setMessage(null);
    const payload = {
      assigned_agency: agency,
      assigned_responder_id: chosenUnitId || null,
      responder_status: "dispatched",
      priority_level: priority.level,
      status: incident.status === "pending" ? "verified" : incident.status,
      updated_at: new Date().toISOString(),
    } as const;

    const { error } = await supabase.from("incidents").update(payload).eq("id", incident.id);
    if (error) {
      setBusy(false);
      setMessage({
        ok: false,
        text: /assigned_agency|responder_status|priority_level|column/i.test(error.message)
          ? "Run supabase/multi_agency_dss.sql in Supabase first."
          : error.message,
      });
      return;
    }

    onChanged(payload);

    const { data: agencyAccounts } = await supabase
      .from("profiles")
      .select("push_token")
      .eq("role", "responder")
      .eq("agency", agency);
    const tokens = (agencyAccounts ?? [])
      .map((row) => row.push_token as string | null)
      .filter((token): token is string => Boolean(token));
    await sendExpoPush(
      tokens,
      `${agency} dispatch · ${priority.level}`,
      `${incident.incident_type}: ${incident.description.slice(0, 90)}`,
      { incidentId: incident.id },
    );

    await supabase.from("case_notes").insert({
      incident_id: incident.id,
      author_id: (await supabase.auth.getUser()).data.user?.id ?? null,
      note: `Dispatched to ${agency}${chosenUnit ? ` · ${chosenUnit.full_name}` : ""} (priority ${priority.level}, score ${priority.score}).`,
    });

    setBusy(false);
    setMessage({
      ok: true,
      text: `Dispatched to ${agency}. ${tokens.length} responder phone${tokens.length === 1 ? "" : "s"} notified.`,
    });
  }

  const step = responderStepIndex(incident.responder_status, incident.status);

  return (
    <section className="card-shadow mt-5 overflow-hidden rounded-2xl border border-line bg-white">
      <div className="relative overflow-hidden bg-[linear-gradient(120deg,#0b3b8c,#1d4ed8_60%,#3b82f6)] px-5 py-4 text-white">
        <div className="absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15">
              <BrainCircuit size={20} />
            </div>
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-white/70">
                Decision support
              </p>
              <h2 className="text-lg font-extrabold">Multi-agency dispatch</h2>
            </div>
          </div>
          <div className="rounded-xl bg-white px-3 py-2 text-right">
            <p className="text-[10px] font-extrabold uppercase tracking-wide text-muted">Priority score</p>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold text-ink">{priority.score}</span>
              <PriorityBadge level={priority.level} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <div className="rounded-2xl border border-[#c7dcf7] bg-[#f4f8fe] p-4">
            <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-brand">
              <ShieldCheck size={14} /> Recommended · {recommendation.confidence} confidence
            </p>
            <p className="mt-2 text-xl font-extrabold text-ink">
              {AGENCY_META[recommendation.primary].code}
              {recommendation.support.length ? (
                <span className="text-sm font-bold text-muted">
                  {" "}+ support from {recommendation.support.join(", ")}
                </span>
              ) : null}
            </p>
            <p className="mt-1 text-sm leading-5 text-muted">{recommendation.reason}</p>
          </div>

          <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-muted">Why this score</p>
          <ul className="mt-2 space-y-1.5">
            {priority.factors.map((factor) => (
              <li key={factor} className="flex items-start gap-2 text-sm text-ink">
                <Check size={14} className="mt-0.5 shrink-0 text-brand" />
                {factor}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-xs font-extrabold uppercase tracking-wide text-muted">1. Agency</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {AGENCIES.map((code) => {
              const meta = AGENCY_META[code];
              const active = agency === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setAgency(code);
                    setUnitId("");
                  }}
                  className={`relative rounded-xl border-2 px-2 py-3 text-center transition ${
                    active ? "shadow-md" : "border-line hover:border-[#cbd5e1]"
                  }`}
                  style={active ? { borderColor: meta.color, backgroundColor: meta.soft } : undefined}
                >
                  {code === recommendation.primary ? (
                    <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-brand px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                      Suggested
                    </span>
                  ) : null}
                  <span
                    className="mx-auto mb-1 block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span className="text-sm font-extrabold text-ink">{code}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-muted">2. Unit</p>
          <select
            className="brand-input mt-2 w-full rounded-xl px-3 py-2.5 text-sm"
            value={chosenUnitId}
            onChange={(event) => setUnitId(event.target.value)}
          >
            <option value="">Whole {agency} team (any available unit)</option>
            {agencyUnits.map((item) => (
              <option key={item.id} value={item.id}>
                {item.full_name} · {item.phone_number}
                {item.id === suggested?.responder.id ? "  ★ least busy" : ""}
              </option>
            ))}
          </select>
          {suggested ? (
            <p className="mt-1.5 text-xs text-muted">
              Suggested unit: <b className="text-ink">{suggested.responder.full_name}</b> ·{" "}
              {suggested.active} active case{suggested.active === 1 ? "" : "s"}
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-muted">
              No {agency} units in the directory yet. Add them on the Responders page.
            </p>
          )}
          {chosenUnit ? (
            <a
              href={`tel:${chosenUnit.phone_number.replace(/[^\d+]/g, "")}`}
              className="mt-2 inline-flex items-center gap-2 text-sm font-extrabold text-brand"
            >
              <Phone size={14} /> Call {chosenUnit.full_name}
            </a>
          ) : null}

          <button
            type="button"
            disabled={busy || incident.status === "resolved"}
            onClick={dispatch}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 text-base font-extrabold text-white shadow-[0_10px_22px_rgba(11,59,140,0.3)] transition hover:bg-brand-deep disabled:opacity-50"
          >
            <Send size={18} />
            {busy
              ? "Dispatching..."
              : incident.assigned_agency
                ? `Re-dispatch to ${agency}`
                : `Dispatch to ${agency}`}
          </button>
          {message ? (
            <p
              className={`mt-3 rounded-xl px-3 py-2 text-sm font-semibold ${
                message.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
              }`}
            >
              {message.text}
            </p>
          ) : null}
        </div>
      </div>

      <div className="border-t border-line bg-[#fbfcfe] px-5 py-4">
        <p className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-muted">
          <Radio size={14} className="text-brand" /> Response timeline
          {incident.assigned_agency ? ` · ${incident.assigned_agency}` : ""}
        </p>
        <ol className="grid grid-cols-5 gap-1">
          {RESPONDER_STEPS.map((item, index) => {
            const done = step >= index;
            const stamp =
              item.key === "dispatched"
                ? incident.dispatched_at
                : item.key === "accepted"
                  ? incident.accepted_at
                  : item.key === "en_route"
                    ? incident.en_route_at
                    : item.key === "on_scene"
                      ? incident.on_scene_at
                      : incident.resolved_at;
            const elapsed = minutesBetween(incident.created_at, stamp);
            return (
              <li key={item.key} className="relative">
                <div className={`h-1.5 rounded-full ${done ? "bg-brand" : "bg-[#e2e8f0]"}`} />
                <p className={`mt-2 text-xs font-extrabold ${done ? "text-ink" : "text-[#94a3b8]"}`}>
                  {item.label}
                </p>
                <p className="text-[11px] text-muted">
                  {stamp
                    ? `${new Date(stamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · +${formatMinutes(elapsed)}`
                    : "—"}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
