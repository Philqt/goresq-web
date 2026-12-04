"use client";

import { FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";
import { AGENCIES, agencyMeta } from "@/lib/agency";
import type { UserProfile, UserRole } from "@/lib/types";

const STAFF_ROLES: UserRole[] = ["admin", "staff", "responder"];

export default function UsersPage() {
  const { session } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"staff" | "residents">("staff");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone_number: "",
    password: "",
    role: "staff" as UserRole,
    agency: "MDRRMO",
    unit_name: "",
  });

  async function load() {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });
    setUsers((data as UserProfile[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const staff = users.filter((user) => STAFF_ROLES.includes(user.role));
  const residents = users.filter((user) => user.role === "resident");
  const visible = tab === "staff" ? staff : residents;

  async function createStaff(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setSaving(true);
    const response = await fetch("/api/staff", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token || ""}`,
      },
      body: JSON.stringify(form),
    });
    const payload = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(payload.error || "Could not create staff account.");
      return;
    }
    setMessage(
      form.role === "responder"
        ? `${form.agency} responder created. They log in on the GORESQ app to receive dispatches.`
        : "Staff account created. They can log in on web and the app.",
    );
    setForm({
      full_name: "",
      email: "",
      phone_number: "",
      password: "",
      role: "staff",
      agency: "MDRRMO",
      unit_name: "",
    });
    load();
  }

  async function setRole(user: UserProfile, role: UserRole) {
    await supabase
      .from("profiles")
      .update({ role, updated_at: new Date().toISOString() })
      .eq("id", user.id);
    load();
  }

  async function makeResponder(user: UserProfile, agency: string) {
    setError(null);
    setMessage(null);
    const stamp = new Date().toISOString();
    const { error: roleError } = await supabase
      .from("profiles")
      .update({ role: "responder", agency, updated_at: stamp })
      .eq("id", user.id);
    if (roleError) {
      setError(
        /agency/i.test(roleError.message)
          ? "Run supabase/multi_agency_dss.sql first, then try again."
          : roleError.message,
      );
      return;
    }
    // Also list them as a dispatchable unit (once).
    const { data: existing } = await supabase
      .from("responders")
      .select("id")
      .eq("profile_id", user.id)
      .maybeSingle();
    if (existing) {
      await supabase.from("responders").update({ agency, updated_at: stamp }).eq("id", existing.id);
    } else {
      await supabase.from("responders").insert({
        full_name: user.full_name || "Responder",
        phone_number: user.phone_number || "N/A",
        unit: agency === "BFP" ? "Fire" : agency === "PNP" ? "Police" : "Rescue",
        agency,
        profile_id: user.id,
        is_active: true,
        updated_at: stamp,
      });
    }
    setMessage(`${user.full_name || "User"} is now a ${agency} responder. They will see the responder screen on next app open.`);
    load();
  }

  return (
    <AppShell
      title="Personnel"
      subtitle="Create staff accounts or promote residents"
    >
      <form
        onSubmit={createStaff}
        className="card-shadow mb-6 rounded-2xl border border-line bg-white p-5"
      >
        <h2 className="text-base font-extrabold text-ink">Create staff account</h2>
        <p className="mt-1 text-sm text-muted">
          Issues an MDRRMO personnel login. Requires SUPABASE_SECRET in the
          website .env.local (server only).
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input
            className="brand-input rounded-xl px-3 py-2.5 text-sm"
            placeholder="Full name"
            value={form.full_name}
            onChange={(event) =>
              setForm((current) => ({ ...current, full_name: event.target.value }))
            }
          />
          <input
            className="brand-input rounded-xl px-3 py-2.5 text-sm"
            placeholder="Email"
            type="email"
            value={form.email}
            onChange={(event) =>
              setForm((current) => ({ ...current, email: event.target.value }))
            }
          />
          <input
            className="brand-input rounded-xl px-3 py-2.5 text-sm"
            placeholder="Phone 09XXXXXXXXX"
            value={form.phone_number}
            onChange={(event) =>
              setForm((current) => ({ ...current, phone_number: event.target.value }))
            }
          />
          <input
            className="brand-input rounded-xl px-3 py-2.5 text-sm"
            placeholder="Temporary password"
            type="password"
            value={form.password}
            onChange={(event) =>
              setForm((current) => ({ ...current, password: event.target.value }))
            }
          />
          <select
            className="brand-input rounded-xl px-3 py-2.5 text-sm"
            value={form.role}
            onChange={(event) =>
              setForm((current) => ({ ...current, role: event.target.value as UserRole }))
            }
          >
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
            <option value="responder">Responder (BFP / PNP / MDRRMO)</option>
          </select>
          {form.role === "responder" ? (
            <>
              <select
                className="brand-input rounded-xl px-3 py-2.5 text-sm"
                value={form.agency}
                onChange={(event) =>
                  setForm((current) => ({ ...current, agency: event.target.value }))
                }
              >
                {AGENCIES.map((agency) => (
                  <option key={agency} value={agency}>
                    {agency}
                  </option>
                ))}
              </select>
              <input
                className="brand-input rounded-xl px-3 py-2.5 text-sm sm:col-span-2"
                placeholder="Unit name (optional), e.g. BFP M'lang Engine 1"
                value={form.unit_name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, unit_name: event.target.value }))
                }
              />
            </>
          ) : null}
        </div>
        {error ? <p className="mt-3 text-sm font-semibold text-[#E53E3E]">{error}</p> : null}
        {message ? <p className="mt-3 text-sm font-semibold text-[#047857]">{message}</p> : null}
        <button
          type="submit"
          disabled={saving}
          className="mt-4 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
        >
          {saving ? "Creating..." : "Create personnel account"}
        </button>
      </form>

      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setTab("staff")}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            tab === "staff" ? "bg-brand text-white" : "border border-line bg-white"
          }`}
        >
          Staff ({staff.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("residents")}
          className={`rounded-full px-4 py-2 text-sm font-semibold ${
            tab === "residents" ? "bg-brand text-white" : "border border-line bg-white"
          }`}
        >
          Residents ({residents.length})
        </button>
      </div>

      {loading ? (
        <div className="card-shadow rounded-2xl border border-line bg-white p-8 text-muted">
          Loading users...
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-line bg-white px-8 py-10 text-center text-muted">
          No {tab} found.
        </div>
      ) : (
        <div className="grid gap-3">
          {visible.map((user) => (
            <article
              key={user.id}
              className="card-shadow rounded-2xl border border-line bg-white p-4"
            >
              <div className="mb-4 flex items-center gap-3.5">
                {user.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatar_url}
                    alt=""
                    className="h-12 w-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-soft font-bold text-brand">
                    {(user.full_name || "U").charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink">
                    {user.full_name || "Unnamed User"}
                  </p>
                  <span
                    className={`mt-1 inline-block rounded-md px-2 py-1 text-[10px] font-extrabold tracking-wide ${
                      user.role === "admin"
                        ? "bg-amber-50 text-amber-600"
                        : "bg-brand-soft text-brand"
                    }`}
                  >
                    {user.role.toUpperCase()}
                  </span>
                  {user.role === "responder" && agencyMeta(user.agency) ? (
                    <span
                      className="ml-1.5 mt-1 inline-block rounded-md px-2 py-1 text-[10px] font-extrabold tracking-wide"
                      style={{
                        backgroundColor: agencyMeta(user.agency)!.soft,
                        color: agencyMeta(user.agency)!.ink,
                      }}
                    >
                      {user.agency}
                    </span>
                  ) : null}
                </div>
              </div>
              {user.phone_number ? (
                <a
                  href={`tel:${user.phone_number.replace(/[^\d+]/g, "")}`}
                  className="text-[13px] font-extrabold text-brand"
                >
                  {user.phone_number}
                </a>
              ) : (
                <p className="text-[13px] font-medium text-muted">No phone number</p>
              )}
              <p className="mt-2 text-[13px] font-medium text-muted">
                Joined: {new Date(user.created_at).toLocaleDateString()}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  aria-label="Make responder"
                  value=""
                  onChange={(event) => {
                    if (event.target.value) makeResponder(user, event.target.value);
                  }}
                  className="rounded-lg border border-line bg-white px-2 py-1.5 text-xs font-bold text-ink"
                >
                  <option value="">
                    {user.role === "responder" ? "Change agency…" : "Make responder…"}
                  </option>
                  {AGENCIES.map((agency) => (
                    <option key={agency} value={agency}>
                      {agency}
                    </option>
                  ))}
                </select>
                {user.role === "resident" ? (
                  <button
                    type="button"
                    onClick={() => setRole(user, "staff")}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs font-bold"
                  >
                    Promote to staff
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRole(user, "resident")}
                    className="rounded-lg border border-line px-3 py-1.5 text-xs font-bold"
                  >
                    Set as resident
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
