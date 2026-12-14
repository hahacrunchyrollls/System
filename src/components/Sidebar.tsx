"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logoutAction } from "@/app/actions/auth";
import { BrandLogo } from "@/components/BrandLogo";
import { Icon, type IconName } from "@/components/icons";
import { canView, ROLE_LABELS, type ModuleKey, type Role } from "@/lib/roles";
import type { SessionUser } from "@/lib/types";

const NAV: Array<{
  key: ModuleKey;
  href: string;
  label: string;
  icon: IconName;
}> = [
  { key: "dashboard", href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { key: "orders", href: "/orders", label: "Orders", icon: "orders" },
  { key: "customers", href: "/customers", label: "Customers", icon: "users" },
  { key: "inventory", href: "/inventory", label: "Inventory", icon: "inventory" },
  {
    key: "procurement",
    href: "/procurement",
    label: "Procurement",
    icon: "procurement",
  },
  {
    key: "receiving",
    href: "/receiving",
    label: "Receiving & QC",
    icon: "receiving",
  },
  { key: "rental", href: "/rental", label: "Dispatch", icon: "rental" },
  {
    key: "maintenance",
    href: "/maintenance",
    label: "Maintenance",
    icon: "maintenance",
  },
  {
    key: "employees",
    href: "/employees",
    label: "Employees",
    icon: "employees",
  },
  {
    key: "service",
    href: "/service",
    label: "Customer Service",
    icon: "service",
  },
  { key: "finance", href: "/finance", label: "Finance", icon: "dashboard" },
  { key: "users", href: "/users", label: "User Accounts", icon: "users" },
];

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <BrandLogo size={compact ? 34 : 38} />
      <span className="leading-tight">
        <span className="block text-[15px] font-bold tracking-tight text-white">
          CoreSync
        </span>
        {!compact ? (
          <span className="block text-[10px] font-semibold tracking-[0.22em] text-amber-400">
            Furniture Operations
          </span>
        ) : null}
      </span>
    </div>
  );
}

function UserCard({ user }: { user: SessionUser }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.09] to-white/[0.02] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/profile-40.png"
          alt="Profile"
          width={40}
          height={40}
          className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white/10"
          draggable={false}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-white">
            {user.full_name}
          </p>
          <p className="truncate text-[10px] text-slate-400">
            {ROLE_LABELS[user.role as Role] ?? user.role}
          </p>
        </div>
      </div>

      <form action={logoutAction} className="mt-3">
        <button
          type="submit"
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 py-2 text-[11px] font-semibold tracking-wide text-slate-300 transition hover:border-red-400/30 hover:bg-red-500/10 hover:text-red-200"
        >
          <Icon name="logout" className="h-3.5 w-3.5" />
          Sign out
        </button>
      </form>
    </div>
  );
}

export function Sidebar({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const items = NAV.filter((item) => canView(user.role, item.key));

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="animate-slide-left fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-[#11142b] px-4 py-5 lg:flex">
        <div className="px-1">
          <Brand />
        </div>

        <nav className="mt-7 flex-1 space-y-1 overflow-x-hidden overflow-y-auto">
          <p className="px-2 pb-1 text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase">
            Modules
          </p>
          {items.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.key}
                href={item.href}
                prefetch
                className={`nav-item ${active ? "nav-item-active" : ""}`}
              >
                <Icon name={item.icon} className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-4">
          <UserCard user={user} />
          <p className="mt-3 px-1 text-center text-[9px] leading-relaxed text-slate-500">
            CoreSync Furniture Corporation
          </p>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="animate-slide-down sticky top-0 z-30 border-b border-white/10 bg-[#11142b] lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/10"
            >
              <Icon name="menu" className="h-5 w-5" />
            </button>
            <Brand compact />
          </div>
        </div>
      </header>

      {/* Mobile navigation drawer */}
      {menuOpen ? (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            aria-label="Close navigation menu"
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
          />
          <div className="animate-slide-left relative flex h-full w-72 max-w-[82%] flex-col bg-[#11142b] px-4 py-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <Brand />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <nav className="mt-6 flex-1 space-y-1 overflow-y-auto">
              <p className="px-2 pb-1 text-[10px] font-bold tracking-[0.18em] text-slate-500 uppercase">
                Modules
              </p>
              {items.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    prefetch
                    onClick={() => setMenuOpen(false)}
                    className={`nav-item ${active ? "nav-item-active" : ""}`}
                  >
                    <Icon name={item.icon} className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-4">
              <UserCard user={user} />
              <p className="mt-3 text-center text-[9px] leading-relaxed text-slate-500">
                CoreSync Furniture Corporation
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
