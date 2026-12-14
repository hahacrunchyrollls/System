import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/Sidebar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getSessionUser } from "@/lib/auth";
import { ensureSeeded } from "@/lib/db";

// Every module behind this layout is per-user and reads the database. Forcing
// dynamic rendering keeps `next build` from prerendering them — otherwise a
// build needs a live Supabase connection and fails with "SUPABASE_DB_URL is
// not set" on a machine that has no environment yet.
export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  // Populates the demonstration rows on an empty Supabase database; a no-op
  // once the users table has data.
  await ensureSeeded();

  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen w-full bg-[#f4f5fb]">
      <Sidebar user={user} />
      <div className="flex min-h-screen flex-col bg-[#f4f5fb] lg:pl-64">
        <main className="w-full flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-6 lg:pt-6 lg:pb-6">
          {children}
        </main>

        <footer className="border-t border-stone-200 px-4 py-5 sm:px-6 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 pr-16 text-[11px] text-stone-500">
            <p>
              <span className="font-semibold text-stone-600">CoreSync</span>
              <span className="mx-1.5 text-stone-400">·</span>
              UrbanNest Furniture and Home Living Corporation
            </p>
            <p className="text-stone-400">
              Furniture sales, distribution and installation operations
              <span className="mx-1.5">·</span>© {new Date().getFullYear()}
            </p>
          </div>
        </footer>
      </div>

      <div className="fixed right-5 bottom-5 z-40 sm:right-6 sm:bottom-6">
        <ThemeToggle tone="light" size="lg" />
      </div>
    </div>
  );
}
