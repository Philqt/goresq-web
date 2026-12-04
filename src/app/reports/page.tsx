"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { StatusBadge } from "@/components/StatusBadge";
import { AgencyBadge, PriorityBadge } from "@/components/AgencyBadge";
import { scorePriority } from "@/lib/dss";
import { supabase } from "@/lib/supabase";
import { STATUS_FILTERS, type StatusFilter } from "@/lib/status";
import { downloadOpenCasesWorkbook } from "@/lib/export-incidents";
import { incidentPhoto, isHotlineIncident, type Incident } from "@/lib/types";

export default function ReportsPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [openPhoto, setOpenPhoto] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      let query = supabase
        .from("incidents")
        .select("*")
        .order("created_at", { ascending: false });

      if (filter === "pending") {
        query = query.in("status", ["pending", "verified"]);
      } else if (filter !== "all") {
        query = query.eq("status", filter);
      }

      const { data } = await query;
      setIncidents((data as Incident[]) ?? []);
    }

    load();
    const channel = supabase
      .channel("admin-reports-list")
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
  }, [filter]);

  return (
    <AppShell
      title="Incident Reports"
      subtitle="Manage and monitor all incoming reports"
    >
      <div className="mb-4 flex justify-end gap-2">
        <Link
          href="/calls"
          className="rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold text-brand"
        >
          Log a call
        </Link>
        <button
          type="button"
          onClick={() => downloadOpenCasesWorkbook(incidents)}
          className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white"
        >
          Export Excel (.xlsx)
        </button>
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`rounded-full border px-4 py-2 text-sm font-semibold capitalize ${
              filter === item
                ? "border-brand bg-brand text-white"
                : "border-line bg-white text-ink hover:border-brand/40"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {incidents.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-line bg-white px-8 py-10 text-center">
          <p className="text-lg font-bold text-ink">No Reports Found</p>
          <p className="mt-2 text-sm text-[#94a3b8]">
            There are no {filter !== "all" ? filter : ""} incidents at the
            moment.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {incidents.map((incident) => {
            const photo = incidentPhoto(incident);
            return (
              <article
                key={incident.id}
                className="card-shadow rounded-2xl border border-line bg-white p-4"
              >
                <div className="flex gap-4">
                  {photo ? (
                    <button
                      type="button"
                      onClick={() => setOpenPhoto(photo)}
                      className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#e2e8f0]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-slate-950/55 py-1 text-[10px] font-bold text-white">
                        VIEW
                      </span>
                    </button>
                  ) : (
                    <div className="grid h-24 w-24 shrink-0 place-items-center rounded-xl bg-[#f1f5f9] text-xs font-bold text-muted">
                      No photo
                    </div>
                  )}
                  <Link href={`/reports/${incident.id}`} className="min-w-0 flex-1">
                    <div className="mb-2 flex items-start justify-between gap-4">
                      <p className="font-bold text-ink">
                        {incident.incident_type}
                        {isHotlineIncident(incident) ? (
                          <span className="ml-2 text-[10px] font-extrabold uppercase tracking-wide text-brand">
                            Hotline
                          </span>
                        ) : null}
                      </p>
                      <StatusBadge status={incident.status} />
                    </div>
                    <p className="line-clamp-2 text-sm leading-5 text-muted">
                      {incident.description || "No additional details provided."}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-muted">
                      {incident.status !== "resolved" ? (
                        <PriorityBadge level={scorePriority(incident).level} />
                      ) : null}
                      <AgencyBadge agency={incident.assigned_agency} />
                      <span>{new Date(incident.created_at).toLocaleString()}</span>
                    </div>
                  </Link>
                </div>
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
