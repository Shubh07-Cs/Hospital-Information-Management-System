import { patientRoute } from "@/lib/patient-api";
import { one, query } from "@/lib/db";
import { ok, ApiError, idParam } from "@/lib/api";

export const GET=patientRoute<{id:string}>(async(_req,{params,patient})=>{
  const id=idParam(params.id);
  const appt=await one<any>(`SELECT a.id,a.appointment_date,to_char(a.slot_time,'HH24:MI') AS slot_time,a.status,a.reason,d.name AS doctor_name,dp.name AS department
    FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN departments dp ON dp.id=a.department_id WHERE a.id=$1 AND a.patient_id=$2`,[id,patient.patientId]);
  if(!appt) throw new ApiError(404,"Not found");
  let consultation:null|any=null; let prescription:any[]=[];
  if(appt.status==="Completed"){
    consultation=await one<any>(`SELECT diagnosis,advice,updated_at FROM consultations WHERE appointment_id=$1 AND patient_id=$2`,[id,patient.patientId]);
    if(consultation){ const c=await one<{id:number}>("SELECT id FROM consultations WHERE appointment_id=$1 AND patient_id=$2",[id,patient.patientId]); prescription=await query(`SELECT medicine,dosage,frequency,duration,instructions FROM prescription_items WHERE consultation_id=$1`,[c!.id]); }
  }
  return ok({appointment:appt,consultation,prescription});
});
