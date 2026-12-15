import { route, ok, body, ApiError, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { appointmentSchema, APPT_STATUSES } from "@/lib/validators";
import { SQL_TODAY } from "@/lib/time";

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
            d.id AS doctor_id, d.name AS doctor_name, dp.name AS department,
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
    const doc = (await c.query(
      `SELECT id, department_id, active, available_days, slot_minutes,
              EXTRACT(EPOCH FROM slot_start)::int/60 AS s, EXTRACT(EPOCH FROM slot_end)::int/60 AS e,
              ($2::date < ${SQL_TODAY}) AS in_past
         FROM doctors WHERE id=$1`, [d.doctor_id, d.appointment_date])).rows[0];
    if (!doc || !doc.active) throw new ApiError(400, "Doctor not found or inactive");
    if (doc.in_past) throw new ApiError(422, "Cannot book an appointment in the past");
    const day = DAYS[new Date(d.appointment_date + "T00:00:00Z").getUTCDay()];
    if (!doc.available_days.includes(day)) throw new ApiError(422, `Doctor is not available on ${day}`);
    const [h, m] = d.slot_time.split(":").map(Number);
    const mins = h * 60 + m;
    if (mins < doc.s || mins + doc.slot_minutes > doc.e || (mins - doc.s) % doc.slot_minutes !== 0)
      throw new ApiError(422, "Selected time is not a valid slot for this doctor");
    const p = (await c.query("SELECT id FROM patients WHERE id=$1", [d.patient_id])).rows[0];
    if (!p) throw new ApiError(400, "Patient not found");
    const dup = (await c.query(
      `SELECT 1 FROM appointments WHERE patient_id=$1 AND doctor_id=$2 AND appointment_date=$3 AND status NOT IN ('Cancelled','Completed')`,
      [d.patient_id, d.doctor_id, d.appointment_date])).rows[0];
    if (dup) throw new ApiError(409, "This patient already has an active appointment with this doctor on that date");
    // The partial unique index uq_doctor_slot_active guarantees no double-booking even under concurrency.
    const { rows } = await c.query(
      `INSERT INTO appointments (patient_id, doctor_id, department_id, appointment_date, slot_time, reason, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [d.patient_id, d.doctor_id, doc.department_id, d.appointment_date, d.slot_time, d.reason, user.id]
    );
    await audit(c, user.id, "CREATE", "appointment", rows[0].id);
    return rows[0];
  });
  return ok({ appointment: appt }, 201);
});
