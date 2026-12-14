import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { getSessionUser } from "@/lib/auth";
import { ensureSeeded } from "@/lib/db";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  // The administrator comes from the environment, and a fresh database has no
  // rows yet. Run the bootstrap here too: the (app) layout is unreachable
  // before a successful sign-in, which would otherwise deadlock a new
  // ADMIN_USERNAME against an account that does not exist.
  await ensureSeeded();

  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Please enter your details to sign in."
    >
      <LoginForm />
    </AuthShell>
  );
}
