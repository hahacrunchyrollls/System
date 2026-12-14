"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import {
  authenticate,
  clearSessionCookie,
  setSessionCookie,
} from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { isRole, ROLES } from "@/lib/roles";
import type { FormState } from "@/lib/types";

const PUBLIC_ROLES = ROLES.filter((role) => role.value !== "administrator").map(
  (role) => role.value,
);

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

export async function registerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const role = String(formData.get("role") ?? "");

  const errors: Record<string, string> = {};
  if (fullName.length < 2) errors.fullName = "Full name is required.";
  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username)) {
    errors.username =
      "Username must be 3–30 characters (letters, numbers, . _ -).";
  }
  if (password.length < 6) {
    errors.password = "Password must be at least 6 characters.";
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }
  if (!isRole(role) || !PUBLIC_ROLES.includes(role)) {
    errors.role = "Please select a valid role.";
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const [existing] = await db<[{ user_id: number }?]>`
    select user_id from users where lower(username) = lower(${username})
  `;
  if (existing) {
    return {
      ok: false,
      message: "That username is already taken.",
      errors: { username: "Username is already registered." },
    };
  }

  const [result] = await db<[{ user_id: number }]>`
    insert into users (full_name, username, password_hash, role)
    values (${fullName}, ${username}, ${hashPassword(password)}, ${role})
    returning user_id
  `;

  await setSessionCookie(result.user_id);
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}
