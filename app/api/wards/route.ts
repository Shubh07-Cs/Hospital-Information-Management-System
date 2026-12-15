import { z } from "zod";
import { route, ok, body, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";

export const GET = route("beds.view", async () => {
  const wards = await query(`
    SELECT w.*, COUNT(b.*)::int AS total_beds,
           COUNT(*) FILTER (WHERE b.status='Available')::int AS available,
           COUNT(*) FILTER (WHERE b.status='Occupied')::int AS occupied
      FROM wards w LEFT JOIN beds b ON b.ward_id=w.id GROUP BY w.id ORDER BY w.name`);
  return ok({ wards });
});

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.enum(["General", "Semi-Private", "Private", "ICU"]),
  floor: z.string().trim().max(40).optional().nullable(),
  daily_rate: z.coerce.number().min(0).max(1000000),
});

export const POST = route("wards.write", async (req, { user }) => {
  const d = await body(req, schema);
  const ward = await tx(async (c) => {
    const { rows } = await c.query("INSERT INTO wards (name,type,floor,daily_rate) VALUES ($1,$2,$3,$4) RETURNING *", [d.name, d.type, d.floor ?? null, d.daily_rate]);
    await audit(c, user.id, "CREATE", "ward", rows[0].id);
    return rows[0];
  });
  return ok({ ward }, 201);
});
