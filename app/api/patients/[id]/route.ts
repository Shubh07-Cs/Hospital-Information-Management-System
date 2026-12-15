import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { one, query, tx } from "@/lib/db";
import { patientSchema } from "@/lib/validators";

export const GET = route<{ id: string }>("patients.view", async (_req, { params }) => {
  const id = idParam(params.id);
  const patient = await one("SELECT * FROM patients WHERE id=$1", [id]);
  if (!patient) throw new ApiError(404, "Patient not found");
  const [appointments, admissions, bills, discharges, consultations] = await Promise.all([
    query(`SELECT a.id, a.appointment_date, a.slot_time, a.status, a.reason, d.name AS doctor_name, dp.name AS department
             FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN departments dp ON dp.id=a.department_id
            WHERE a.patient_id=$1 ORDER BY a.appointment_date DESC, a.slot_time DESC`, [id]),
    query(`SELECT ad.id, ad.admission_no, ad.admitted_at, ad.discharged_at, ad.status, ad.reason, d.name AS doctor_name,
                  w.name AS ward_name, b.bed_number
             FROM admissions ad JOIN doctors d ON d.id=ad.doctor_id JOIN beds b ON b.id=ad.bed_id JOIN wards w ON w.id=b.ward_id
            WHERE ad.patient_id=$1 ORDER BY ad.admitted_at DESC`, [id]),
    query(`SELECT id, bill_no, total, paid, balance, payment_status, created_at, admission_id FROM bills WHERE patient_id=$1 ORDER BY created_at DESC`, [id]),
    query(`SELECT ds.*, ad.admission_no FROM discharges ds JOIN admissions ad ON ad.id=ds.admission_id WHERE ad.patient_id=$1 ORDER BY ds.discharged_at DESC`, [id]),
    query(`SELECT c.id, c.appointment_id, c.diagnosis, c.created_at, d.name AS doctor_name FROM consultations c JOIN doctors d ON d.id=c.doctor_id WHERE c.patient_id=$1 ORDER BY c.created_at DESC`, [id]),
  ]);
  return ok({ patient, appointments, admissions, bills, discharges, consultations });
});

export const PATCH = route<{ id: string }>("patients.write", async (req, { params, user }) => {
  const id = idParam(params.id);
  const d = await body(req, patientSchema);
  const patient = await tx(async (c) => {
    const { rows } = await c.query(
      `UPDATE patients SET full_name=$2, dob=$3, age=$4, gender=$5, phone=$6, email=$7, address=$8, blood_group=$9,
              emergency_contact_name=$10, emergency_contact_phone=$11, updated_at=now() WHERE id=$1 RETURNING *`,
      [id, d.full_name, d.dob, d.age ?? null, d.gender, d.phone, d.email, d.address, d.blood_group, d.emergency_contact_name, d.emergency_contact_phone]
    );
    if (!rows[0]) throw new ApiError(404, "Patient not found");
    await audit(c, user.id, "UPDATE", "patient", id);
    return rows[0];
  });
  return ok({ patient });
});
