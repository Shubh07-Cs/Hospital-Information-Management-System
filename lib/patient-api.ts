import { NextResponse } from "next/server";
import { getPatientSession, type PatientSession } from "./patient-auth";
import { ApiError, toErrorResponse } from "./api";
import { one, type Db } from "./db";

type Ctx<P> = { params: Promise<P> };

export function patientRoute<P = Record<string, string>>(fn: (req: Request, ctx: { params: P; patient: PatientSession }) => Promise<Response>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const patient = await getPatientSession();
      if (!patient) throw new ApiError(401, "Not authenticated");
      const allowed = req.method === "GET"
        ? new URL(req.url).pathname === "/api/portal/me"
        : new URL(req.url).pathname === "/api/portal/auth/change-password" || new URL(req.url).pathname === "/api/portal/auth/logout";
      if (!allowed) {
        const account = await one<{ must_change_password: boolean }>(
          "SELECT must_change_password FROM patient_accounts WHERE id=$1",
          [patient.accountId]
        );
        if (account?.must_change_password) {
          return NextResponse.json({ error: "Password change required", code: "PASSWORD_CHANGE_REQUIRED" }, { status: 403 });
        }
      }
      const params = (ctx?.params ? await ctx.params : {}) as P;
      return await fn(req, { params, patient });
    } catch (e) {
      return toErrorResponse(e);
    }
  };
}

export async function patientAudit(db: Db, patientId: number, action: string, entity: string, entityId: number | null, details?: unknown) {
  await db.query(
    "INSERT INTO audit_logs (user_id, patient_id, action, entity, entity_id, details) VALUES (NULL,$1,$2,$3,$4,$5)",
    [patientId, action, entity, entityId, details ? JSON.stringify(details) : null]
  );
}
