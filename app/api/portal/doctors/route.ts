import { patientRoute } from "@/lib/patient-api";
import { query } from "@/lib/db";
import { ok } from "@/lib/api";

export const GET=patientRoute(async(req)=>{
  const departmentId=Number(new URL(req.url).searchParams.get("departmentId"));
  const params:any[]=[]; let where="d.active=true";
  if(departmentId){params.push(departmentId);where+=` AND d.department_id=$${params.length}`;}
  const rows=await query(`SELECT d.id,d.name,dp.name AS department,d.speciality,d.consultation_fee,d.available_days,
    to_char(d.slot_start,'HH24:MI') AS slot_start,to_char(d.slot_end,'HH24:MI') AS slot_end,d.slot_minutes
    FROM doctors d JOIN departments dp ON dp.id=d.department_id WHERE ${where} ORDER BY d.name`,params);
  return ok(rows);
});
