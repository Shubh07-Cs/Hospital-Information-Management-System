import type { PoolClient } from "pg";
import { ApiError, audit } from "./api";
import { query } from "./db";
import { SQL_TODAY } from "./time";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export async function getDoctorSlots(doctorId: number, date: string) {
  const d = await (await import("./db")).one<any>(
    `SELECT id, active, available_days, slot_minutes,
            EXTRACT(EPOCH FROM slot_start)::int/60 AS start_min, EXTRACT(EPOCH FROM slot_end)::int/60 AS end_min
       FROM doctors WHERE id=$1`,
    [doctorId]
  );
  if (!d) throw new ApiError(404, "Doctor not found");
  const day = DAYS[new Date(date + "T00:00:00Z").getUTCDay()];
  if (!d.active || !d.available_days.includes(day)) return { available: false, day, slots: [] as any[] };
  const booked = new Set((await query<{ t: string }>(
    `SELECT to_char(slot_time,'HH24:MI') AS t FROM appointments WHERE doctor_id=$1 AND appointment_date=$2 AND status<>'Cancelled'`,
    [doctorId, date]
  )).map((r) => r.t));
  const slots = [];
  for (let m = d.start_min; m + d.slot_minutes <= d.end_min; m += d.slot_minutes) {
    const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    slots.push({ time, booked: booked.has(time) });
  }
  return { available: true, day, slots };
}

export async function createAppointment(
  client: PoolClient,
  input: { patientId: number; doctorId: number; date: string; slotTime: string; reason?: string | null },
  options: { createdByUserId: number | null; source: "STAFF" | "PORTAL" }
) {
  const doc = (await client.query(
    `SELECT id, department_id, active, available_days, slot_minutes,
            EXTRACT(EPOCH FROM slot_start)::int/60 AS s, EXTRACT(EPOCH FROM slot_end)::int/60 AS e,
            ($2::date < ${SQL_TODAY}) AS in_past
       FROM doctors WHERE id=$1`,
    [input.doctorId, input.date]
  )).rows[0];
  if (!doc || !doc.active) throw new ApiError(400, "Doctor not found or inactive");
  if (doc.in_past) throw new ApiError(422, "Cannot book an appointment in the past");
  const day = DAYS[new Date(input.date + "T00:00:00Z").getUTCDay()];
  if (!doc.available_days.includes(day)) throw new ApiError(422, `Doctor is not available on ${day}`);
  const [h, m] = input.slotTime.split(":").map(Number);
  const mins = h * 60 + m;
  if (mins < doc.s || mins + doc.slot_minutes > doc.e || (mins - doc.s) % doc.slot_minutes !== 0)
    throw new ApiError(422, "Selected time is not a valid slot for this doctor");
  const p = (await client.query("SELECT id FROM patients WHERE id=$1", [input.patientId])).rows[0];
  if (!p) throw new ApiError(400, "Patient not found");
  const dup = (await client.query(
    `SELECT 1 FROM appointments WHERE patient_id=$1 AND doctor_id=$2 AND appointment_date=$3 AND status NOT IN ('Cancelled','Completed')`,
    [input.patientId, input.doctorId, input.date]
  )).rows[0];
  if (dup) throw new ApiError(409, "This patient already has an active appointment with this doctor on that date");
  const { rows } = await client.query(
    `INSERT INTO appointments (patient_id, doctor_id, department_id, appointment_date, slot_time, reason, created_by, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [input.patientId, input.doctorId, doc.department_id, input.date, input.slotTime, input.reason ?? null, options.createdByUserId, options.source]
  );
  if (options.createdByUserId) await audit(client, options.createdByUserId, "CREATE", "appointment", rows[0].id);
  return rows[0];
}
