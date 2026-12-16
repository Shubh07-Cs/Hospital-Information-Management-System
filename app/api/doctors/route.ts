import { route, ok, body, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { doctorSchema } from "@/lib/validators";
import { can } from "@/lib/permissions";
import { doctorForRole } from "@/lib/redact";

export const GET = route("doctors.view", async (req, { user }) => {
  const url = new URL(req.url);
  const dep = Number(url.searchParams.get("departmentId")) || null;
  const activeOnly = url.searchParams.get("active") === "true";
  const rows = await query<any>(
    `SELECT d.id,d.name,d.department_id,d.speciality,d.consultation_fee,d.available_days,
            d.slot_minutes,d.active,
            ${can(user.role, "staff.contacts") ? "d.phone," : ""}
            ${user.role === "ADMIN" ? "d.user_id,u.email AS user_email," : ""}
            dp.name AS department,
            to_char(d.slot_start,'HH24:MI') AS slot_start, to_char(d.slot_end,'HH24:MI') AS slot_end
       FROM doctors d JOIN departments dp ON dp.id=d.department_id
       ${user.role === "ADMIN" ? "LEFT JOIN users u ON u.id=d.user_id" : ""}
      WHERE ($1::int IS NULL OR d.department_id=$1) AND ($2::bool = false OR d.active)
      ORDER BY d.name`,
    [dep, activeOnly]
  );
  return ok({ doctors: rows.map((row) => doctorForRole(user.role, row)) });
});

export const POST = route("doctors.write", async (req, { user }) => {
  const d = await body(req, doctorSchema);
  const doctor = await tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO doctors (name, department_id, speciality, phone, consultation_fee, available_days, slot_start, slot_end, slot_minutes, user_id, active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11,true)) RETURNING *`,
      [d.name, d.department_id, d.speciality, d.phone, d.consultation_fee, d.available_days, d.slot_start, d.slot_end, d.slot_minutes, d.user_id ?? null, d.active ?? null]
    );
    await audit(c, user.id, "CREATE", "doctor", rows[0].id);
    return rows[0];
  });
  return ok({ doctor }, 201);
});
