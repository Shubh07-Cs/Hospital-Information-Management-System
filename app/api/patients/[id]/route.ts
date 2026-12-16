import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { one, query, tx } from "@/lib/db";
import { patientSchema } from "@/lib/validators";
import { can, canSeeDiagnosis } from "@/lib/permissions";
import { admissionForRole, billListForRole, consultationListForRole, dischargeForRole, patientForRole } from "@/lib/redact";

export const GET = route<{ id: string }>("patients.view", async (_req, { params, user }) => {
  const id = idParam(params.id);
  const patient = await one<any>(
    `SELECT id,uhid,full_name,dob,age,gender,blood_group
            ${user.role === "LAB" ? ",phone" : ",phone,email,address,emergency_contact_name,emergency_contact_phone,created_at,updated_at"}
       FROM patients WHERE id=$1`, [id]);
  if (!patient) throw new ApiError(404, "Patient not found");
  const appointmentsRequest = can(user.role, "appointments.view")
    ? query(`SELECT a.id,a.appointment_date,to_char(a.slot_time,'HH24:MI') AS slot_time,a.status,a.reason,d.name AS doctor_name,dp.name AS department
               FROM appointments a JOIN doctors d ON d.id=a.doctor_id JOIN departments dp ON dp.id=a.department_id
              WHERE a.patient_id=$1 ORDER BY a.appointment_date DESC,a.slot_time DESC`, [id])
    : Promise.resolve(undefined);
  const admissionsRequest = user.role !== "LAB"
    ? query(`SELECT ad.id,ad.admission_no,ad.patient_id,ad.admitted_at,ad.discharged_at,ad.status,
                    ${can(user.role, "clinical.view") ? "ad.reason," : ""}
                    p.full_name AS patient_name,p.uhid,p.age,p.gender,d.id AS doctor_id,d.name AS doctor_name,dp.name AS department,
                    w.name AS ward_name,${can(user.role, "billing.amounts") ? "w.daily_rate," : ""}b.id AS bed_id,b.bed_number,b.status AS bed_status,
                    GREATEST(1,CEIL(EXTRACT(EPOCH FROM (COALESCE(ad.discharged_at,now())-ad.admitted_at))/86400))::int AS days
                    ${can(user.role, "billing.amounts") ? ",bl.id AS bill_id,bl.balance,bl.payment_status" : ""}
               FROM admissions ad JOIN patients p ON p.id=ad.patient_id JOIN doctors d ON d.id=ad.doctor_id
               JOIN departments dp ON dp.id=ad.department_id JOIN beds b ON b.id=ad.bed_id JOIN wards w ON w.id=b.ward_id
               ${can(user.role, "billing.amounts") ? "LEFT JOIN bills bl ON bl.admission_id=ad.id" : ""}
              WHERE ad.patient_id=$1 ORDER BY ad.admitted_at DESC`, [id])
    : Promise.resolve(undefined);
  const billsRequest = can(user.role, "billing.amounts") || user.role === "LAB"
    ? user.role === "LAB"
      ? query(`SELECT b.id,b.bill_no,b.created_at,b.patient_id,p.full_name AS patient_name,p.uhid,ad.admission_no,ad.status AS admission_status
                 FROM bills b JOIN patients p ON p.id=b.patient_id LEFT JOIN admissions ad ON ad.id=b.admission_id
                WHERE b.patient_id=$1 ORDER BY b.created_at DESC`, [id])
      : query(`SELECT b.id,b.bill_no,b.total,b.paid,b.balance,b.payment_status,b.created_at,b.admission_id,ad.admission_no
                 FROM bills b LEFT JOIN admissions ad ON ad.id=b.admission_id
                WHERE b.patient_id=$1 ORDER BY b.created_at DESC`, [id])
    : Promise.resolve(undefined);
  const dischargeFields = user.role === "ADMIN"
    ? "ds.diagnosis,ds.summary,ds.advice,ds.follow_up_date,ds.follow_up_notes,ds.final_status,ds.balance_at_discharge,ds.override_used,ds.override_reason,ds.discharged_by,u.name AS discharged_by_name"
    : user.role === "RECEPTION"
      ? "ds.final_status,ds.follow_up_date,ds.follow_up_notes"
      : user.role === "DOCTOR" || user.role === "NURSE"
        ? "ds.diagnosis,ds.summary,ds.advice,ds.follow_up_date,ds.follow_up_notes,ds.final_status"
        : "ds.balance_at_discharge,ds.override_used";
  const dischargesRequest = user.role !== "LAB"
    ? query(`SELECT ds.id,ad.admission_no,ds.discharged_at,${dischargeFields}
               FROM discharges ds JOIN admissions ad ON ad.id=ds.admission_id
               ${user.role === "ADMIN" ? "LEFT JOIN users u ON u.id=ds.discharged_by" : ""}
              WHERE ad.patient_id=$1 ORDER BY ds.discharged_at DESC`, [id])
    : Promise.resolve(undefined);
  const consultationsRequest = can(user.role, "appointments.view")
    ? query(`SELECT c.id,c.appointment_id,${canSeeDiagnosis(user.role) ? "c.diagnosis," : ""}
                    c.created_at,d.name AS doctor_name
               FROM consultations c JOIN doctors d ON d.id=c.doctor_id
              WHERE c.patient_id=$1 ORDER BY c.created_at DESC`, [id])
    : Promise.resolve(undefined);
  const [appointments, admissions, bills, discharges, consultations] = await Promise.all([
    appointmentsRequest, admissionsRequest, billsRequest, dischargesRequest, consultationsRequest,
  ]);
  return ok({
    patient: patientForRole(user.role, patient),
    ...(appointments ? { appointments } : {}),
    ...(admissions ? { admissions: admissions.map((a: any) => admissionForRole(user.role, a)) } : {}),
    ...(bills ? { bills: billListForRole(user.role, bills) } : {}),
    ...(discharges ? { discharges: discharges.map((d: any) => dischargeForRole(user.role, d)) } : {}),
    ...(consultations ? { consultations: consultationListForRole(user.role, consultations) } : {}),
  });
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
