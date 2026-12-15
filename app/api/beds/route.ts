import { z } from "zod";
import { route, ok, body, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";

export const GET = route(["beds.view", "admissions.write"], async (req) => {
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const wardId = Number(url.searchParams.get("wardId")) || null;
  const beds = await query(
    `SELECT b.id, b.bed_number, b.status, w.id AS ward_id, w.name AS ward_name, w.type AS ward_type, w.daily_rate,
            ad.id AS admission_id, ad.admission_no, p.full_name AS patient_name, p.uhid
       FROM beds b JOIN wards w ON w.id=b.ward_id
       LEFT JOIN admissions ad ON ad.bed_id=b.id AND ad.status='Admitted'
       LEFT JOIN patients p ON p.id=ad.patient_id
      WHERE ($1::text IS NULL OR b.status=$1) AND ($2::int IS NULL OR b.ward_id=$2)
      ORDER BY w.name, b.bed_number`,
    [status || null, wardId]
  );
  return ok({ beds });
});

const schema = z.object({ ward_id: z.coerce.number().int().positive(), bed_number: z.string().trim().min(1).max(20) });

export const POST = route("wards.write", async (req, { user }) => {
  const d = await body(req, schema);
  const bed = await tx(async (c) => {
    const { rows } = await c.query("INSERT INTO beds (ward_id, bed_number) VALUES ($1,$2) RETURNING *", [d.ward_id, d.bed_number]);
    await audit(c, user.id, "CREATE", "bed", rows[0].id);
    return rows[0];
  });
  return ok({ bed }, 201);
});
