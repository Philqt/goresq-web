"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Download, MapPinned } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { NavigateButtons } from "@/components/NavigateButtons";
import { StatusBadge } from "@/components/StatusBadge";
import { supabase } from "@/lib/supabase";
import { downloadOpenCasesWorkbook } from "@/lib/export-incidents";
import { incidentLat, incidentLng, type Incident } from "@/lib/types";

const OpenCasesMap = dynamic(
  () => import("@/components/OpenCasesMap").then((mod) => mod.OpenCasesMap),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-[520px] place-items-center rounded-2xl bg-[#e2e8f0] text-sm text-muted">
        Loading map...
      </div>
    ),
  },
);

export default function OperationsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("incidents")
        .select("*")
        .order("created_at", { ascending: false });
      setIncidents((data as Incident[]) ?? []);
    }
    load();
    const channel = supabase
      .channel("ops-open-cases")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "incidents" },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const open = incidents.filter((item) => item.status !== "resolved");

  return (
    <AppShell
      title="Live Operations"
      subtitle={`${open.length} open cases across North Cotabato`}
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted">
          <MapPinned size={16} className="text-brand" />
          Pending, verified, and responding only
        </div>
        <button
          type="button"
          disabled={exporting || open.length === 0}
          onClick={async () => {
            setExporting(true);
            await downloadOpenCasesWorkbook(incidents);
            setExporting(false);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
        >
          <Download size={16} />
          {exporting ? "Preparing Excel..." : "Export Excel (.xlsx)"}
        </button>
      </div>

      <section className="card-shadow overflow-hidden rounded-2xl border border-line bg-white">
        <OpenCasesMap incidents={open} />
      </section>

      <div className="mt-6 grid gap-3">
        {open.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-line bg-white px-8 py-10 text-center text-muted">
            No open cases.
          </div>
        ) : (
          open.map((incident) => {
            const lat = incidentLat(incident);
            const lng = incidentLng(incident);
            return (
              <article
                key={incident.id}
                className="card-shadow flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-4"
              >
                <Link href={`/reports/${incident.id}`} className="min-w-0 flex-1">
                  <p className="font-extrabold text-ink">{incident.incident_type}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">
                    {incident.description}
                  </p>
                  <p className="mt-2 text-xs text-muted">
                    {lat != null && lng != null
                      ? `${lat}, ${lng}`
                      : "No coordinates"}
                    {" · "}
                    {new Date(incident.created_at).toLocaleString()}
                  </p>
                </Link>
                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  {lat != null && lng != null ? (
                    <NavigateButtons lat={lat} lng={lng} />
                  ) : null}
                  <StatusBadge status={incident.status} />
                </div>
              </article>
            );
          })
        )}
      </div>
    </AppShell>
  );
}
