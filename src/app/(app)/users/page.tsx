import type { Metadata } from "next";
import { DemoNotice, PageHeader, StatCard } from "@/components/ui";
import { requireModuleView } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { UsersManager } from "./users-client";

export const metadata: Metadata = { title: "User accounts" };

export default async function UsersPage() {
  await requireModuleView("users");
  const db = getDb();

  const users = await db<
    Array<{
      user_id: number;
      full_name: string;
      username: string;
      role: string;
      status: string;
      created_at: string | Date;
    }>
  >`
    select user_id, full_name, username, role, status, created_at
    from users
    order by user_id
  `;

  const active = users.filter((user) => user.status === "active").length;
  const roles = new Set(users.map((user) => user.role)).size;

  return (
    <div className="animate-rise">
      <PageHeader
        title="User accounts & roles"
        subtitle="Create user accounts, assign roles and control access to system modules."
      />

      <DemoNotice>
        User roles control which modules and actions are available. Passwords
        are stored as scrypt hashes, never as plain text.
      </DemoNotice>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="User accounts"
          value={users.length}
          hint={`${active} active accounts`}
          tone="blue"
        />
        <StatCard
          label="Roles in use"
          value={roles}
          hint="Distinct role assignments"
          tone="violet"
        />
        <StatCard
          label="Role model"
          value="RBAC"
          hint="Role-based access control"
          tone="slate"
        />
      </div>

      <UsersManager
        users={users.map((user) => ({
          ...user,
          role_label: ROLE_LABELS[user.role as Role] ?? user.role,
        }))}
      />
    </div>
  );
}
