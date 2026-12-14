"use server";

import { redirect } from "next/navigation";
import { ensureSeeded } from "@/lib/db";
import {
  authenticate,
  clearSessionCookie,
  setSessionCookie,
} from "@/lib/auth";
import type { FormState } from "@/lib/types";

export async function loginAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!username || !password) {
    return {
      ok: false,
      message: "Please enter your username and password.",
      errors: {
        username: username ? "" : "Username is required.",
        password: password ? "" : "Password is required.",
      },
    };
  }

  // Same reason as the login page: sync the environment administrator before
  // checking credentials, so a newly configured username can sign in at once.
  await ensureSeeded();

  const user = await authenticate(username, password);
  if (!user) {
    return {
      ok: false,
      message: "Invalid username or password. Please try again.",
    };
  }

  const remember = formData.get("remember") === "on";
  await setSessionCookie(
    user.user_id,
    remember ? 30 * 24 * 60 * 60 : undefined,
  );
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}
