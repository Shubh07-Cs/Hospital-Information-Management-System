import { z } from "zod";
import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { one, tx } from "@/lib/db";
import { can } from "@/lib/permissions";

export const GET = route<{ id: string }>("appointments.view", async (_req, { params, user }) => {
  const id = idParam(params.id);
  const a = await one<any>(
    `SELECT a.*, to_char(a.slot_time,'HH24:MI') AS slot_time, p.full_name AS patient_name, p.uhid, p.age, p.gender, p.phone, p.blood_group,
            d.name AS doctor_name, dp.name AS department
       FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN doctors d ON d.id=a.doctor_id JOIN departments dp ON dp.id=a.department_id
      WHERE a.id=$1`, [id]);
  if (!a) throw new ApiError(404, "Appointment not found");
  if (user.role === "DOCTOR" && a.doctor_id !== user.doctorId) throw new ApiError(403, "This appointment is assigned to another doctor");
  return ok({ appointment: a });
});

const TRANSITIONS: Record<string, string[]> = {
  Booked: ["Confirmed", "Checked-in", "Cancelled"],
  Confirmed: ["Checked-in", "Cancelled"],
  "Checked-in": ["Cancelled"], // Completed only via consultation
  Completed: [],
  Cancelled: [],
};

const schema = z.object({ status: z.enum(["Booked", "Confirmed", "Checked-in", "Completed", "Cancelled"]) });

export const PATCH = route<{ id: string }>(["appointments.write", "consultation.write"], async (req, { params, user }) => {
  const id = idParam(params.id);
  const { status } = await body(req, schema);
  const result = await tx(async (c) => {
    const a = (await c.query("SELECT * FROM appointments WHERE id=$1 FOR UPDATE", [id])).rows[0];
    if (!a) throw new ApiError(404, "Appointment not found");
    if (user.role === "DOCTOR" && a.doctor_id !== user.doctorId) throw new ApiError(403, "This appointment is assigned to another doctor");
    // Doctors may only check patients in; reception/admin manage the rest
    if (!can(user.role, "appointments.write") && status !== "Checked-in") throw new ApiError(403, "Not allowed to set this status");
    if (!TRANSITIONS[a.status]?.includes(status))
      throw new ApiError(422, `Cannot change status from ${a.status} to ${status}${status === "Completed" ? " (complete it from the consultation screen)" : ""}`);
    const { rows } = await c.query("UPDATE appointments SET status=$2, updated_at=now() WHERE id=$1 RETURNING *", [id, status]);
    await audit(c, user.id, "STATUS", "appointment", id, { from: a.status, to: status });
    return rows[0];
  });
  return ok({ appointment: result });
});
