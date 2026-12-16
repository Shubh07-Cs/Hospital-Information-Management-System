import bcrypt from "bcryptjs";
import { z } from "zod";
import { cookies } from "next/headers";
import { body, ok, toErrorResponse } from "@/lib/api";
import { tx } from "@/lib/db";
import { patientSchema, passwordRule } from "@/lib/validators";
import { PATIENT_COOKIE, signPatientSession, patientCookieOptions } from "@/lib/patient-auth";

const schema = patientSchema.extend({ account_email: z.email(), password: passwordRule });

export async function POST(req: Request) {
  try {
    const d = await body(req, schema);
    const result = await tx(async (c) => {
      const hash = await bcrypt.hash(d.password, 10);
      const patient = (await c.query(
        `INSERT INTO patients (full_name,dob,age,gender,phone,email,address,blood_group,emergency_contact_name,emergency_contact_phone)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, uhid, full_name`,
        [d.full_name,d.dob,d.age ?? null,d.gender,d.phone,d.account_email,d.address,d.blood_group,d.emergency_contact_name,d.emergency_contact_phone]
      )).rows[0];
      const account = (await c.query(
        "INSERT INTO patient_accounts (patient_id,email,password_hash) VALUES ($1,$2,$3) RETURNING id,token_version",
        [patient.id,d.account_email.toLowerCase(),hash]
      )).rows[0];
      return { patient, account };
    });
    const token = await signPatientSession({ typ:"patient", accountId:result.account.id, patientId:result.patient.id, name:result.patient.full_name, uhid:result.patient.uhid, tv:result.account.token_version });
    const c = await cookies(); c.set(PATIENT_COOKIE, token, patientCookieOptions);
    return ok({ uhid: result.patient.uhid }, 201);
  } catch (e) { return toErrorResponse(e); }
}
