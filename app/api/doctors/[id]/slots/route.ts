import { route, ok, idParam, ApiError } from "@/lib/api";
import { one, query } from "@/lib/db";
import { dateStr } from "@/lib/validators";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Returns the doctor's slots for a date with availability (booked slots marked). */
export const GET = route<{ id: string }>(["appointments.view", "doctors.view"], async (req, { params }) => {
  const id = idParam(params.id);
  const date = dateStr.parse(new URL(req.url).searchParams.get("date"));
  const d = await one<any>(
    `SELECT id, active, available_days, slot_minutes,
            EXTRACT(EPOCH FROM slot_start)::int/60 AS start_min, EXTRACT(EPOCH FROM slot_end)::int/60 AS end_min
       FROM doctors WHERE id=$1`, [id]);
  if (!d) throw new ApiError(404, "Doctor not found");
  const day = DAYS[new Date(date + "T00:00:00Z").getUTCDay()];
  if (!d.active || !d.available_days.includes(day)) return ok({ available: false, day, slots: [] });
  const booked = new Set(
    (await query<{ t: string }>(
      `SELECT to_char(slot_time,'HH24:MI') AS t FROM appointments WHERE doctor_id=$1 AND appointment_date=$2 AND status<>'Cancelled'`,
      [id, date]
    )).map((r) => r.t)
  );
  const slots = [];
  for (let m = d.start_min; m + d.slot_minutes <= d.end_min; m += d.slot_minutes) {
    const t = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    slots.push({ time: t, booked: booked.has(t) });
  }
  return ok({ available: true, day, slots });
});
