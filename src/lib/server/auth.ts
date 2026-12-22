import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Single-user access control for the sync API. The access code lives in an
 * environment variable; signing in sets a signed, HTTP-only cookie. Changing
 * the code signs every device out.
 */
const COOKIE = "casehub_session";
const DAYS = 30;
const MIN_CODE_LENGTH = 12;

/** Null when missing or too short to be safe, in which case sync stays off. */
function accessCode(): string | null {
  const code = process.env.CASEHUB_ACCESS_CODE ?? "";
  return code.length >= MIN_CODE_LENGTH ? code : null;
}
export const accessConfigured = () => accessCode() !== null;

const same = (a: string, b: string) => {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
};
const sign = (expires: string, code: string) =>
  createHmac("sha256", `casehub-session:${code}`).update(expires).digest("base64url");

export function createToken(code: string, now = Date.now()): string {
  const expires = String(now + DAYS * 86_400_000);
  return `${expires}.${sign(expires, code)}`;
}
export function tokenValid(token: string | undefined, code: string, now = Date.now()): boolean {
  const [expires, signature] = token?.split(".") ?? [];
  if (!expires || !signature) return false;
  return same(signature, sign(expires, code)) && Number(expires) > now;
}

export async function isSignedIn(): Promise<boolean> {
  const code = accessCode();
  return code !== null && tokenValid((await cookies()).get(COOKIE)?.value, code);
}

export async function signIn(attempt: string): Promise<boolean> {
  const code = accessCode();
  if (!code || !same(attempt, code)) {
    // Slow down guessing.
    await new Promise((resolve) => setTimeout(resolve, 750));
    return false;
  }
  (await cookies()).set(COOKIE, createToken(code), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api",
    maxAge: DAYS * 86_400,
  });
  return true;
}

export async function signOut() {
  (await cookies()).set(COOKIE, "", { path: "/api", maxAge: 0 });
}
