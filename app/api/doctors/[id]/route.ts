import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";
import { doctorSchema } from "@/lib/validators";

export const PATCH = route<{ id: string }>("doctors.write", async (req, { params, user }) => {
  const id = idParam(params.id);
  const d = await body(req, doctorSchema);
  const doctor = await tx(async (c) => {
    const { rows } = await c.query(
      `UPDATE doctors SET name=$2, department_id=$3, speciality=$4, phone=$5, consultation_fee=$6, available_days=$7,
              slot_start=$8, slot_end=$9, slot_minutes=$10, user_id=$11, active=COALESCE($12, active) WHERE id=$1 RETURNING *`,
      [id, d.name, d.department_id, d.speciality, d.phone, d.consultation_fee, d.available_days, d.slot_start, d.slot_end, d.slot_minutes, d.user_id ?? null, d.active ?? null]
    );
    if (!rows[0]) throw new ApiError(404, "Doctor not found");
    await audit(c, user.id, "UPDATE", "doctor", id);
    return rows[0];
  });
  return ok({ doctor });
});
