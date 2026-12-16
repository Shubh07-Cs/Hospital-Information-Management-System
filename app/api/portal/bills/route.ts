import { patientRoute } from "@/lib/patient-api";
import { query, one } from "@/lib/db";
import { ok } from "@/lib/api";

export const GET=patientRoute(async(_req,{patient})=>{
  const bills=await query(`SELECT id,bill_no,created_at,admission_id,total,paid,balance,payment_status FROM bills WHERE patient_id=$1 ORDER BY created_at DESC`,[patient.patientId]);
  const outstanding=await one<any>("SELECT COALESCE(SUM(balance),0) AS total,COUNT(*)::int AS bill_count FROM bills WHERE patient_id=$1 AND balance>0",[patient.patientId]);
  return ok({bills,outstanding:{total:outstanding?.total||0,billCount:outstanding?.bill_count||0}});
});
