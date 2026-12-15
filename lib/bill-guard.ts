import type { Db } from "./db";
import { ApiError } from "./api";

/** Locks the bill row and ensures it is still editable (not linked to a discharged admission). */
export async function lockEditableBill(db: Db, billId: number) {
  const { rows } = await db.query(
    `SELECT b.*, ad.status AS admission_status FROM bills b LEFT JOIN admissions ad ON ad.id=b.admission_id WHERE b.id=$1 FOR UPDATE OF b`,
    [billId]
  );
  const b = rows[0];
  if (!b) throw new ApiError(404, "Bill not found");
  if (b.admission_status === "Discharged") throw new ApiError(409, "Bill is finalised (patient discharged); charges cannot be changed");
  return b;
}
