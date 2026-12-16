import { route, ok, idParam, ApiError } from "@/lib/api";
import { one, query } from "@/lib/db";
import { dateStr } from "@/lib/validators";
import { getDoctorSlots } from "@/lib/appointments";

/** Returns the doctor's slots for a date with availability (booked slots marked). */
export const GET = route<{ id: string }>(["appointments.view", "doctors.view"], async (req, { params }) => {
  const id = idParam(params.id);
  const date = dateStr.parse(new URL(req.url).searchParams.get("date"));
  const result = await getDoctorSlots(id, date);
  return ok(result);
});
