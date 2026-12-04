"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  PhoneIncoming,
  Siren,
  Timer,
} from "lucide-react";
import { AgencyBadge, PriorityBadge } from "@/components/AgencyBadge";
import { AGENCIES, AGENCY_META, responderStatusLabel } from "@/lib/agency";
import { average, formatMinutes, recommendAgency, responseMinutes, scorePriority } from "@/lib/dss";
import { AppShell } from "@/components/AppShell";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";
import { notifyBrowser, playCommandTone, sendExpoPush } from "@/lib/push";
import { incidentPhoto, type Incident } from "@/lib/types";

export default function DashboardPage() {
  const { profile } = useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [openPhoto, setOpenPhoto] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("incidents")
        .select("*")
        .order("created_at", { ascending: false });
      setIncidents((data as Incident[]) ?? []);
    }

    load();
    if (typeof window !== "undefined" && "Notification" in window) {
      Notification.requestPermission().catch(() => null);
    }

    const channel = supabase
      .channel("admin-incidents")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "incidents" },
        async (payload) => {
          const next = payload.new as Incident;
          const hotline =
            next.source === "hotline" || next.remarks === "Incoming hotline call";
          playCommandTone();
          await notifyBrowser(
            hotline ? "Hotline call encoded" : "New SOS",
            `${next.incident_type || "Emergency"} report received.`,
          );
          const { data } = await supabase
            .from("profiles")
            .select("push_token")
            .in("role", ["admin", "staff", "responder"]);
          const tokens = (data ?? [])
            .map((row) => row.push_token)
            .filter((token): token is string => Boolean(token));
          await sendExpoPush(
            tokens,
            "New SOS",
            `${next.incident_type || "Emergency"} report received.`,
            { incidentId: next.id },
          );
          load();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "incidents" },
        () => {
          load();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const stats = {
    pending: incidents.filter(
      (i) => i.status === "pending" || i.status === "verified",
    ).length,
    responding: incidents.filter((i) => i.status === "responding").length,
    resolved: incidents.filter((i) => i.status === "resolved").length,
  };

  const queue = useMemo(
    () =>
      incidents
        .filter((item) => item.status !== "resolved")
        .map((item) => ({ incident: item, priority: scorePriority(item, now) }))
        .sort((a, b) => b.priority.score - a.priority.score)
        .slice(0, 6),
    [incidents, now],
  );

  const today = incidents.filter(
    (item) => new Date(item.created_at).toDateString() === new Date(now).toDateString(),
  ).length;
  const avgResponse = average(
    incidents.filter((item) => now - new Date(item.created_at).getTime() < 30 * 86_400_000).map(responseMinutes),
  );

  const recent = incidents.slice(0, 5);

  return (
    <AppShell
      title="Command Center"
      subtitle={`Welcome back, ${profile?.full_name || "Admin"}`}
    >
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-[radial-gradient(120%_140%_at_100%_0%,#3b82f6_0%,#0b3b8c_40%,#061f4d_100%)] p-6 text-white shadow-[0_20px_40px_rgba(8,45,107,0.35)] sm:p-8">
        <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 right-10 h-64 w-64 rounded-full bg-[#f47230]/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ring-1 ring-white/15">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34d399] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10b981]" />
              </span>
              Live · {new Date(now).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {stats.pending + stats.responding} open case{stats.pending + stats.responding === 1 ? "" : "s"}
            </h2>
            <p className="mt-1 text-sm text-white/75">
              {today} reported today · avg response {formatMinutes(avgResponse)} (30 days)
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/calls"
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-extrabold text-brand shadow-lg transition hover:-translate-y-0.5"
            >
              <PhoneIncoming size={18} /> Log hotline call
            </Link>
            <Link
              href="/analytics"
              className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm font-extrabold text-white ring-1 ring-white/25 transition hover:bg-white/20"
            >
              <BrainCircuit size={18} /> Decision support
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Pending / dispatched"
          value={stats.pending}
          iconBg="bg-[#fef2f2]"
          icon={<AlertTriangle size={20} color="#ef4444" />}
        />
        <StatCard
          label="Responding"
          value={stats.responding}
          iconBg="bg-[#fffbeb]"
          icon={<Siren size={20} color="#f59e0b" />}
        />
        <StatCard
          label="Resolved cases"
          value={stats.resolved}
          iconBg="bg-[#ecfdf5]"
          icon={<CheckCircle2 size={20} color="#10b981" />}
        />
        <StatCard
          label="Avg response (30d)"
          value={formatMinutes(avgResponse)}
          iconBg="bg-[#eff6ff]"
          icon={<Timer size={20} color="#0b3b8c" />}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="card-shadow rounded-[20px] border border-line bg-white p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
                <BrainCircuit size={16} className="text-brand" /> Priority queue
              </h2>
              <p className="text-sm text-muted">Open cases ranked by the decision support score</p>
            </div>
            <Link href="/reports" className="text-sm font-bold text-brand">
              All reports
            </Link>
          </div>
          {queue.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-line py-10 text-center">
              <p className="font-bold text-ink">All clear</p>
              <p className="mt-1 text-sm text-muted">No open incidents right now.</p>
            </div>
          ) : (
            <ol className="space-y-2.5">
              {queue.map(({ incident, priority }, index) => {
                const suggestion = recommendAgency(incident);
                return (
                  <li key={incident.id}>
                    <Link
                      href={`/reports/${incident.id}`}
                      className="group flex items-center gap-3 rounded-2xl border border-line p-3 transition hover:border-brand/30 hover:bg-[#f8fbff]"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink text-sm font-extrabold text-white">
                        {priority.score}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-extrabold text-ink">{incident.incident_type}</p>
                          <PriorityBadge level={priority.level} />
                          {index === 0 ? (
                            <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#b42318]">
                              Act first
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-[13px] text-muted">{incident.description}</p>
                      </div>
                      <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                        {incident.assigned_agency ? (
                          <>
                            <AgencyBadge agency={incident.assigned_agency} />
                            <span className="text-[11px] font-bold text-muted">
                              {responderStatusLabel(incident.responder_status)}
                            </span>
                          </>
                        ) : (
                          <span className="rounded-full bg-[#fff4ed] px-2 py-0.5 text-[10px] font-extrabold text-[#9a3412]">
                            Suggest {suggestion.primary}
                          </span>
                        )}
                      </div>
                      <ArrowRight size={16} className="shrink-0 text-[#cbd5e1] transition group-hover:translate-x-0.5 group-hover:text-brand" />
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="card-shadow rounded-[20px] border border-line bg-white p-5">
          <h2 className="text-base font-extrabold text-ink">Agency board</h2>
          <p className="text-sm text-muted">Active assignments per agency</p>
          <div className="mt-4 space-y-3">
            {AGENCIES.map((code) => {
              const meta = AGENCY_META[code];
              const active = incidents.filter(
                (item) => item.assigned_agency === code && item.status !== "resolved",
              );
              const onScene = active.filter((item) => item.responder_status === "on_scene").length;
              const enRoute = active.filter((item) => item.responder_status === "en_route").length;
              const waiting = active.filter(
                (item) => item.responder_status === "dispatched" || !item.responder_status,
              ).length;
              return (
                <div key={code} className="relative overflow-hidden rounded-2xl border border-line p-4">
                  <span className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: meta.color }} />
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-lg font-extrabold text-ink">{code}</p>
                      <p className="text-xs text-muted">{meta.short}</p>
                    </div>
                    <p className="text-3xl font-extrabold tabular-nums text-ink">{active.length}</p>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                    <span className="rounded-lg bg-[#f8fafc] py-1.5 text-muted">
                      <b className="block text-sm text-ink">{waiting}</b>Awaiting
                    </span>
                    <span className="rounded-lg bg-[#f8fafc] py-1.5 text-muted">
                      <b className="block text-sm text-ink">{enRoute}</b>En route
                    </span>
                    <span className="rounded-lg bg-[#f8fafc] py-1.5 text-muted">
                      <b className="block text-sm text-ink">{onScene}</b>On scene
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="mt-8 flex items-end justify-between px-1">
        <h2 className="text-lg font-extrabold text-ink">Recent Incidents</h2>
        <Link href="/reports" className="text-sm font-semibold text-brand">
          See All
        </Link>
      </div>

      {recent.length === 0 ? (
        <div className="mt-4 rounded-3xl border-2 border-dashed border-line bg-white px-8 py-10 text-center">
          <p className="text-lg font-bold text-ink">All Clear</p>
          <p className="mt-2 text-sm text-[#94a3b8]">
            No incidents reported recently.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          {recent.map((incident) => {
            const photo = incidentPhoto(incident);
            return (
              <article
                key={incident.id}
                className="card-shadow flex items-center gap-3.5 rounded-2xl border border-line bg-white p-4"
              >
                {photo ? (
                  <button
                    type="button"
                    onClick={() => setOpenPhoto(photo)}
                    className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#e2e8f0]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo} alt="" className="h-full w-full object-cover" />
                  </button>
                ) : (
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-[#f1f5f9] text-sm font-extrabold text-brand">
                    !
                  </div>
                )}
                <Link href={`/reports/${incident.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-bold text-ink">
                    {incident.incident_type || "General Incident"}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-muted">
                    {incident.description || "No description provided"}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-[#94a3b8]">
                    {new Date(incident.created_at).toLocaleString()}
                  </p>
                </Link>
                <StatusBadge status={incident.status} />
              </article>
            );
          })}
        </div>
      )}

      {openPhoto ? (
        <PhotoLightbox src={openPhoto} onClose={() => setOpenPhoto(null)} />
      ) : null}
    </AppShell>
  );
}

function StatCard({
  label,
  value,
  iconBg,
  icon,
}: {
  label: string;
  value: number | string;
  iconBg: string;
  icon: ReactNode;
}) {
  return (
    <div className="card-shadow rounded-[20px] border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className={`mb-3 grid h-12 w-12 place-items-center rounded-[14px] ${iconBg}`}>
        {icon}
      </div>
      <p className="text-[28px] font-extrabold text-ink">{value}</p>
      <p className="text-[13px] font-medium text-muted">{label}</p>
    </div>
  );
}
