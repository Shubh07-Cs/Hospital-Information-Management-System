import { z } from "zod";
import { patientRoute } from "@/lib/patient-api";
import { body, ok, ApiError } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { SQL_TODAY } from "@/lib/time";
import { createAppointment } from "@/lib/appointments";
import { patientAudit } from "@/lib/patient-api";

const bookSchema=z.object({doctor_id:z.coerce.number().int().positive(),appointment_date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),slot_time:z.string().regex(/^\d{2}:\d{2}$/),reason:z.string().trim().max(300).optional().nullable()});

export const GET=patientRoute(async(req,{patient})=>{
  const scope=new URL(req.url).searchParams.get("scope")==="past"?"past":"upcoming";
  const dateFilter=scope==="upcoming"
    ? `a.appointment_date>=${SQL_TODAY} AND a.status IN ('Booked','Confirmed','Checked-in')`
    : `(a.appointment_date<${SQL_TODAY} OR a.status IN ('Completed','Cancelled'))`;
  const rows=await query<any>(`SELECT a.id,a.appointment_date,to_char(a.slot_time,'HH24:MI') AS slot_time,a.status,d.name AS doctor_name,dp.name AS department,a.reason,
    (a.status IN ('Booked','Confirmed') AND ((a.appointment_date+a.slot_time) AT TIME ZONE 'Asia/Kolkata') >= now()+interval '2 hours') AS "canCancel"
    FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN departments dp ON dp.id=a.department_id
    WHERE a.patient_id=$1 AND ${dateFilter}
    ORDER BY a.appointment_date ${scope==="upcoming"?"ASC":"DESC"},a.slot_time ASC`,[patient.patientId]);
  return ok({appointments:rows});
});

export const POST=patientRoute(async(req,{patient})=>{
  const d=await body(req,bookSchema);
  const appt=await tx(async c=>{
    const bound=await c.query(`SELECT ($1::date>=${SQL_TODAY} AND $1::date<=${SQL_TODAY}+30) AS allowed`,[d.appointment_date]);
    if(!bound.rows[0].allowed) throw new ApiError(422,"Selected date is outside the booking window");
    if(d.appointment_date=== (await c.query(`SELECT (${SQL_TODAY})::text AS today`)).rows[0].today){
      const now=(await c.query(`SELECT to_char((now() AT TIME ZONE 'Asia/Kolkata'),'HH24:MI') AS time`)).rows[0].time;
      if(d.slot_time<=now) throw new ApiError(422,"This time slot has already passed");
    }
    const count=(await c.query(`SELECT COUNT(*)::int AS n FROM appointments WHERE patient_id=$1 AND status IN ('Booked','Confirmed') AND appointment_date>=${SQL_TODAY}`,[patient.patientId])).rows[0].n;
    if(count>=3) throw new ApiError(422,"You can have at most 3 upcoming appointments");
    const result=await createAppointment(c,{patientId:patient.patientId,doctorId:d.doctor_id,date:d.appointment_date,slotTime:d.slot_time,reason:d.reason},{createdByUserId:null,source:"PORTAL"});
    await patientAudit(c,patient.patientId,"CREATE","appointment",result.id,{source:"PORTAL",doctorId:d.doctor_id,date:d.appointment_date,slotTime:d.slot_time});
    return result;
  });
  return ok({appointment:appt},201);
});
