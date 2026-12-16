import bcrypt from "bcryptjs";
import { z } from "zod";
import { cookies } from "next/headers";
import { body, ok, ApiError, toErrorResponse } from "@/lib/api";
import { one, tx } from "@/lib/db";
import { passwordRule } from "@/lib/validators";
import { PATIENT_COOKIE, signPatientSession, patientCookieOptions } from "@/lib/patient-auth";
import { patientAudit } from "@/lib/patient-api";
import { getPatientSession } from "@/lib/patient-auth";

const schema = z.object({ current_password:z.string().min(1), new_password:passwordRule });

export async function POST(req:Request){
  try {
    const patient=await getPatientSession(); if(!patient) return toErrorResponse(new ApiError(401,"Not authenticated"));
    const d=await body(req,schema);
    const account=await one<any>("SELECT password_hash,token_version FROM patient_accounts WHERE id=$1",[patient.accountId]);
    if(!account || !(await bcrypt.compare(d.current_password,account.password_hash))) throw new ApiError(401,"Current password is incorrect");
    const hash=await bcrypt.hash(d.new_password,10);
    const tv=Number(account.token_version)+1;
    await tx(async c=>{
      await c.query("UPDATE patient_accounts SET password_hash=$2,must_change_password=false,failed_attempts=0,locked_until=NULL,token_version=$3,updated_at=now() WHERE id=$1",[patient.accountId,hash,tv]);
      await patientAudit(c,patient.patientId,"PASSWORD_CHANGE","portal_account",patient.accountId);
    });
    const token=await signPatientSession({...patient,tv});
    const c=await cookies(); c.set(PATIENT_COOKIE,token,patientCookieOptions);
    return ok({success:true});
  } catch(e){return toErrorResponse(e)}
}
