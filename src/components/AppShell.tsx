"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  BrainCircuit,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  PhoneCall,
  PhoneIncoming,
  Settings,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { useAuth } from "./AuthProvider";

const NAV = [
  { href: "/dashboard", label: "Command Center", icon: LayoutDashboard },
  { href: "/operations", label: "Live Map", icon: MapPinned },
  { href: "/analytics", label: "Decision Support", icon: BrainCircuit },
  { href: "/reports", label: "Incident Reports", icon: ClipboardList },
  { href: "/calls", label: "Call Log", icon: PhoneIncoming },
  { href: "/responders", label: "Agencies & Units", icon: PhoneCall },
  { href: "/users", label: "Personnel", icon: Users, adminOnly: true },
  { href: "/settings", label: "Settings", icon: Settings, adminOnly: true },
];

function isAdminOnlyPath(pathname: string) {
  return pathname.startsWith("/users") || pathname.startsWith("/settings");
}

type AppShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export function AppShell({ title, subtitle, children }: AppShellProps) {
  const { isLoading, session, profile, isStaff, isAdmin, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const blocked = isStaff && !isAdmin && isAdminOnlyPath(pathname);

  useEffect(() => {
    if (!isLoading && !session) {
      router.replace("/login");
    }
  }, [isLoading, session, router]);

  useEffect(() => {
    if (!isLoading && blocked) {
      router.replace("/dashboard");
    }
  }, [isLoading, blocked, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (isLoading || !session || blocked) {
    return (
      <div className="grid min-h-screen place-items-center bg-page text-muted">
        Loading GORESQ...
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="grid min-h-screen place-items-center bg-page px-6">
        <div className="card-shadow max-w-md rounded-[20px] border border-line bg-white p-8 text-center">
          <BrandMark size={72} />
          <h1 className="mt-4 text-xl font-extrabold tracking-wide text-brand">
            Personnel access only
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            This website is for MDRRMO admin and responders. Residents should
            use the GORESQ mobile app.
          </p>
          <button
            type="button"
            onClick={() => signOut()}
            className="mt-6 rounded-[10px] bg-brand px-4 py-2.5 text-sm font-bold text-white"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pb-6 pt-6">
        <div className="rounded-2xl bg-white/10 p-1.5">
          <BrandMark size={40} />
        </div>
        <div>
          <p className="text-[13px] font-extrabold tracking-wide text-white">
            GORESQ M&apos;LANG
          </p>
          <p className="text-[11px] text-white/60">MDRRMO · BFP · PNP Command</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {NAV.filter((item) => !item.adminOnly || isAdmin).map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                active
                  ? "bg-white text-brand shadow-[0_8px_20px_rgba(0,0,0,0.18)]"
                  : "text-white/75 hover:translate-x-0.5 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon size={18} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-4">
        <p className="truncate text-sm font-bold text-white">
          {profile?.full_name || "Admin"}
        </p>
        <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-white/50">
          {profile?.role || "staff"}
        </p>
        <button
          type="button"
          onClick={() => signOut()}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold text-white hover:bg-white/15"
        >
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-page lg:flex">
      <aside className="hidden w-[272px] shrink-0 bg-[radial-gradient(120%_60%_at_0%_0%,#1d4ed8_0%,transparent_60%),linear-gradient(180deg,#0b3b8c_0%,#061f4d_100%)] lg:fixed lg:inset-y-0 lg:flex lg:flex-col">
        {sidebar}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 h-full w-[272px] bg-[linear-gradient(180deg,#0b3b8c_0%,#082d6b_100%)] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-2 text-white/80"
            >
              <X size={20} />
            </button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="min-h-screen flex-1 lg:pl-[272px]">
        <header className="sticky top-0 z-30 border-b border-line bg-white/80 backdrop-blur-xl">
          <div className="flex items-center gap-3 px-4 py-4 sm:px-8">
            <button
              type="button"
              className="rounded-xl border border-line p-2 text-brand lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-brand">
                Live operations
              </p>
              <h1 className="truncate text-xl font-extrabold text-ink sm:text-2xl">
                {title}
              </h1>
              <p className="truncate text-sm text-muted">
                {subtitle || `Welcome back, ${profile?.full_name || "Admin"}`}
              </p>
            </div>
            <span className="hidden items-center gap-2 rounded-full bg-[#ecfdf5] px-3 py-1.5 text-xs font-bold text-[#047857] sm:inline-flex">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#10b981]" />
              Realtime
            </span>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
