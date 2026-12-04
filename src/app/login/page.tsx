"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const { session, isLoading, signIn } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && session) {
      router.replace("/dashboard");
    }
  }, [isLoading, session, router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }

    setSubmitting(true);
    const result = await signIn(email.trim(), password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    router.replace("/dashboard");
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-brand">
      <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -left-20 bottom-10 h-64 w-64 rounded-full bg-white/5" />

      <div className="relative grid min-h-screen place-items-center px-5 py-10">
        <form
          onSubmit={onSubmit}
          className="card-shadow w-full max-w-[420px] rounded-[24px] border border-white/15 bg-white p-8"
        >
          <div className="mb-7 text-center">
            <div className="mx-auto mb-4 flex h-[88px] w-[88px] items-center justify-center rounded-3xl bg-brand-soft">
              <BrandMark size={72} />
            </div>
            <p className="text-[11px] font-extrabold uppercase tracking-[1.6px] text-brand">
              MDRRMO Command Center
            </p>
            <h1 className="mt-2 text-[22px] font-extrabold tracking-wide text-brand">
              GORESQ M&apos;LANG
            </h1>
            <p className="mt-1.5 text-[13px] leading-[19px] text-muted">
              Personnel access for incident monitoring
            </p>
          </div>

          <div className="space-y-3">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="brand-input w-full rounded-[12px] px-4 py-[15px] text-base"
              placeholder="Email address"
              autoComplete="email"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="brand-input w-full rounded-[12px] px-4 py-[15px] text-base"
              placeholder="Password"
              autoComplete="current-password"
            />

            {error ? (
              <p className="rounded-[10px] bg-red-50 px-3 py-2 text-sm text-red-600">
                {error}
              </p>
            ) : null}

            <button
              type="button"
              className="w-full text-right text-sm font-bold text-brand"
              onClick={async () => {
                if (!email.trim()) {
                  setError("Enter your email first, then tap Forgot password.");
                  return;
                }
                const result = await supabase.auth.resetPasswordForEmail(email.trim());
                setError(result.error?.message ?? null);
                if (!result.error) {
                  setError(null);
                  alert("Reset email sent if this account exists.");
                }
              }}
            >
              Forgot password?
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 w-full rounded-[12px] bg-brand py-[15px] text-[17px] font-bold text-white shadow-[0_3px_6px_rgba(11,59,140,0.3)] disabled:bg-[#91bcf7] disabled:shadow-none"
            >
              {submitting ? "Signing in..." : "Log In"}
            </button>
          </div>

          <p className="mt-8 text-center text-xs leading-[18px] text-muted">
            For MDRRMO personnel accounts only. Residents use the GORESQ app.
          </p>
          <p className="mt-2 text-center text-[11px] text-[#bec3c9]">
            © 2026 MDRRMO M&apos;lang, North Cotabato
          </p>
        </form>
      </div>
    </div>
  );
}
