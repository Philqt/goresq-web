"use client";

import { FormEvent, useEffect, useState } from "react";
import { MapPin, Radio, Shield } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/lib/supabase";
import { DEFAULT_SETTINGS, type SystemSettings } from "@/lib/settings";

export default function SettingsPage() {
  const [form, setForm] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const { data } = await supabase
      .from("system_settings")
      .select("*")
      .eq("id", "default")
      .maybeSingle();
    if (data) {
      setForm({
        ...DEFAULT_SETTINGS,
        ...data,
        radius_km: Number(data.radius_km),
        center_lat: Number(data.center_lat),
        center_lng: Number(data.center_lng),
      });
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    const channel = supabase
      .channel("admin-settings")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "system_settings" },
        () => {
          load();
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const radius = Number(form.radius_km);
    const lat = Number(form.center_lat);
    const lng = Number(form.center_lng);
    if (!form.coverage_name.trim() || !form.hq_name.trim()) {
      setError("Coverage and headquarters names are required.");
      return;
    }
    if (!Number.isFinite(radius) || radius < 5 || radius > 200) {
      setError("Radius must be between 5 and 200 km.");
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError("Enter a valid headquarters map point.");
      return;
    }

    setSaving(true);
    const { error: saveError } = await supabase
      .from("system_settings")
      .update({
        coverage_name: form.coverage_name.trim(),
        hq_name: form.hq_name.trim(),
        center_lat: lat,
        center_lng: lng,
        radius_km: radius,
        updated_at: new Date().toISOString(),
      })
      .eq("id", "default");
    setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }
    setMessage("Settings saved. Residents see the new coverage radius live.");
  }

  return (
    <AppShell
      title="System Settings"
      subtitle="Only controls that exist in GORESQ today"
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <form
          onSubmit={onSubmit}
          className="card-shadow rounded-2xl border border-line bg-white p-5"
        >
          <div className="mb-5 flex items-center gap-2">
            <MapPin size={18} className="text-brand" />
            <h2 className="text-base font-extrabold text-ink">
              Coverage radius
            </h2>
          </div>
          <p className="text-sm leading-6 text-muted">
            This project is for <strong>North Cotabato</strong> only. Residents
            outside the radius cannot send SOS or reports.
          </p>

          {loading ? (
            <p className="mt-6 text-sm text-muted">Loading settings...</p>
          ) : (
            <>
              <label className="mt-5 block text-xs font-bold uppercase tracking-wide text-muted">
                Coverage area
              </label>
              <input
                className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
                value={form.coverage_name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    coverage_name: event.target.value,
                  }))
                }
              />

              <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-muted">
                Headquarters
              </label>
              <input
                className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
                value={form.hq_name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, hq_name: event.target.value }))
                }
              />

              <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-muted">
                Radius (km)
              </label>
              <input
                type="number"
                min={5}
                max={200}
                step={1}
                className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
                value={form.radius_km}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    radius_km: Number(event.target.value),
                  }))
                }
              />
              <input
                type="range"
                min={5}
                max={200}
                value={form.radius_km}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    radius_km: Number(event.target.value),
                  }))
                }
                className="mt-3 w-full accent-[#0b3b8c]"
              />
              <p className="mt-2 text-sm font-semibold text-brand">
                {form.radius_km} km from {form.hq_name || "headquarters"}
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-muted">
                    Center latitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
                    value={form.center_lat}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        center_lat: Number(event.target.value),
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-muted">
                    Center longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
                    value={form.center_lng}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        center_lng: Number(event.target.value),
                      }))
                    }
                  />
                </div>
              </div>

              {error ? (
                <p className="mt-4 text-sm font-semibold text-[#E53E3E]">{error}</p>
              ) : null}
              {message ? (
                <p className="mt-4 text-sm font-semibold text-[#047857]">{message}</p>
              ) : null}

              <button
                type="submit"
                disabled={saving}
                className="mt-5 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save coverage"}
              </button>
            </>
          )}
        </form>

        <aside className="grid h-fit gap-4">
          <section className="card-shadow rounded-2xl border border-line bg-white p-5">
            <div className="mb-3 flex items-center gap-2">
              <Shield size={18} className="text-brand" />
              <h2 className="text-base font-extrabold text-ink">In this system</h2>
            </div>
            <ul className="space-y-2 text-sm text-muted">
              <li>App: GORESQ M&apos;LANG</li>
              <li>Office: MDRRMO M&apos;lang</li>
              <li>Area: North Cotabato</li>
              <li>Roles: Admin, staff, resident</li>
              <li>Modules: SOS, reports, responders, residents</li>
            </ul>
          </section>
          <section className="card-shadow rounded-2xl border border-line bg-white p-5">
            <div className="mb-3 flex items-center gap-2">
              <Radio size={18} className="text-[#10b981]" />
              <h2 className="text-base font-extrabold text-ink">Live sync</h2>
            </div>
            <p className="text-sm leading-6 text-muted">
              Radius changes apply to the mobile app in realtime. No extra
              switches — only coverage is configurable.
            </p>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
