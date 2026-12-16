import { z } from "zod";
import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { one, query, tx } from "@/lib/db";
import { recalcBill } from "@/lib/billing";
import { lockEditableBill } from "@/lib/bill-guard";
import { billDetailForRole } from "@/lib/redact";

export const GET = route<{ id: string }>("billing.view", async (req, { params, user }) => {
  const id = idParam(params.id);
  const isLab = user.role === "LAB";
  if (new URL(req.url).searchParams.get("print") === "true" && isLab)
    throw new ApiError(403, "Invoice printing is restricted to authorised billing staff");
  const billColumns = isLab
    ? "b.id,b.bill_no,b.patient_id,p.full_name AS patient_name,p.uhid,ad.admission_no,ad.status AS admission_status,b.created_at"
    : `b.id,b.bill_no,b.patient_id,p.full_name AS patient_name,p.uhid,p.phone,p.address,b.admission_id,
       ad.admission_no,ad.status AS admission_status,ad.admitted_at,ad.discharged_at,w.name AS ward_name,w.daily_rate,bd.bed_number,
       CASE WHEN ad.id IS NULL THEN NULL ELSE GREATEST(1,CEIL(EXTRACT(EPOCH FROM (COALESCE(ad.discharged_at,now())-ad.admitted_at))/86400))::int END AS stay_days,
       b.discount_percent,b.tax_percent,b.subtotal,b.discount_amount,b.tax_amount,b.total,b.paid,b.balance,b.payment_status,
       b.created_at,b.updated_at,b.created_by`;
  const bill = await one<any>(
    `SELECT ${billColumns}
       FROM bills b JOIN patients p ON p.id=b.patient_id
       LEFT JOIN admissions ad ON ad.id=b.admission_id LEFT JOIN beds bd ON bd.id=ad.bed_id LEFT JOIN wards w ON w.id=bd.ward_id
      WHERE b.id=$1`, [id]);
  if (!bill) throw new ApiError(404, "Bill not found");
  const [items, payments] = await Promise.all([
    query(`SELECT i.id,${isLab ? "" : "i.bill_id,"}i.category,i.description,i.quantity,${isLab ? "" : "i.unit_price,i.amount,i.created_by,"}i.created_at
             ${isLab ? "" : ",u.name AS added_by"}
             FROM bill_items i ${isLab ? "" : "LEFT JOIN users u ON u.id=i.created_by"}
            WHERE i.bill_id=$1 ${isLab ? "AND i.category='Lab'" : ""} ORDER BY i.id`, [id]),
    isLab ? Promise.resolve(undefined) : query(
      "SELECT pm.id,pm.bill_id,pm.amount,pm.mode,pm.reference,pm.paid_at,pm.received_by,u.name AS received_by_name FROM payments pm LEFT JOIN users u ON u.id=pm.received_by WHERE pm.bill_id=$1 ORDER BY pm.paid_at", [id]),
  ]);
  return ok(billDetailForRole(user.role, { bill, items, payments }));
});

const schema = z.object({
  discount_percent: z.coerce.number().min(0).max(100),
  tax_percent: z.coerce.number().min(0).max(100),
});

export const PATCH = route<{ id: string }>("billing.write", async (req, { params, user }) => {
  const id = idParam(params.id);
  const d = await body(req, schema);
  const totals = await tx(async (c) => {
    await lockEditableBill(c, id);
    await c.query("UPDATE bills SET discount_percent=$2, tax_percent=$3 WHERE id=$1", [id, d.discount_percent, d.tax_percent]);
    const t = await recalcBill(c, id);
    if (t.balance < 0) throw new ApiError(422, "Discount would make the bill lower than the amount already paid");
    await audit(c, user.id, "ADJUST", "bill", id, d);
    return t;
  });
  return ok({ totals });
});
