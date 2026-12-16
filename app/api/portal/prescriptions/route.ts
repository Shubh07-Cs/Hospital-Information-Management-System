import { patientRoute } from "@/lib/patient-api";
import { query } from "@/lib/db";
import { ok } from "@/lib/api";

export const GET=patientRoute(async(_req,{patient})=>{
  const rows=await query<any>(`SELECT c.id,c.updated_at,c.diagnosis,c.advice,a.appointment_date,d.name AS doctor_name,
    pi.id AS item_id,pi.medicine,pi.dosage,pi.frequency,pi.duration,pi.instructions
    FROM consultations c JOIN appointments a ON a.id=c.appointment_id JOIN doctors d ON d.id=c.doctor_id
    LEFT JOIN prescription_items pi ON pi.consultation_id=c.id
    WHERE c.patient_id=$1 AND a.status='Completed' ORDER BY a.appointment_date DESC,c.id DESC,pi.id ASC`,[patient.patientId]);
  const grouped=new Map<number,any>();
  for(const r of rows){if(!grouped.has(r.id))grouped.set(r.id,{id:r.id,date:r.appointment_date,doctor:r.doctor_name,diagnosis:r.diagnosis,advice:r.advice,items:[]});if(r.item_id)grouped.get(r.id).items.push({medicine:r.medicine,dosage:r.dosage,frequency:r.frequency,duration:r.duration,instructions:r.instructions});}
  return ok({prescriptions:[...grouped.values()]});
});
