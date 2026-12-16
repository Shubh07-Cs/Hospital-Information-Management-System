import { route, ok, idParam, ApiError } from "@/lib/api";
import { one } from "@/lib/db";
import { can } from "@/lib/permissions";
import { admissionForRole, dischargeForRole, draftForRole } from "@/lib/redact";

export const GET = route<{ id: string }>("admissions.view", async (_req, { params, user }) => {
  const id = idParam(params.id);
  const admission = await one<any>(
    `SELECT ad.id,ad.admission_no,ad.patient_id,ad.doctor_id,ad.department_id,ad.bed_id,
            ${can(user.role, "clinical.view") ? "ad.reason," : ""}
            ad.admitted_at,ad.status,ad.discharged_at,
            p.full_name AS patient_name,p.uhid,p.age,p.gender,d.name AS doctor_name,dp.name AS department,
            w.name AS ward_name,${can(user.role, "billing.amounts") ? "w.daily_rate," : ""} b.bed_number, b.status AS bed_status,
            GREATEST(1, CEIL(EXTRACT(EPOCH FROM (COALESCE(ad.discharged_at, now()) - ad.admitted_at))/86400))::int AS days
       FROM admissions ad JOIN patients p ON p.id=ad.patient_id JOIN doctors d ON d.id=ad.doctor_id
       JOIN departments dp ON dp.id=ad.department_id JOIN beds b ON b.id=ad.bed_id JOIN wards w ON w.id=b.ward_id
      WHERE ad.id=$1`, [id]);
  if (!admission) throw new ApiError(404, "Admission not found");
  if (user.role === "DOCTOR" && admission.doctor_id !== user.doctorId) throw new ApiError(403, "This patient is under another doctor");
  const bill = can(user.role, "billing.amounts")
    ? await one(`SELECT id,bill_no,patient_id,admission_id,discount_percent,tax_percent,subtotal,discount_amount,tax_amount,
                        total,paid,balance,payment_status,created_at,updated_at,created_by
                   FROM bills WHERE admission_id=$1`, [id])
    : undefined;
  const billSummary = user.role === "RECEPTION" && !bill
    ? await one<any>(`SELECT (b.id IS NOT NULL) AS "exists",COALESCE(b.balance<=0,false) AS settled,
                             COALESCE(b.total>0,false) AS has_charges
                        FROM (SELECT 1) seed LEFT JOIN bills b ON b.admission_id=$1`, [id])
    : undefined;
  const dischargeFields = user.role === "ADMIN"
    ? "ds.diagnosis,ds.summary,ds.advice,ds.follow_up_date,ds.follow_up_notes,ds.final_status,ds.balance_at_discharge,ds.override_used,ds.override_reason,ds.discharged_by,u.name AS discharged_by_name"
    : user.role === "RECEPTION"
      ? "ds.final_status,ds.follow_up_date,ds.follow_up_notes"
      : user.role === "DOCTOR" || user.role === "NURSE"
        ? "ds.diagnosis,ds.summary,ds.advice,ds.follow_up_date,ds.follow_up_notes,ds.final_status"
        : "ds.balance_at_discharge,ds.override_used";
  const discharge = await one<any>(
    `SELECT ds.id,ds.admission_id,ds.discharged_at,${dischargeFields},
            ad.admission_no
       FROM discharges ds JOIN admissions ad ON ad.id=ds.admission_id
       ${user.role === "ADMIN" ? "LEFT JOIN users u ON u.id=ds.discharged_by" : ""}
      WHERE ds.admission_id=$1`, [id]);
  const draft = user.role === "RECEPTION" || can(user.role, "discharge.clinical")
    ? await one<any>(`SELECT dd.admission_id,dd.diagnosis,dd.summary,dd.advice,dd.follow_up_date,dd.follow_up_notes,dd.final_status,
                             dd.written_by,dd.updated_at,u.name AS written_by_name,TRUE AS "exists"
                        FROM discharge_drafts dd LEFT JOIN users u ON u.id=dd.written_by WHERE dd.admission_id=$1`, [id])
    : undefined;
  return ok({
    admission: admissionForRole(user.role, admission),
    ...(can(user.role, "billing.amounts") ? { bill } : {}),
    ...(billSummary ? { billSummary } : {}),
    discharge: dischargeForRole(user.role, discharge),
    ...(draft !== undefined ? { draft: user.role === "RECEPTION" ? (draftForRole(user.role, draft) || { exists: false }) : draftForRole(user.role, draft) } : {}),
  });
});
