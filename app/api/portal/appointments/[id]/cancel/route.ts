import { patientRoute } from "@/lib/patient-api";
import { tx } from "@/lib/db";
import { ok, ApiError, idParam } from "@/lib/api";
import { patientAudit } from "@/lib/patient-api";

export const POST=patientRoute<{id:string}>(async(_req,{params,patient})=>{
  const id=idParam(params.id);
  await tx(async c=>{
    const appt=(await c.query(`SELECT id,status,appointment_date,slot_time,patient_id FROM appointments WHERE id=$1 AND patient_id=$2 FOR UPDATE`,[id,patient.patientId])).rows[0];
    if(!appt) throw new ApiError(404,"Not found");
    if(!["Booked","Confirmed"].includes(appt.status)) throw new ApiError(422,"This appointment cannot be cancelled");
    const timing=(await c.query(`SELECT (((($1::date::text||' '||$2::text)::timestamp AT TIME ZONE 'Asia/Kolkata')) <= (now() + interval '2 hours')) AS too_close`,[appt.appointment_date,appt.slot_time])).rows[0].too_close;
    if(timing) throw new ApiError(422,"Appointments can be cancelled up to 2 hours before. Please call reception.");
    await c.query("UPDATE appointments SET status='Cancelled',updated_at=now() WHERE id=$1",[id]);
    await patientAudit(c,patient.patientId,"CANCEL","appointment",id);
  });
  return ok({success:true});
});
