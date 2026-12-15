import { route, ok, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";
import { recalcBill } from "@/lib/billing";
import { lockEditableBill } from "@/lib/bill-guard";

export const DELETE = route<{ id: string; itemId: string }>("billing.write", async (_req, { params, user }) => {
  const id = idParam(params.id);
  const itemId = idParam(params.itemId);
  const totals = await tx(async (c) => {
    await lockEditableBill(c, id);
    const del = await c.query("DELETE FROM bill_items WHERE id=$1 AND bill_id=$2 RETURNING description, amount", [itemId, id]);
    if (!del.rows[0]) throw new ApiError(404, "Bill item not found");
    const t = await recalcBill(c, id);
    if (t.balance < 0) throw new ApiError(422, "Cannot remove: bill total would fall below the amount already paid");
    await audit(c, user.id, "REMOVE_ITEM", "bill", id, del.rows[0]);
    return t;
  });
  return ok({ totals });
});
