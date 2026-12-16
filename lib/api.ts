import { NextResponse } from "next/server";
import { ZodError, ZodType } from "zod";
import { getSession, Session } from "./auth";
import { can, Permission } from "./permissions";
import type { Db } from "./db";

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });

type Ctx<P> = { params: Promise<P> };
type Handler<P> = (req: Request, ctx: { params: P; user: Session }) => Promise<Response>;

/**
 * Wraps a route handler: authenticates, checks permission on the server,
 * and maps errors to consistent JSON responses (never leaking stack traces).
 */
export function route<P = Record<string, string>>(perm: Permission | Permission[] | null, fn: Handler<P>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const user = await getSession();
      if (!user) throw new ApiError(401, "Not authenticated");
      const perms = perm === null ? [] : Array.isArray(perm) ? perm : [perm];
      if (perms.length && !perms.some((p) => can(user.role, p)))
        throw new ApiError(403, "You do not have permission to perform this action");
      const params = (ctx?.params ? await ctx.params : {}) as P;
      return await fn(req, { params, user });
    } catch (e) {
      return toErrorResponse(e);
    }
  };
}

export function toErrorResponse(e: unknown) {
  if (e instanceof ApiError) return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
  if (e instanceof ZodError) {
    const details = e.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    return NextResponse.json({ error: details[0] ? `${details[0].field}: ${details[0].message}` : "Invalid input", details }, { status: 422 });
  }
  const pg = e as { code?: string; constraint?: string };
  if (pg?.code === "23505") {
    const map: Record<string, string> = {
      uq_doctor_slot_active: "This doctor already has an appointment in that time slot",
      uq_bed_active: "This bed is already occupied",
      uq_patient_active: "This patient is already admitted",
      users_email_key: "A user with this email already exists",
      beds_ward_id_bed_number_key: "This bed number already exists in the ward",
      wards_name_key: "A ward with this name already exists",
      bills_admission_id_key: "A bill already exists for this admission",
      uq_patient_accounts_email: "An account with this email already exists",
      patient_accounts_patient_id_key: "A portal account already exists for this patient",
    };
    return NextResponse.json({ error: map[pg.constraint ?? ""] ?? "Duplicate record" }, { status: 409 });
  }
  if (pg?.code === "23503") return NextResponse.json({ error: "Referenced record does not exist" }, { status: 400 });
  if (pg?.code === "23514" || pg?.code === "22P02" || pg?.code === "22007" || pg?.code === "22008")
    return NextResponse.json({ error: "Invalid value supplied" }, { status: 422 });
  console.error("[api] unhandled error", e);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON");
  }
  return schema.parse(json);
}

export function idParam(v: string | undefined): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, "Invalid id");
  return n;
}

export async function audit(db: Db, userId: number, action: string, entity: string, entityId: number | null, details?: unknown) {
  await db.query(
    "INSERT INTO audit_logs (user_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5)",
    [userId, action, entity, entityId, details ? JSON.stringify(details) : null]
  );
}
