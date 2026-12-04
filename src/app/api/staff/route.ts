import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret =
    process.env.SUPABASE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secret) return null;
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(request: Request) {
  const supabaseAdmin = adminClient();
  if (!supabaseAdmin) {
    return NextResponse.json(
      {
        error:
          "Add SUPABASE_SECRET to goresq-web/.env.local (server only) to create staff accounts.",
      },
      { status: 501 },
    );
  }

  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) {
    return NextResponse.json({ error: "Sign in as admin to create staff." }, { status: 401 });
  }

  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Session expired. Sign in again." }, { status: 401 });
  }

  const { data: caller } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (caller?.role !== "admin") {
    return NextResponse.json(
      { error: "Only admin can create personnel accounts." },
      { status: 403 },
    );
  }

  const body = await request.json();
  const email = String(body.email || "").trim();
  const password = String(body.password || "").trim();
  const fullName = String(body.full_name || "").trim();
  const phone = String(body.phone_number || "").trim();
  const role =
    body.role === "admin" ? "admin" : body.role === "responder" ? "responder" : "staff";
  const agency = ["MDRRMO", "BFP", "PNP"].includes(String(body.agency))
    ? String(body.agency)
    : null;
  const unitName = String(body.unit_name || "").trim();

  if (role === "responder" && !agency) {
    return NextResponse.json(
      { error: "Choose the responder's agency (MDRRMO, BFP, or PNP)." },
      { status: 400 },
    );
  }

  if (!email || password.length < 6 || !fullName) {
    return NextResponse.json(
      { error: "Name, email, and a password of at least 6 characters are required." },
      { status: 400 },
    );
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, phone_number: phone },
  });

  if (error || !data.user) {
    return NextResponse.json(
      { error: error?.message || "Could not create account." },
      { status: 400 },
    );
  }

  const stamp = new Date().toISOString();
  const profileRow = {
    id: data.user.id,
    full_name: fullName,
    phone_number: phone || null,
    role,
    agency: role === "responder" ? agency : null,
    updated_at: stamp,
  };
  const { error: profileError } = await supabaseAdmin.from("profiles").upsert(profileRow);
  if (profileError && /agency/i.test(profileError.message)) {
    return NextResponse.json(
      { error: "Run supabase/multi_agency_dss.sql first, then try again." },
      { status: 400 },
    );
  }

  if (role === "responder") {
    // Every responder login is also a dispatchable unit in the directory.
    await supabaseAdmin.from("responders").insert({
      full_name: unitName || fullName,
      phone_number: phone || "N/A",
      unit: agency === "BFP" ? "Fire" : agency === "PNP" ? "Police" : "Rescue",
      agency,
      profile_id: data.user.id,
      quick_info: unitName ? `Team lead: ${fullName}` : null,
      is_active: true,
      updated_at: stamp,
    });
  }

  return NextResponse.json({ ok: true, id: data.user.id });
}
