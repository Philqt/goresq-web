"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Clock3,
  Info,
  Lightbulb,
  PhoneIncoming,
  Sparkles,
  Timer,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Donut, HBarChart, HourHeatStrip, TrendChart } from "@/components/charts";
import { AGENCIES, AGENCY_META } from "@/lib/agency";
import {
  average,
  buildInsights,
  countBy,
  dispatchMinutes,
  findHotspots,
  formatMinutes,
  incidentBarangay,
  resolutionMinutes,
  responseMinutes,
  type Insight,
} from "@/lib/dss";
import { DEFAULT_SETTINGS, fetchSystemSettings } from "@/lib/settings";
import { supabase } from "@/lib/supabase";
import type { CallLog, Incident } from "@/lib/types";

const HotspotMap = dynamic(() => import("@/components/HotspotMap").then((mod) => mod.HotspotMap), {
  ssr: false,
  loading: () => <div className="h-[380px] animate-pulse rounded-2xl bg-[#e8eef6]" />,
});

const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
] as const;

const DAY = 86_400_000;

export default function AnalyticsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [days, setDays] = useState<number>(30);
  const [loading, setLoading] = useState(true);
  const [center, setCenter] = useState({ lat: DEFAULT_SETTINGS.center_lat, lng: DEFAULT_SETTINGS.center_lng });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    async function load() {
      const [incidentResult, callResult] = await Promise.all([
        supabase.from("incidents").select("*").order("created_at", { ascending: true }),
        supabase.from("call_logs").select("*").order("created_at", { ascending: true }),
      ]);
      setIncidents((incidentResult.data as Incident[]) ?? []);
      setCalls((callResult.data as CallLog[]) ?? []);
      setNow(Date.now());
      setLoading(false);
    }
    load();
    fetchSystemSettings().then((settings) => setCenter({ lat: settings.center_lat, lng: settings.center_lng }));
    const channel = supabase
      .channel("dss-analytics")
      .on("postgres_changes", { event: "*", schema: "public", table: "incidents" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "call_logs" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const data = useMemo(() => {
    const start = now - days * DAY;
    const previousStart = start - days * DAY;
    const inRange = (stamp: string, from: number, to: number) => {
      const time = new Date(stamp).getTime();
      return time >= from && time < to;
    };
    const current = incidents.filter((item) => inRange(item.created_at, start, now + DAY));
    const previous = incidents.filter((item) => inRange(item.created_at, previousStart, start));
    const periodCalls = calls.filter((item) => inRange(item.received_at || item.created_at, start, now + DAY));
    const callsByIncident = new Map(calls.filter((call) => call.incident_id).map((call) => [call.incident_id as string, call]));

    const resolved = current.filter((item) => item.status === "resolved").length;
    const open = incidents.filter((item) => item.status !== "resolved");

    const bucketDays = days <= 30 ? 1 : days <= 90 ? 7 : 30;
    const buckets: { label: string; value: number }[] = [];
    for (let time = start; time < now; time += bucketDays * DAY) {
      const end = time + bucketDays * DAY;
      const date = new Date(time);
      buckets.push({
        label:
          bucketDays === 30
            ? date.toLocaleDateString(undefined, { month: "short" })
            : date.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        value: current.filter((item) => inRange(item.created_at, time, end)).length,
      });
    }

    const barangays = countBy(current, (item) => incidentBarangay(item, callsByIncident));
    const hours = new Array(24).fill(0) as number[];
    current.forEach((item) => {
      hours[new Date(item.created_at).getHours()] += 1;
    });

    const agencies = AGENCIES.map((agency) => {
      const rows = current.filter((item) => item.assigned_agency === agency);
      return {
        agency,
        cases: rows.length,
        active: open.filter((item) => item.assigned_agency === agency).length,
        resolved: rows.filter((item) => item.status === "resolved").length,
        avgResponse: average(rows.map(responseMinutes)),
        avgResolve: average(rows.map(resolutionMinutes)),
      };
    });

    const insights = buildInsights({ current, previous, barangays, calls: periodCalls });

    return {
      current,
      previous,
      periodCalls,
      resolved,
      open,
      buckets,
      types: countBy(current, (item) => item.incident_type),
      barangays,
      hours,
      agencies,
      insights,
      avgDispatch: average(current.map(dispatchMinutes)),
      avgResponse: average(current.map(responseMinutes)),
      avgResolve: average(current.map(resolutionMinutes)),
      hotspots: findHotspots(current),
      channels: countBy(periodCalls, (item) => item.channel),
      priorities: countBy(periodCalls, (item) => item.priority),
      actions: countBy(periodCalls, (item) => item.action_taken),
      unassigned: current.filter((item) => !item.assigned_agency).length,
    };
  }, [incidents, calls, days, now]);

  const delta = data.previous.length
    ? Math.round(((data.current.length - data.previous.length) / data.previous.length) * 100)
    : null;

  return (
    <AppShell title="Decision Support" subtitle="Analytics and recommendations for MDRRMO, BFP and PNP">
      {/* Hero */}
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-[radial-gradient(120%_140%_at_0%_0%,#1d4ed8_0%,#0b3b8c_45%,#061f4d_100%)] p-6 text-white shadow-[0_20px_40px_rgba(8,45,107,0.35)] sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#3b82f6]/30 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-1/3 h-40 w-40 rounded-full bg-[#00b894]/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-white/80 ring-1 ring-white/15">
              <BrainCircuit size={14} /> Decision Support System
            </p>
            <h2 className="mt-3 text-2xl font-extrabold leading-tight sm:text-3xl">
              {loading ? "Analysing incidents…" : `${data.current.length} incidents in the last ${days} days`}
            </h2>
            <p className="mt-2 text-sm text-white/75">
              {delta == null
                ? "Not enough history yet to compare with the previous period."
                : delta === 0
                  ? "Same volume as the previous period."
                  : `${Math.abs(delta)}% ${delta > 0 ? "more" : "fewer"} than the previous ${days} days.`}{" "}
              {data.unassigned > 0 ? `${data.unassigned} still without an assigned agency.` : "Every case has an assigned agency."}
            </p>
          </div>
          <div className="flex rounded-2xl bg-white/10 p-1 ring-1 ring-white/15">
            {PERIODS.map((period) => (
              <button
                key={period.days}
                type="button"
                onClick={() => setDays(period.days)}
                className={`rounded-xl px-3.5 py-2 text-sm font-bold transition ${
                  days === period.days ? "bg-white text-brand shadow" : "text-white/80 hover:text-white"
                }`}
              >
                {period.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi
          icon={<Activity size={18} />}
          label="Incidents"
          value={data.current.length.toLocaleString()}
          foot={
            delta == null ? "No previous data" : (
              <span className="inline-flex items-center gap-1">
                {delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {delta >= 0 ? "+" : ""}
                {delta}% vs previous
              </span>
            )
          }
        />
        <Kpi icon={<Timer size={18} />} label="Avg time to dispatch" value={formatMinutes(data.avgDispatch)} foot="Report → agency assigned" />
        <Kpi icon={<Clock3 size={18} />} label="Avg response time" value={formatMinutes(data.avgResponse)} foot="Report → responder on scene" />
        <Kpi
          icon={<CheckCircle2 size={18} />}
          label="Resolution rate"
          value={data.current.length ? `${Math.round((data.resolved / data.current.length) * 100)}%` : "—"}
          foot={`${data.resolved} resolved · avg ${formatMinutes(data.avgResolve)}`}
        />
        <Kpi icon={<PhoneIncoming size={18} />} label="Hotline calls" value={data.periodCalls.length.toLocaleString()} foot={`${data.priorities.find((row) => row.label === "Critical")?.value ?? 0} critical`} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Card title="Incident trend" subtitle={days <= 30 ? "Reports per day" : days <= 90 ? "Reports per week" : "Reports per month"}>
          <TrendChart points={data.buckets} />
        </Card>

        <Card
          title="Recommendations"
          subtitle="Generated from this period's data"
          icon={<Sparkles size={16} className="text-brand" />}
        >
          <ul className="space-y-3">
            {data.insights.map((insight) => (
              <InsightRow key={insight.title} insight={insight} />
            ))}
          </ul>
        </Card>
      </div>

      {/* Agency performance */}
      <Card className="mt-6" title="Agency performance" subtitle="Cases dispatched to each agency in this period">
        <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <Donut
            centerLabel="dispatched"
            parts={data.agencies.map((row) => ({ label: row.agency, value: row.cases, color: AGENCY_META[row.agency].color }))}
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] font-extrabold uppercase tracking-wide text-muted">
                  <th className="py-2 pr-3">Agency</th>
                  <th className="py-2 pr-3 text-right">Cases</th>
                  <th className="py-2 pr-3 text-right">Active now</th>
                  <th className="py-2 pr-3 text-right">Resolved</th>
                  <th className="py-2 pr-3 text-right">Avg response</th>
                  <th className="py-2 text-right">Avg to resolve</th>
                </tr>
              </thead>
              <tbody>
                {data.agencies.map((row) => (
                  <tr key={row.agency} className="border-b border-[#f1f5f9] last:border-0">
                    <td className="py-3 pr-3">
                      <span className="inline-flex items-center gap-2 font-extrabold text-ink">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: AGENCY_META[row.agency].color }} />
                        {row.agency}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-right font-bold tabular-nums">{row.cases}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{row.active}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {row.resolved}
                      <span className="text-muted"> {row.cases ? `(${Math.round((row.resolved / row.cases) * 100)}%)` : ""}</span>
                    </td>
                    <td className={`py-3 pr-3 text-right font-bold tabular-nums ${row.avgResponse != null && row.avgResponse > 30 ? "text-[#b42318]" : "text-ink"}`}>
                      {formatMinutes(row.avgResponse)}
                    </td>
                    <td className="py-3 text-right tabular-nums">{formatMinutes(row.avgResolve)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Incidents by type" subtitle="Most frequent emergencies">
          <HBarChart rows={data.types} />
        </Card>
        <Card title="Top barangays" subtitle="Where incidents happen most">
          <HBarChart
            rows={data.barangays.filter((row) => row.label !== "Not specified")}
            empty="Barangay is recorded for hotline calls. Log calls to see this."
          />
          {data.barangays.find((row) => row.label === "Not specified") ? (
            <p className="mt-3 text-xs text-muted">
              {data.barangays.find((row) => row.label === "Not specified")?.value} app reports have no barangay (GPS pin only).
            </p>
          ) : null}
        </Card>
      </div>

      <Card className="mt-6" title="Busiest hours" subtitle="When reports come in — plan duty shifts around the dark cells">
        <HourHeatStrip counts={data.hours} />
      </Card>

      <Card
        className="mt-6"
        title="Incident hotspots"
        subtitle="Clusters of reports within ~1 km. Larger, darker circles mean more incidents."
        action={
          <Link href="/operations" className="text-sm font-bold text-brand">
            Open live map →
          </Link>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="overflow-hidden rounded-2xl border border-line">
            <HotspotMap hotspots={data.hotspots} center={center} />
          </div>
          <ol className="space-y-2">
            {data.hotspots.slice(0, 6).map((spot, index) => (
              <li key={`${spot.lat}-${spot.lng}`} className="flex items-center gap-3 rounded-xl border border-line p-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-xs font-extrabold text-white">#{index + 1}</span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink">
                    {spot.count} incident{spot.count === 1 ? "" : "s"}
                  </p>
                  <p className="truncate text-xs text-muted">
                    Mostly {spot.topType} · {spot.lat.toFixed(3)}, {spot.lng.toFixed(3)}
                  </p>
                </div>
              </li>
            ))}
            {data.hotspots.length === 0 ? <p className="text-sm text-muted">No pinned locations in this period.</p> : null}
          </ol>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Calls by channel" subtitle="Hotline, radio, walk-in">
          <HBarChart rows={data.channels} empty="No calls logged." />
        </Card>
        <Card title="Calls by priority" subtitle="Dispatcher triage">
          <HBarChart rows={data.priorities} empty="No calls logged." />
        </Card>
        <Card title="Action taken" subtitle="Outcome of each call">
          <HBarChart rows={data.actions} empty="No calls logged." />
        </Card>
      </div>
    </AppShell>
  );
}

function Kpi({ icon, label, value, foot }: { icon: ReactNode; label: string; value: string; foot: ReactNode }) {
  return (
    <div className="card-shadow group relative overflow-hidden rounded-[20px] border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,#0b3b8c,#3b82f6)] opacity-0 transition group-hover:opacity-100" />
      <div className="flex items-center gap-2 text-muted">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-soft text-brand">{icon}</span>
        <span className="text-[12px] font-bold uppercase tracking-wide">{label}</span>
      </div>
      <p className="mt-3 text-[30px] font-extrabold leading-none tracking-tight text-ink tabular-nums">{value}</p>
      <p className="mt-2 text-xs font-medium text-muted">{foot}</p>
    </div>
  );
}

function Card({
  title,
  subtitle,
  icon,
  action,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`card-shadow rounded-[20px] border border-line bg-white p-5 sm:p-6 ${className}`}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-extrabold text-ink">
            {icon}
            {title}
          </h3>
          {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function InsightRow({ insight }: { insight: Insight }) {
  const tone =
    insight.tone === "alert"
      ? { bg: "bg-[#fff4ed]", ring: "ring-[#fed7aa]", ink: "text-[#9a3412]", icon: <AlertTriangle size={16} /> }
      : insight.tone === "good"
        ? { bg: "bg-[#ecfdf5]", ring: "ring-[#a7f3d0]", ink: "text-[#047857]", icon: <CheckCircle2 size={16} /> }
        : { bg: "bg-[#eff6ff]", ring: "ring-[#bfdbfe]", ink: "text-[#1d4ed8]", icon: insight.title.startsWith("Peak") ? <Clock3 size={16} /> : <Lightbulb size={16} /> };
  return (
    <li className={`flex gap-3 rounded-2xl p-3.5 ring-1 ${tone.bg} ${tone.ring}`}>
      <span className={`mt-0.5 ${tone.ink}`}>{tone.icon ?? <Info size={16} />}</span>
      <div>
        <p className="text-sm font-extrabold text-ink">{insight.title}</p>
        <p className="mt-0.5 text-[13px] leading-5 text-muted">{insight.detail}</p>
      </div>
    </li>
  );
}
