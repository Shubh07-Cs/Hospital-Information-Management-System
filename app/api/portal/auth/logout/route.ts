import { cookies } from "next/headers";
import { ok, toErrorResponse } from "@/lib/api";
import { PATIENT_COOKIE, patientCookieOptions } from "@/lib/patient-auth";

export async function POST() {
  try {
    const c = await cookies();
    c.set(PATIENT_COOKIE, "", { ...patientCookieOptions, maxAge: 0 });
    return ok({ success: true });
  } catch (e) { return toErrorResponse(e); }
}
