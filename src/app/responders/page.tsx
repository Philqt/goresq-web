"use client";

import { FormEvent, useEffect, useState } from "react";
import { Phone, Smartphone } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AgencyBadge } from "@/components/AgencyBadge";
import { useAuth } from "@/components/AuthProvider";
import { AGENCIES, AGENCY_META, type Agency } from "@/lib/agency";
import { supabase } from "@/lib/supabase";
import type { Responder } from "@/lib/types";

const UNITS = ["Rescue", "Medical", "Fire", "Police", "MDRRMO", "Ambulance"];

const emptyForm = {
  full_name: "",
  phone_number: "",
  unit: "Rescue",
  agency: "MDRRMO",
  quick_info: "",
};

export default function RespondersPage() {
  const [responders, setResponders] = useState<Responder[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [agencyFilter, setAgencyFilter] = useState<Agency | "all">("all");
  const { isAdmin } = useAuth();

  async function load() {
    const { data } = await supabase
      .from("responders")
      .select("*")
      .order("unit", { ascending: true })
      .order("full_name", { ascending: true });
    setResponders((data as Responder[]) ?? []);
  }

  useEffect(() => {
    load();
    const channel = supabase
      .channel("admin-responders")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "responders" },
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

    if (!form.full_name.trim() || !form.phone_number.trim()) {
      setError("Name and phone number are required.");
      return;
    }

    setSaving(true);
    const payload = {
      full_name: form.full_name.trim(),
      phone_number: form.phone_number.trim(),
      unit: form.unit,
      agency: form.agency,
      quick_info: form.quick_info.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const save = (body: Record<string, unknown>) =>
      editingId
        ? supabase.from("responders").update(body).eq("id", editingId)
        : supabase.from("responders").insert({ ...body, is_active: true });

    let { error: saveError } = await save(payload);
    if (saveError && /agency/i.test(saveError.message)) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { agency: _agency, ...legacy } = payload;
      ({ error: saveError } = await save(legacy));
    }
    setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setForm(emptyForm);
    setEditingId(null);
    load();
  }

  async function toggleActive(item: Responder) {
    await supabase
      .from("responders")
      .update({ is_active: !item.is_active, updated_at: new Date().toISOString() })
      .eq("id", item.id);
    load();
  }

  async function removeResponder(id: string) {
    if (!window.confirm("Remove this responder from the resident directory?")) {
      return;
    }
    await supabase.from("responders").delete().eq("id", id);
    if (editingId === id) {
      setForm(emptyForm);
      setEditingId(null);
    }
    load();
  }

  function startEdit(item: Responder) {
    setEditingId(item.id);
    setForm({
      full_name: item.full_name,
      phone_number: item.phone_number,
      unit: item.unit,
      agency: item.agency || "MDRRMO",
      quick_info: item.quick_info || "",
    });
  }

  return (
    <AppShell
      title="Agencies & Units"
      subtitle="MDRRMO, BFP and PNP units — dispatch targets and resident hotlines"
    >
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {AGENCIES.map((code) => {
          const meta = AGENCY_META[code];
          const units = responders.filter((item) => (item.agency || "MDRRMO") === code);
          const withApp = units.filter((item) => item.profile_id).length;
          const active = agencyFilter === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => setAgencyFilter(active ? "all" : code)}
              className={`card-shadow relative overflow-hidden rounded-[20px] border bg-white p-5 text-left transition hover:-translate-y-0.5 ${
                active ? "border-2" : "border-line"
              }`}
              style={active ? { borderColor: meta.color } : undefined}
            >
              <span className="absolute inset-x-0 top-0 h-1.5" style={{ backgroundColor: meta.color }} />
              <div className="flex items-center justify-between">
                <p className="text-2xl font-extrabold text-ink">{code}</p>
                <span
                  className="rounded-full px-2.5 py-1 text-[11px] font-extrabold"
                  style={{ backgroundColor: meta.soft, color: meta.ink }}
                >
                  {units.filter((item) => item.is_active).length} active
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-muted">{meta.name}</p>
              <p className="mt-3 flex items-center gap-1.5 text-xs font-bold text-ink">
                <Smartphone size={13} /> {withApp} with app login · {units.length} units
              </p>
            </button>
          );
        })}
      </div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c7dcf7] bg-[#f4f8fe] px-4 py-3 text-sm text-ink">
        <p>
          <b>Responder app login:</b> create a <b>Responder</b> account with its agency so
          the unit receives dispatches on the GORESQ app.
        </p>
        {isAdmin ? (
          <Link href="/users" className="rounded-xl bg-brand px-3.5 py-2 text-xs font-extrabold text-white">
            Create responder login
          </Link>
        ) : null}
      </div>
      <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <form
          onSubmit={onSubmit}
          className="card-shadow h-fit rounded-2xl border border-line bg-white p-5"
        >
          <h2 className="text-base font-extrabold text-ink">
            {editingId ? "Update responder" : "Add responder"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Residents see this on Home and after they send SOS.
          </p>

          <label className="mt-5 block text-xs font-bold uppercase tracking-wide text-muted">
            Full name
          </label>
          <input
            className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
            value={form.full_name}
            onChange={(event) =>
              setForm((current) => ({ ...current, full_name: event.target.value }))
            }
            placeholder="e.g. Rescue Team Alpha"
          />

          <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-muted">
            Phone number
          </label>
          <input
            className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
            value={form.phone_number}
            onChange={(event) =>
              setForm((current) => ({ ...current, phone_number: event.target.value }))
            }
            placeholder="09171234567 or 911"
          />

          <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-muted">
            Agency
          </label>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {AGENCIES.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    agency: code,
                    unit: code === "BFP" ? "Fire" : code === "PNP" ? "Police" : current.unit,
                  }))
                }
                className={`rounded-xl border-2 py-2 text-sm font-extrabold ${
                  form.agency === code ? "" : "border-line text-muted"
                }`}
                style={
                  form.agency === code
                    ? { borderColor: AGENCY_META[code].color, backgroundColor: AGENCY_META[code].soft, color: AGENCY_META[code].ink }
                    : undefined
                }
              >
                {code}
              </button>
            ))}
          </div>

          <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-muted">
            Unit type
          </label>
          <select
            className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
            value={form.unit}
            onChange={(event) =>
              setForm((current) => ({ ...current, unit: event.target.value }))
            }
          >
            {UNITS.map((unit) => (
              <option key={unit}>{unit}</option>
            ))}
          </select>

          <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-muted">
            Quick info
          </label>
          <textarea
            className="brand-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
            rows={3}
            value={form.quick_info}
            onChange={(event) =>
              setForm((current) => ({ ...current, quick_info: event.target.value }))
            }
            placeholder="Duty hours, coverage, or what to say when calling"
          />

          {error ? <p className="mt-3 text-sm font-semibold text-[#E53E3E]">{error}</p> : null}

          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : editingId ? "Save changes" : "Publish to residents"}
            </button>
            {editingId ? (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(emptyForm);
                }}
                className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-ink"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>

        <section className="grid gap-3">
          {responders.filter((item) => agencyFilter === "all" || (item.agency || "MDRRMO") === agencyFilter).length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-line bg-white px-8 py-10 text-center">
              <p className="text-lg font-bold text-ink">No responders yet</p>
              <p className="mt-2 text-sm text-[#94a3b8]">
                Add a unit and phone number. Residents can tap it to dial.
              </p>
            </div>
          ) : (
            responders
              .filter((item) => agencyFilter === "all" || (item.agency || "MDRRMO") === agencyFilter)
              .map((item) => (
              <article
                key={item.id}
                className="card-shadow rounded-2xl border border-line bg-white p-4"
              >
                <div className="flex items-start gap-3">
                  <div
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white"
                    style={{ backgroundColor: AGENCY_META[(item.agency as Agency) || "MDRRMO"]?.color ?? "#0b3b8c" }}
                  >
                    <Phone size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-extrabold text-ink">{item.full_name}</p>
                      <AgencyBadge agency={item.agency || "MDRRMO"} />
                      <span className="rounded-md bg-brand-soft px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-brand">
                        {item.unit}
                      </span>
                      {item.profile_id ? (
                        <span className="rounded-md bg-[#f0fdf4] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#15803d]">
                          APP LOGIN
                        </span>
                      ) : null}
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wide ${
                          item.is_active
                            ? "bg-[#ecfdf5] text-[#047857]"
                            : "bg-[#f1f5f9] text-[#64748b]"
                        }`}
                      >
                        {item.is_active ? "VISIBLE" : "HIDDEN"}
                      </span>
                    </div>
                    {item.quick_info ? (
                      <p className="mt-1 text-sm text-muted">{item.quick_info}</p>
                    ) : null}
                    <a
                      href={`tel:${item.phone_number.replace(/[^\d+]/g, "")}`}
                      className="mt-2 inline-flex text-sm font-extrabold text-brand"
                    >
                      {item.phone_number}
                    </a>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#f1f5f9] pt-3">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-ink"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(item)}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-ink"
                  >
                    {item.is_active ? "Hide from residents" : "Show to residents"}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeResponder(item.id)}
                    className="rounded-lg px-3 py-1.5 text-xs font-bold text-[#E53E3E]"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))
          )}
        </section>
      </div>
    </AppShell>
  );
}
