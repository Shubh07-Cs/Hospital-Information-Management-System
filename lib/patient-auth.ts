import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { one } from "./db";

export const PATIENT_COOKIE = "hims_patient";
const MAX_AGE = 60 * 60 * 8;

export type PatientSession = {
  typ: "patient";
  accountId: number;
  patientId: number;
  name: string;
  uhid: string;
  tv: number;
};

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error("JWT_SECRET missing or too short (min 16 chars)");
  return new TextEncoder().encode(s);
}

export async function signPatientSession(s: PatientSession) {
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("hims-portal")
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
}

export async function verifyPatientToken(token: string | undefined): Promise<PatientSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: "hims-portal" });
    if (payload.typ !== "patient") return null;
    return payload as unknown as PatientSession;
  } catch {
    return null;
  }
}

export async function getPatientSession(): Promise<PatientSession | null> {
  const c = await cookies();
  const session = await verifyPatientToken(c.get(PATIENT_COOKIE)?.value);
  if (!session) return null;
  const account = await one<{ active: boolean; token_version: number }>(
    "SELECT active, token_version FROM patient_accounts WHERE id=$1",
    [session.accountId]
  );
  if (!account || !account.active || account.token_version !== session.tv) return null;
  return session;
}

export const patientCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE,
};
