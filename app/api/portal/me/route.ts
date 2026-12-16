import { z } from "zod";
import { patientRoute } from "@/lib/patient-api";
import { one, tx } from "@/lib/db";
import { ok, body } from "@/lib/api";
import { patientAudit } from "@/lib/patient-api";
import { ApiError } from "@/lib/api";

const patchSchema=z.object({
  phone:z.string().trim().regex(/^[+0-9][0-9 -]{6,14}$/,"Enter a valid phone number").optional(),
  email:z.email("Invalid email").optional(),
  address:z.string().trim().min(3).max(300).optional(),
  emergency_contact_name:z.string().trim().min(2).max(120).optional(),
  emergency_contact_phone:z.string().trim().regex(/^[+0-9][0-9 -]{6,14}$/,"Enter a valid phone number").optional()
}).strict();

export const GET=patientRoute(async(_req,{patient})=>{
  const p=await one<any>(`SELECT uhid,full_name,dob,age,gender,phone,email,address,blood_group,emergency_contact_name,emergency_contact_phone FROM patients WHERE id=$1`,[patient.patientId]);
  const a=await one<any>("SELECT email,must_change_password,last_login_at FROM patient_accounts WHERE id=$1",[patient.accountId]);
  if(!p||!a) throw new ApiError(404,"Patient not found");
  return ok({patient:p,account:{email:a.email,mustChangePassword:a.must_change_password,lastLoginAt:a.last_login_at}});
});

export const PATCH=patientRoute(async(req,{patient})=>{
  const d=await body(req,patchSchema);
  if(!Object.keys(d).length) throw new ApiError(422,"No editable fields supplied");
  await tx(async c=>{
    await c.query(`UPDATE patients SET phone=COALESCE($2,phone),email=COALESCE($3,email),address=COALESCE($4,address),
      emergency_contact_name=COALESCE($5,emergency_contact_name),emergency_contact_phone=COALESCE($6,emergency_contact_phone),updated_at=now()
      WHERE id=$1`,[patient.patientId,d.phone??null,d.email??null,d.address??null,d.emergency_contact_name??null,d.emergency_contact_phone??null]);
    await patientAudit(c,patient.patientId,"UPDATE","patient_profile",patient.patientId,d);
  });
  return ok({success:true});
});
