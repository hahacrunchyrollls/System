"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { isRole } from "@/lib/roles";
import type { FormState } from "@/lib/types";
import { readId, readText } from "@/lib/validation";

function denied(): FormState {
  return {
    ok: false,
    message: "Only the system administrator can manage user accounts.",
  };
}

export async function createUserAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (user.role !== "administrator") return denied();

  const fullName = readText(formData, "fullName", "Full name", { max: 120 });
  const username = readText(formData, "username", "Username", {
    min: 3,
    max: 30,
  });
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "");

  const errors: Record<string, string> = {};
  if (fullName.error) errors.fullName = fullName.error;
  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username.value)) {
    errors.username =
      "Username must be 3–30 characters (letters, numbers, . _ -).";
  }
  if (password.length < 6) errors.password = "Password must be at least 6 characters.";
  if (!isRole(role)) errors.role = "Select a valid role.";
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const db = getDb();
  const duplicate = db
    .prepare("SELECT user_id FROM users WHERE username = ?")
    .get(username.value);
  if (duplicate) {
    return {
      ok: false,
      message: "That username is already taken.",
      errors: { username: "Username is already registered." },
    };
  }

  db.prepare(
    "INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)",
  ).run(fullName.value, username.value, hashPassword(password), role);

  revalidatePath("/users");
  return {
    ok: true,
    message: `User ${username.value} was created with the ${role.replaceAll("_", " ")} role.`,
  };
}

export async function toggleUserStatusAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Please sign in again." };
  if (user.role !== "administrator") return denied();

  const userId = readId(formData, "userId", "User");
  if (userId.error) return { ok: false, message: userId.error };
  if (userId.value === user.user_id) {
    return { ok: false, message: "You cannot deactivate your own account." };
  }

  const db = getDb();
  const target = db
    .prepare("SELECT username, status FROM users WHERE user_id = ?")
    .get(userId.value) as { username: string; status: string } | undefined;
  if (!target) return { ok: false, message: "That user account no longer exists." };

  const nextStatus = target.status === "active" ? "inactive" : "active";
  db.prepare("UPDATE users SET status = ? WHERE user_id = ?").run(
    nextStatus,
    userId.value,
  );

  revalidatePath("/users");
  return {
    ok: true,
    message: `${target.username} is now ${nextStatus}.`,
  };
}
