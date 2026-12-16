import { z } from "zod";
import { patientRoute } from "@/lib/patient-api";
import { getDoctorSlots } from "@/lib/appointments";
import { ok, ApiError } from "@/lib/api";
import { SQL_TODAY } from "@/lib/time";
import { one } from "@/lib/db";

export const GET=patientRoute<{id:string}>(async(req,{params})=>{
  const id=Number(params.id); if(!Number.isInteger(id)||id<=0) throw new ApiError(400,"Invalid id");
  const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(new URL(req.url).searchParams.get("date"));
  const bounds=await one<any>(`SELECT ($1::date>=${SQL_TODAY} AND $1::date<=${SQL_TODAY}+30) AS allowed, ${SQL_TODAY} AS today`,[date]);
  if(!bounds?.allowed) throw new ApiError(422,"Selected date is outside the booking window");
  const result=await getDoctorSlots(id,date);
  const now=await one<{time:string}|null>(`SELECT to_char((now() AT TIME ZONE 'Asia/Kolkata'),'HH24:MI') AS time`);
  result.slots=result.slots.map((s:any)=>({...s,past:date===bounds.today && s.time<=now!.time}));
  return ok(result);
});
