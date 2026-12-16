import { route, ok, body, ApiError, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { appointmentSchema, APPT_STATUSES } from "@/lib/validators";
import { SQL_TODAY } from "@/lib/time";
import { createAppointment } from "@/lib/appointments";

export const GET = route("appointments.view", async (req, { user }) => {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const status = url.searchParams.get("status") || "";
  const date = url.searchParams.get("date") || "";
  const doctorId = Number(url.searchParams.get("doctorId")) || null;
  const params: unknown[] = [];
  const where: string[] = [];
  if (q) { params.push(`%${q}%`); where.push(`(lower(p.full_name) LIKE $${params.length} OR lower(p.uhid) LIKE $${params.length} OR p.phone LIKE $${params.length})`); }
  if (status && (APPT_STATUSES as readonly string[]).includes(status)) { params.push(status); where.push(`a.status=$${params.length}`); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) { params.push(date); where.push(`a.appointment_date=$${params.length}`); }
  // Doctors only ever see their own appointments (enforced server-side)
  const effDoctor = user.role === "DOCTOR" ? user.doctorId ?? -1 : doctorId;
  if (effDoctor) { params.push(effDoctor); where.push(`a.doctor_id=$${params.length}`); }
  const rows = await query(
    `SELECT a.id, a.appointment_date, to_char(a.slot_time,'HH24:MI') AS slot_time, a.status, a.reason,
            p.id AS patient_id, p.full_name AS patient_name, p.uhid, p.phone,
            d.id AS doctor_id, d.name AS doctor_name, dp.name AS department, a.source,
            (a.appointment_date = ${SQL_TODAY}) AS is_today
       FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id
       JOIN departments dp ON dp.id=a.department_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY a.appointment_date DESC, a.slot_time ASC LIMIT 300`,
    params
  );
  return ok({ appointments: rows });
});

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const POST = route("appointments.write", async (req, { user }) => {
  const d = await body(req, appointmentSchema);
  const appt = await tx(async (c) => {
    return createAppointment(c, {
      patientId: d.patient_id,
      doctorId: d.doctor_id,
      date: d.appointment_date,
      slotTime: d.slot_time,
      reason: d.reason,
    }, { createdByUserId: user.id, source: "STAFF" });
  });
  return ok({ appointment: appt }, 201);
});
