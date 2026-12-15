import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";
import { dischargeSchema } from "@/lib/validators";
import { recalcBill } from "@/lib/billing";
import { can } from "@/lib/permissions";

export const POST = route<{ id: string }>("discharge.write", async (req, { params, user }) => {
  const id = idParam(params.id);
  const d = await body(req, dischargeSchema);
  const out = await tx(async (c) => {
    const adm = (await c.query("SELECT * FROM admissions WHERE id=$1 FOR UPDATE", [id])).rows[0];
    if (!adm) throw new ApiError(404, "Admission not found");
    if (adm.status !== "Admitted") throw new ApiError(409, "Patient has already been discharged");
    if (user.role === "DOCTOR" && adm.doctor_id !== user.doctorId) throw new ApiError(403, "This patient is under another doctor");

    const bill = (await c.query("SELECT id FROM bills WHERE admission_id=$1", [id])).rows[0];
    if (!bill) throw new ApiError(422, "No bill found for this admission. Create the bill before discharge.");
    const totals = await recalcBill(c, bill.id);
    if (totals.total <= 0) throw new ApiError(422, "The bill has no charges. Add bed and other charges before discharge.");

    let overrideUsed = false;
    if (totals.balance > 0) {
      if (!d.override)
        throw new ApiError(422, `Discharge blocked: outstanding balance of ₹${totals.balance.toFixed(2)}. Settle the bill or use an Admin override.`, { balance: totals.balance });
      if (!can(user.role, "discharge.override")) throw new ApiError(403, "Only an Admin can override discharge with pending dues");
      if (!d.override_reason || d.override_reason.length < 10)
        throw new ApiError(422, "override_reason: Provide a reason (min 10 characters) for the override");
      overrideUsed = true;
    }

    const ds = (await c.query(
      `INSERT INTO discharges (admission_id, diagnosis, summary, advice, follow_up_date, follow_up_notes, final_status,
                               balance_at_discharge, override_used, override_reason, discharged_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [id, d.diagnosis, d.summary, d.advice, d.follow_up_date, d.follow_up_notes, d.final_status,
       totals.balance, overrideUsed, overrideUsed ? d.override_reason : null, user.id]
    )).rows[0];
    await c.query("UPDATE admissions SET status='Discharged', discharged_at=now() WHERE id=$1", [id]);
    await c.query("UPDATE beds SET status=$2 WHERE id=$1", [adm.bed_id, d.bed_after]);
    await audit(c, user.id, overrideUsed ? "DISCHARGE_OVERRIDE" : "DISCHARGE", "admission", id, {
      balance: totals.balance, overrideReason: overrideUsed ? d.override_reason : undefined, bedReleasedTo: d.bed_after,
    });
    return { discharge: ds };
  });
  return ok(out, 201);
});
