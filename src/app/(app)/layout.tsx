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
      <div className="min-h-screen bg-[#f4f5fb] lg:pl-64">
        <main className="w-full px-4 pt-6 pb-24 sm:px-6 lg:px-6 lg:pt-6 lg:pb-6">
          {children}
        </main>
      </div>

      <div className="fixed right-5 bottom-5 z-40 sm:right-6 sm:bottom-6">
        <ThemeToggle tone="light" size="lg" />
      </div>
    </div>
  );
}
