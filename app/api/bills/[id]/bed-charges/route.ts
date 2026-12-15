import { route, ok, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";
import { recalcBill } from "@/lib/billing";
import { lockEditableBill } from "@/lib/bill-guard";

const AUTO_PREFIX = "Bed charges:";

/** Adds/refreshes the room/bed line = days stayed × ward daily rate. Idempotent. */
export const POST = route<{ id: string }>("billing.write", async (_req, { params, user }) => {
  const id = idParam(params.id);
  const out = await tx(async (c) => {
    const bill = await lockEditableBill(c, id);
    if (!bill.admission_id) throw new ApiError(422, "Bed charges apply only to IPD (admission) bills");
    const a = (await c.query(
      `SELECT w.name AS ward, w.daily_rate, b.bed_number,
              GREATEST(1, CEIL(EXTRACT(EPOCH FROM (now() - ad.admitted_at))/86400))::int AS days
         FROM admissions ad JOIN beds b ON b.id=ad.bed_id JOIN wards w ON w.id=b.ward_id WHERE ad.id=$1`,
      [bill.admission_id]
    )).rows[0];
    await c.query("DELETE FROM bill_items WHERE bill_id=$1 AND category='Room/Bed' AND description LIKE $2", [id, AUTO_PREFIX + "%"]);
    const desc = `${AUTO_PREFIX} ${a.ward} / ${a.bed_number} (${a.days} day${a.days > 1 ? "s" : ""})`;
    await c.query(
      "INSERT INTO bill_items (bill_id, category, description, quantity, unit_price, amount, created_by) VALUES ($1,'Room/Bed',$2,$3,$4,$5,$6)",
      [id, desc, a.days, a.daily_rate, Math.round(a.days * a.daily_rate * 100) / 100, user.id]
    );
    const totals = await recalcBill(c, id);
    if (totals.balance < 0) throw new ApiError(422, "Recalculated bill would fall below amount already paid");
    await audit(c, user.id, "BED_CHARGES", "bill", id, { days: a.days, rate: a.daily_rate });
    return { totals, days: a.days };
  });
  return ok(out);
});
