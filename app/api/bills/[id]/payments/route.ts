import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";
import { paymentSchema } from "@/lib/validators";
import { recalcBill } from "@/lib/billing";

export const POST = route<{ id: string }>("payments.write", async (req, { params, user }) => {
  const id = idParam(params.id);
  const d = await body(req, paymentSchema);
  const out = await tx(async (c) => {
    const totals = await recalcBill(c, id); // also locks the bill row
    if (totals.balance <= 0) throw new ApiError(409, "This bill is already fully paid");
    const amount = Math.round(d.amount * 100) / 100;
    if (amount > totals.balance) throw new ApiError(422, `amount: Payment exceeds outstanding balance (₹${totals.balance.toFixed(2)})`);
    if (["Card", "UPI", "Bank Transfer"].includes(d.mode) && !d.reference)
      throw new ApiError(422, `reference: Transaction reference is required for ${d.mode} payments`);
    const payment = (await c.query(
      "INSERT INTO payments (bill_id, amount, mode, reference, received_by) VALUES ($1,$2,$3,$4,$5) RETURNING *",
      [id, amount, d.mode, d.reference, user.id]
    )).rows[0];
    const t = await recalcBill(c, id);
    await audit(c, user.id, "PAYMENT", "bill", id, { amount, mode: d.mode });
    return { payment, totals: t };
  });
  return ok(out, 201);
});
