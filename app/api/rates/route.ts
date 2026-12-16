import { z } from "zod";
import { route, ok, body, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { BILL_CATEGORIES } from "@/lib/validators";

export const GET = route("billing.view", async (_req, { user }) => ok({
  rates: user.role === "LAB"
    ? await query("SELECT id,code,name,category,rate,active FROM charge_rates WHERE category='Lab' ORDER BY name")
    : await query("SELECT * FROM charge_rates ORDER BY category, name"),
}));

const schema = z.object({
  code: z.string().trim().min(2).max(20).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  category: z.enum(BILL_CATEGORIES),
  rate: z.coerce.number().min(0).max(10000000),
});

export const POST = route("settings.manage", async (req, { user }) => {
  const d = await body(req, schema);
  const rate = await tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO charge_rates (code,name,category,rate) VALUES ($1,$2,$3,$4)
       ON CONFLICT (code) DO UPDATE SET name=$2, category=$3, rate=$4 RETURNING *`,
      [d.code, d.name, d.category, d.rate]
    );
    await audit(c, user.id, "UPSERT", "charge_rate", rows[0].id, d);
    return rows[0];
  });
  return ok({ rate }, 201);
});
