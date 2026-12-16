import { patientRoute } from "@/lib/patient-api";
import { query } from "@/lib/db";
import { ok } from "@/lib/api";

export const GET=patientRoute(async(_req,{patient})=>{
  const rows=await query<any>(`SELECT ad.id,ad.admission_no,ad.admitted_at,ad.discharged_at,ad.status,ad.reason,d.name AS doctor_name,w.name AS ward_name,b.bed_number,
    ds.diagnosis,ds.summary,ds.advice,ds.follow_up_date,ds.follow_up_notes,ds.final_status
    FROM admissions ad JOIN doctors d ON d.id=ad.doctor_id JOIN beds b ON b.id=ad.bed_id JOIN wards w ON w.id=b.ward_id
    LEFT JOIN discharges ds ON ds.admission_id=ad.id
    WHERE ad.patient_id=$1 ORDER BY ad.admitted_at DESC`,[patient.patientId]);
  return ok({admissions:rows});
});
