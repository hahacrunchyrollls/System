import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { getSessionUser } from "@/lib/auth";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Register" };

export default async function RegisterPage() {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  return (
    <AuthShell
      title="Create your account"
      subtitle="Set up your access to the BuildCore system."
    >
      <RegisterForm />
      <p className="mt-4 text-center text-sm text-stone-500">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-indigo-700 hover:text-indigo-600">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
