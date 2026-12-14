import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { verifyPassword } from "./password";
import { canView, type ModuleKey } from "./roles";
import type { SessionUser } from "./types";

const SESSION_COOKIE = "bc_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8; // 8 hours

function sessionSecret(): string {
  return process.env.SESSION_SECRET ?? "buildcore-bimems-development-secret";
}

function sign(value: string): string {
  return createHmac("sha256", sessionSecret()).update(value).digest("base64url");
}

function createToken(userId: number, maxAgeSeconds: number): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + maxAgeSeconds * 1000 }),
    "utf8",
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function readToken(token: string): number | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length) return null;
  if (!timingSafeEqual(expected, actual)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { uid?: number; exp?: number };
    if (typeof decoded.uid !== "number" || typeof decoded.exp !== "number") {
      return null;
    }
    if (decoded.exp < Date.now()) return null;
    return decoded.uid;
  } catch {
    return null;
  }
}

export async function setSessionCookie(
  userId: number,
  maxAgeSeconds: number = SESSION_MAX_AGE_SECONDS,
): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, createToken(userId, maxAgeSeconds), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
    secure: process.env.VERCEL === "1",
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const userId = readToken(token);
  if (!userId) return null;

  const db = getDb();
  const user = db
    .prepare(
      `SELECT user_id, full_name, username, role, status
       FROM users WHERE user_id = ? AND status = 'active'`,
    )
    .get(userId) as SessionUser | undefined;

  return user ?? null;
}

/** Validate credentials and return the user on success. */
export function authenticate(username: string, password: string): SessionUser | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT user_id, full_name, username, password_hash, role, status
       FROM users WHERE username = ?`,
    )
    .get(username.trim()) as
    | (SessionUser & { password_hash: string })
    | undefined;

  if (!row || row.status !== "active") return null;
  if (!verifyPassword(password, row.password_hash)) return null;

  return {
    user_id: row.user_id,
    full_name: row.full_name,
    username: row.username,
    role: row.role,
    status: row.status,
  };
}

/** For pages: redirect to login when unauthenticated. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** For pages: ensure the role may view the module, otherwise send to dashboard. */
export async function requireModuleView(moduleKey: ModuleKey): Promise<SessionUser> {
  const user = await requireUser();
  if (!canView(user.role, moduleKey)) {
    redirect("/dashboard?denied=1");
  }
  return user;
}
