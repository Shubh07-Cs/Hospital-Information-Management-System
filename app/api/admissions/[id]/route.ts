import { route, ok, idParam, ApiError } from "@/lib/api";
import { one } from "@/lib/db";

export const GET = route<{ id: string }>("admissions.view", async (_req, { params, user }) => {
  const id = idParam(params.id);
  const admission = await one<any>(
    `SELECT ad.*, p.full_name AS patient_name, p.uhid, p.age, p.gender, p.phone, d.name AS doctor_name, dp.name AS department,
            w.name AS ward_name, w.daily_rate, b.bed_number, b.status AS bed_status,
            GREATEST(1, CEIL(EXTRACT(EPOCH FROM (COALESCE(ad.discharged_at, now()) - ad.admitted_at))/86400))::int AS days
       FROM admissions ad JOIN patients p ON p.id=ad.patient_id JOIN doctors d ON d.id=ad.doctor_id
       JOIN departments dp ON dp.id=ad.department_id JOIN beds b ON b.id=ad.bed_id JOIN wards w ON w.id=b.ward_id
      WHERE ad.id=$1`, [id]);
  if (!admission) throw new ApiError(404, "Admission not found");
  if (user.role === "DOCTOR" && admission.doctor_id !== user.doctorId) throw new ApiError(403, "This patient is under another doctor");
  const bill = await one("SELECT * FROM bills WHERE admission_id=$1", [id]);
  const discharge = await one(
    `SELECT ds.*, u.name AS discharged_by_name FROM discharges ds LEFT JOIN users u ON u.id=ds.discharged_by WHERE ds.admission_id=$1`, [id]);
  return ok({ admission, bill, discharge });
});
