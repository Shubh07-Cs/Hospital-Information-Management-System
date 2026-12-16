import bcrypt from "bcryptjs";
import { z } from "zod";
import { cookies } from "next/headers";
import { body, ok, ApiError, toErrorResponse } from "@/lib/api";
import { one, tx } from "@/lib/db";
import { PATIENT_COOKIE, signPatientSession, patientCookieOptions } from "@/lib/patient-auth";

const schema = z.object({ email: z.email(), password: z.string().min(1) });
const dummy = "$2b$10$abcdefghijklmnopqrstuuQm3m7a8V8xRzJZ3M5u9rC9wM7QGqGvI";

export async function POST(req: Request) {
  try {
    const d = await body(req, schema);
    const email = d.email.trim().toLowerCase();
    const account = await one<any>("SELECT pa.id, pa.patient_id, pa.password_hash, pa.active, pa.failed_attempts, pa.locked_until, pa.token_version, pa.must_change_password, p.full_name, p.uhid FROM patient_accounts pa JOIN patients p ON p.id=pa.patient_id WHERE lower(pa.email)=lower($1)", [email]);
    let hash = account?.password_hash || dummy;
    const valid = await bcrypt.compare(d.password, hash);
    if (!account || !account.active || !valid) {
      if (account) {
        if (account.locked_until && new Date(account.locked_until) > new Date()) {
          const minutes = Math.max(1, Math.ceil((new Date(account.locked_until).getTime() - Date.now()) / 60000));
          return ok({ error: `Too many attempts. Try again in ${minutes} minutes.` }, 423);
        }
        await tx(async (c) => {
          const attempts = Number(account.failed_attempts) + 1;
          await c.query(
            "UPDATE patient_accounts SET failed_attempts=$2, locked_until=$3, updated_at=now() WHERE id=$1",
            [account.id, attempts, attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null]
          );
        });
        if (Number(account.failed_attempts) + 1 >= 5) throw new ApiError(423, "Too many attempts. Try again in 15 minutes.");
      }
      throw new ApiError(401, "Invalid email or password");
    }
    if (account.locked_until && new Date(account.locked_until) > new Date()) {
      const minutes = Math.max(1, Math.ceil((new Date(account.locked_until).getTime() - Date.now()) / 60000));
      return ok({ error: `Too many attempts. Try again in ${minutes} minutes.` }, 423);
    }
    await tx(async (c) => c.query("UPDATE patient_accounts SET failed_attempts=0, locked_until=NULL, last_login_at=now(), updated_at=now() WHERE id=$1", [account.id]));
    const token = await signPatientSession({ typ: "patient", accountId: account.id, patientId: account.patient_id, name: account.full_name, uhid: account.uhid, tv: account.token_version });
    const c = await cookies();
    c.set(PATIENT_COOKIE, token, patientCookieOptions);
    return ok({ patient: { name: account.full_name, uhid: account.uhid, mustChangePassword: account.must_change_password } });
  } catch (e) { return toErrorResponse(e); }
}
