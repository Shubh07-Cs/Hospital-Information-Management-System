import type { Db } from "./db";
import { ApiError } from "./api";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Recompute bill totals from items/payments. Must be called inside the same transaction as the change. */
export async function recalcBill(db: Db, billId: number) {
  const { rows } = await db.query(
    `SELECT b.discount_percent, b.tax_percent,
            COALESCE((SELECT SUM(amount) FROM bill_items WHERE bill_id=b.id),0) AS subtotal,
            COALESCE((SELECT SUM(amount) FROM payments   WHERE bill_id=b.id),0) AS paid
       FROM bills b WHERE b.id=$1 FOR UPDATE`,
    [billId]
  );
  const b = rows[0];
  if (!b) throw new ApiError(404, "Bill not found");
  const subtotal = r2(Number(b.subtotal));
  const discount = r2((subtotal * Number(b.discount_percent)) / 100);
  const taxable = subtotal - discount;
  const tax = r2((taxable * Number(b.tax_percent)) / 100);
  const total = r2(taxable + tax);
  const paid = r2(Number(b.paid));
  const balance = r2(total - paid);
  const status = paid <= 0 ? (total === 0 ? "Unpaid" : "Unpaid") : balance <= 0 ? "Paid" : "Partially Paid";
  await db.query(
    `UPDATE bills SET subtotal=$2, discount_amount=$3, tax_amount=$4, total=$5, paid=$6, balance=$7,
            payment_status=$8, updated_at=now() WHERE id=$1`,
    [billId, subtotal, discount, tax, total, paid, balance, status]
  );
  return { subtotal, discount, tax, total, paid, balance, status };
}

export async function defaultTaxPercent(db: Db): Promise<number> {
  const { rows } = await db.query("SELECT value FROM settings WHERE key='tax_percent'");
  return rows[0] ? Number(rows[0].value) : 0;
}
