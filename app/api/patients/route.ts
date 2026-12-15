import { route, ok, body, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { patientSchema } from "@/lib/validators";

export const GET = route("patients.view", async (req) => {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim();
  const limit = Math.min(Number(url.searchParams.get("limit")) || 50, 200);
  const params: unknown[] = [];
  let where = "";
  if (q) {
    params.push(`%${q.toLowerCase()}%`);
    where = `WHERE lower(p.full_name) LIKE $1 OR lower(p.uhid) LIKE $1 OR p.phone LIKE $1`;
  }
  params.push(limit);
  const rows = await query(
    `SELECT p.id, p.uhid, p.full_name, p.age, p.dob, p.gender, p.phone, p.created_at,
            EXISTS (SELECT 1 FROM admissions a WHERE a.patient_id=p.id AND a.status='Admitted') AS is_admitted
       FROM patients p ${where} ORDER BY p.created_at DESC LIMIT $${params.length}`,
    params
  );
  return ok({ patients: rows });
});

export const POST = route("patients.write", async (req, { user }) => {
  const d = await body(req, patientSchema);
  const patient = await tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO patients (full_name, dob, age, gender, phone, email, address, blood_group, emergency_contact_name, emergency_contact_phone)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [d.full_name, d.dob, d.age ?? null, d.gender, d.phone, d.email, d.address, d.blood_group, d.emergency_contact_name, d.emergency_contact_phone]
    );
    await audit(c, user.id, "CREATE", "patient", rows[0].id, { uhid: rows[0].uhid });
    return rows[0];
  });
  return ok({ patient }, 201);
});
