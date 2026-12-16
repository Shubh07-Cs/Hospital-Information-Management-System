import { z } from "zod";
import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";
import { dischargeSchema } from "@/lib/validators";
import { recalcBill } from "@/lib/billing";
import { can } from "@/lib/permissions";
import { dischargeForRole } from "@/lib/redact";

const clinicalKeys = ["diagnosis", "summary", "advice", "follow_up_date", "follow_up_notes", "final_status"] as const;
const optionsSchema = z.object({
  bed_after: z.enum(["Available", "Cleaning"]).default("Available"),
  override: z.boolean().default(false),
  override_reason: z.string().trim().max(2000).optional().nullable(),
}).strict();
const receptionSchema = z.object({
  bed_after: z.enum(["Available", "Cleaning"]).default("Available"),
  override: z.boolean().optional(),
  override_reason: z.string().trim().max(2000).optional().nullable(),
}).strict();

export const POST = route<{ id: string }>("discharge.write", async (req, { params, user }) => {
  const id = idParam(params.id);
  if (user.role === "DOCTOR") throw new ApiError(403, "Doctors can author discharge summaries but cannot finalise discharge");
  const raw = await body(req, z.record(z.string(), z.unknown()));
  const hasClinical = clinicalKeys.some((key) => Object.prototype.hasOwnProperty.call(raw, key));
  if (user.role === "RECEPTION" && raw.override === true)
    throw new ApiError(403, "Only an Admin can override discharge with pending dues");
  if (!can(user.role, "discharge.clinical") && hasClinical)
    throw new ApiError(422, "Clinical discharge details must be entered by the doctor");
  const clinical = can(user.role, "discharge.clinical") && hasClinical ? dischargeSchema.parse(raw) : null;
  const options = clinical
    ? { bed_after: clinical.bed_after, override: clinical.override, override_reason: clinical.override_reason }
    : user.role === "RECEPTION" ? receptionSchema.parse(raw) : optionsSchema.parse(raw);

  const out = await tx(async (c) => {
    const adm = (await c.query("SELECT id,admission_no,doctor_id,bed_id,status FROM admissions WHERE id=$1 FOR UPDATE", [id])).rows[0];
    if (!adm) throw new ApiError(404, "Admission not found");
    if (adm.status !== "Admitted") throw new ApiError(409, "Patient has already been discharged");
    if (user.role === "DOCTOR" && adm.doctor_id !== user.doctorId) throw new ApiError(403, "This patient is under another doctor");

    if (clinical) {
      await c.query(
        `INSERT INTO discharge_drafts (admission_id,diagnosis,summary,advice,follow_up_date,follow_up_notes,final_status,written_by,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())
         ON CONFLICT (admission_id) DO UPDATE SET diagnosis=$2,summary=$3,advice=$4,follow_up_date=$5,
           follow_up_notes=$6,final_status=$7,written_by=$8,updated_at=now()`,
        [id,clinical.diagnosis,clinical.summary,clinical.advice,clinical.follow_up_date,clinical.follow_up_notes,clinical.final_status,user.id]
      );
      await audit(c,user.id,"DISCHARGE_DRAFT","admission",id,{finalStatus:clinical.final_status});
    }

    const draft = (await c.query(
      `SELECT diagnosis,summary,advice,follow_up_date,follow_up_notes,final_status
         FROM discharge_drafts WHERE admission_id=$1 FOR UPDATE`, [id])).rows[0];
    if (!draft) throw new ApiError(422, "Waiting for the doctor's discharge summary");

    const bill = (await c.query("SELECT id FROM bills WHERE admission_id=$1", [id])).rows[0];
    if (!bill) throw new ApiError(422, "No bill found for this admission. Create the bill before discharge.");
    const totals = await recalcBill(c, bill.id);
    if (totals.total <= 0) throw new ApiError(422, "The bill has no charges. Add bed and other charges before discharge.");

    let overrideUsed = false;
    if (totals.balance > 0) {
      if (!options.override)
        throw new ApiError(422, `Discharge blocked: outstanding balance of ₹${totals.balance.toFixed(2)}. Settle the bill or use an Admin override.`, { balance: totals.balance });
      if (!can(user.role, "discharge.override")) throw new ApiError(403, "Only an Admin can override discharge with pending dues");
      if (!options.override_reason || options.override_reason.length < 10)
        throw new ApiError(422, "override_reason: Provide a reason (min 10 characters) for the override");
      overrideUsed = true;
    }

    const ds = (await c.query(
      `INSERT INTO discharges (admission_id, diagnosis, summary, advice, follow_up_date, follow_up_notes, final_status,
                               balance_at_discharge, override_used, override_reason, discharged_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [id,draft.diagnosis,draft.summary,draft.advice,draft.follow_up_date,draft.follow_up_notes,draft.final_status,
       totals.balance,overrideUsed,overrideUsed ? options.override_reason : null,user.id]
    )).rows[0];
    await c.query("UPDATE admissions SET status='Discharged', discharged_at=now() WHERE id=$1", [id]);
    await c.query("UPDATE beds SET status=$2 WHERE id=$1", [adm.bed_id, options.bed_after]);
    await audit(c, user.id, overrideUsed ? "DISCHARGE_OVERRIDE" : "DISCHARGE", "admission", id, {
      balance: totals.balance, overrideReason: overrideUsed ? options.override_reason : undefined, bedReleasedTo: options.bed_after,
    });
    return { discharge: { ...ds, admission_no: adm.admission_no } };
  });
  return ok({ discharge: dischargeForRole(user.role, out.discharge) }, 201);
});
