import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";
import { billItemSchema } from "@/lib/validators";
import { recalcBill } from "@/lib/billing";
import { lockEditableBill } from "@/lib/bill-guard";
import { can } from "@/lib/permissions";

export const POST = route<{ id: string }>(["billing.write", "billing.lab"], async (req, { params, user }) => {
  const id = idParam(params.id);
  const d = await body(req, billItemSchema);
  // Lab staff may only add Lab charges (enforced on the server, not just hidden in UI)
  if (!can(user.role, "billing.write") && d.category !== "Lab") throw new ApiError(403, "Lab users can only add Lab charges");
  const out = await tx(async (c) => {
    await lockEditableBill(c, id);
    const amount = Math.round(d.quantity * d.unit_price * 100) / 100;
    const item = (await c.query(
      `INSERT INTO bill_items (bill_id, category, description, quantity, unit_price, amount, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [id, d.category, d.description, d.quantity, d.unit_price, amount, user.id]
    )).rows[0];
    const totals = await recalcBill(c, id);
    await audit(c, user.id, "ADD_ITEM", "bill", id, { item: d.description, amount });
    return { item, totals };
  });
  return ok(user.role === "LAB"
    ? { item: { id: out.item.id, category: out.item.category, description: out.item.description, quantity: out.item.quantity, created_at: out.item.created_at } }
    : out, 201);
});
