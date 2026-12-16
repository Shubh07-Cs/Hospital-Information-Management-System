import { z } from "zod";
import { route, ok, body, ApiError, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { defaultTaxPercent } from "@/lib/billing";

export const GET = route("billing.view", async (req, { user }) => {
  const url = new URL(req.url);
  const status = user.role === "LAB" ? null : url.searchParams.get("status");
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const params: unknown[] = [["Unpaid", "Partially Paid", "Paid"].includes(status || "") ? status : null];
  let extra = "";
  if (q) { params.push(`%${q}%`); extra = ` AND (lower(p.full_name) LIKE $2 OR lower(p.uhid) LIKE $2 OR lower(b.bill_no) LIKE $2)`; }
  const fields = user.role === "LAB"
    ? "b.id,b.bill_no,b.created_at,p.id AS patient_id,p.full_name AS patient_name,p.uhid,ad.admission_no,ad.status AS admission_status"
    : `b.id,b.bill_no,b.total,b.paid,b.balance,b.payment_status,b.created_at,
       p.id AS patient_id,p.full_name AS patient_name,p.uhid,ad.admission_no,ad.status AS admission_status,
       (SELECT COUNT(*) FROM bill_items i WHERE i.bill_id=b.id)::int AS item_count`;
  const bills = await query(
    `SELECT ${fields}
       FROM bills b JOIN patients p ON p.id=b.patient_id LEFT JOIN admissions ad ON ad.id=b.admission_id
      WHERE ($1::text IS NULL OR b.payment_status=$1) ${extra}
      ORDER BY b.created_at DESC LIMIT 300`,
    params
  );
  return ok({ bills });
});

const schema = z.object({ patient_id: z.coerce.number().int().positive() });

export const POST = route("billing.write", async (req, { user }) => {
  const d = await body(req, schema);
  const bill = await tx(async (c) => {
    const p = (await c.query("SELECT id FROM patients WHERE id=$1", [d.patient_id])).rows[0];
    if (!p) throw new ApiError(400, "Patient not found");
    const tax = await defaultTaxPercent(c);
    const { rows } = await c.query("INSERT INTO bills (patient_id, tax_percent, created_by) VALUES ($1,$2,$3) RETURNING *", [d.patient_id, tax, user.id]);
    await audit(c, user.id, "CREATE", "bill", rows[0].id);
    return rows[0];
  });
  return ok({ bill }, 201);
});
