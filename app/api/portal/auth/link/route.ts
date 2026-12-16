import bcrypt from "bcryptjs";
import { z } from "zod";
import { cookies } from "next/headers";
import { body, ok, ApiError, toErrorResponse } from "@/lib/api";
import { one, tx } from "@/lib/db";
import { dateStr, passwordRule } from "@/lib/validators";
import { PATIENT_COOKIE, signPatientSession, patientCookieOptions } from "@/lib/patient-auth";

const schema = z.object({
  uhid: z.string().trim().min(1), phone: z.string().trim().min(7),
  dob: dateStr.optional().nullable(), age: z.coerce.number().int().min(0).max(130).optional().nullable(),
  account_email: z.email(), password: passwordRule
}).refine(v => v.dob || (v.age !== null && v.age !== undefined), { message:"Provide DOB or age", path:["dob"] });

const normalizePhone = (v:string) => v.replace(/[\s-]/g,"").replace(/^\+91/, "").replace(/^91/, "");

export async function POST(req: Request) {
  try {
    const d = await body(req, schema);
    const patient = await one<any>("SELECT id,uhid,full_name,phone,dob,age FROM patients WHERE uhid=$1", [d.uhid]);
    const exists = await one("SELECT id FROM patient_accounts WHERE patient_id=$1", [patient?.id]);
    if (exists) throw new ApiError(409, "An account already exists for this record. Sign in or contact reception.");
    const match = patient && normalizePhone(patient.phone) === normalizePhone(d.phone)
      && ((d.dob && patient.dob === d.dob) || (d.age !== undefined && d.age !== null && patient.age === d.age));
    if (!match) throw new ApiError(422, "We couldn't verify those details. Check them or visit reception.");
    const result = await tx(async (c) => {
      const hash = await bcrypt.hash(d.password,10);
      const account = (await c.query(
        "INSERT INTO patient_accounts (patient_id,email,password_hash) VALUES ($1,$2,$3) RETURNING id,token_version",
        [patient.id,d.account_email.toLowerCase(),hash]
      )).rows[0];
      await c.query("UPDATE patients SET email=$2,updated_at=now() WHERE id=$1", [patient.id,d.account_email.toLowerCase()]);
      return account;
    });
    const token = await signPatientSession({ typ:"patient",accountId:result.id,patientId:patient.id,name:patient.full_name,uhid:patient.uhid,tv:result.token_version });
    const c = await cookies(); c.set(PATIENT_COOKIE,token,patientCookieOptions);
    return ok({ uhid: patient.uhid },201);
  } catch(e){ return toErrorResponse(e); }
}
