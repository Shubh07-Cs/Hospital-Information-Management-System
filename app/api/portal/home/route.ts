import { patientRoute } from "@/lib/patient-api";
import { one, query } from "@/lib/db";
import { ok } from "@/lib/api";
import { SQL_TODAY } from "@/lib/time";

export const GET=patientRoute(async(_req,{patient})=>{
  const nextAppointment=await one<any>(`SELECT a.id,a.appointment_date,to_char(a.slot_time,'HH24:MI') AS slot_time,a.status,d.name AS doctor_name,dp.name AS department
    FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN departments dp ON dp.id=a.department_id
    WHERE a.patient_id=$1 AND a.status IN ('Booked','Confirmed') AND (a.appointment_date,a.slot_time)>=((${SQL_TODAY})::date,'00:00')
    ORDER BY a.appointment_date,a.slot_time LIMIT 1`,[patient.patientId]);
  const outstanding=await one<any>(`SELECT COALESCE(SUM(balance),0) AS total,COUNT(*)::int AS bill_count FROM bills WHERE patient_id=$1 AND balance>0`,[patient.patientId]);
  const activeAdmission=await one<any>(`SELECT ad.id,ad.admission_no,ad.admitted_at,d.name AS doctor_name,w.name AS ward_name,b.bed_number
    FROM admissions ad JOIN doctors d ON d.id=ad.doctor_id JOIN beds b ON b.id=ad.bed_id JOIN wards w ON w.id=b.ward_id
    WHERE ad.patient_id=$1 AND ad.status='Admitted'`,[patient.patientId]);
  const counts=await one<any>(`SELECT
    (SELECT COUNT(*)::int FROM appointments WHERE patient_id=$1 AND status IN ('Booked','Confirmed') AND appointment_date>=${SQL_TODAY}) AS upcoming,
    (SELECT COUNT(*)::int FROM consultations c WHERE c.patient_id=$1) AS prescriptions`,[patient.patientId]);
  return ok({nextAppointment,outstanding:{total:outstanding?.total||0,billCount:outstanding?.bill_count||0},activeAdmission,counts});
});
