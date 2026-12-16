import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { Role } from "./permissions";

export const SESSION_COOKIE = "hims_session";
const MAX_AGE = 60 * 60 * 8; // 8h shift

export type Session = { id: number; name: string; email: string; role: Role; doctorId: number | null };
type StaffSession = Session & { typ: "staff" };

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error("JWT_SECRET missing or too short (min 16 chars)");
  return new TextEncoder().encode(s);
}

export async function signSession(s: Session) {
  return new SignJWT({ ...s, typ: "staff" } as StaffSession)
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("hims-staff")
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
}

export async function verifyToken(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: "hims-staff" });
    if (payload.typ !== "staff") return null;
    return payload as unknown as Session;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const c = await cookies();
  return verifyToken(c.get(SESSION_COOKIE)?.value);
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE,
};
