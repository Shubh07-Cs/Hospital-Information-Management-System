import { route, ok } from "@/lib/api";
import { one, query } from "@/lib/db";
import { SQL_TODAY } from "@/lib/time";
import { can } from "@/lib/permissions";

export const GET = route("dashboard.view", async (_req, { user }) => {
  const doctorFilter = user.role === "DOCTOR" && user.doctorId ? `AND a.doctor_id=${Number(user.doctorId)}` : "";
  const amounts = can(user.role, "billing.amounts");
  const appointments = can(user.role, "appointments.view");
  const stats = await one<any>(`
    SELECT
      (SELECT COUNT(*) FROM patients)::int AS total_patients,
      (SELECT COUNT(*) FROM appointments a WHERE appointment_date=${SQL_TODAY} AND status<>'Cancelled' ${doctorFilter})::int AS today_appointments,
      (SELECT COUNT(*) FROM beds WHERE status='Occupied')::int AS occupied_beds,
      (SELECT COUNT(*) FROM beds WHERE status='Available')::int AS available_beds,
      (SELECT COUNT(*) FROM beds)::int AS total_beds,
      (SELECT COUNT(*) FROM admissions WHERE status='Admitted')::int AS active_admissions
      ${amounts ? `,(SELECT COALESCE(SUM(balance),0) FROM bills WHERE balance>0) AS pending_dues,
      (SELECT COUNT(*) FROM bills WHERE balance>0)::int AS pending_bills` : ""}
  `);
  const todays = appointments ? await query(`
    SELECT a.id, a.slot_time, a.status, a.source, p.full_name AS patient_name, p.uhid, d.name AS doctor_name
      FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id
     WHERE a.appointment_date=${SQL_TODAY} ${doctorFilter} ORDER BY a.slot_time LIMIT 8`) : undefined;
  const wards = await query(`
    SELECT w.name, COUNT(b.*)::int AS total,
           COUNT(*) FILTER (WHERE b.status='Occupied')::int AS occupied,
           COUNT(*) FILTER (WHERE b.status='Available')::int AS available
      FROM wards w LEFT JOIN beds b ON b.ward_id=w.id GROUP BY w.id ORDER BY w.name`);
  const dues = amounts ? await query(`
    SELECT b.id, b.bill_no, b.balance, b.payment_status, p.full_name AS patient_name, p.uhid
      FROM bills b JOIN patients p ON p.id=b.patient_id WHERE b.balance>0 ORDER BY b.balance DESC LIMIT 5`) : undefined;
  return ok({ stats, wards, ...(todays ? { todays } : {}), ...(dues ? { dues } : {}) });
});
