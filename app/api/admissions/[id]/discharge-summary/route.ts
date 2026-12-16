import { z } from "zod";
import { route, ok, body, ApiError, audit } from "@/lib/api";
import { one, tx } from "@/lib/db";
import { can } from "@/lib/permissions";
import { draftForRole } from "@/lib/redact";
import { dateStr } from "@/lib/validators";

const draftSchema = z.object({
  diagnosis: z.string().trim().min(2, "Final diagnosis is required").max(2000),
  summary: z.string().trim().min(5, "Discharge summary is required").max(5000),
  advice: z.string().trim().max(2000).optional().nullable(),
  follow_up_date: dateStr.optional().nullable().or(z.literal("")).transform((v) => v || null),
  follow_up_notes: z.string().trim().max(2000).optional().nullable(),
  final_status: z.enum(["Recovered", "Improved", "Referred", "LAMA", "Deceased"]).default("Recovered"),
}).strict();

export const GET = route<{ id: string }>("admissions.view", async (_req, { params, user }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, "Invalid id");
  if (user.role !== "RECEPTION" && !can(user.role, "discharge.clinical"))
    throw new ApiError(403, "You do not have permission to view this discharge summary");

  const admission = await one<{ id: number; doctor_id: number }>(
    "SELECT id,doctor_id FROM admissions WHERE id=$1", [id]);
  if (!admission) throw new ApiError(404, "Admission not found");
  if (user.role === "DOCTOR" && admission.doctor_id !== user.doctorId)
    throw new ApiError(403, "This patient is under another doctor");

  const draft = await one<any>(
    `SELECT dd.diagnosis,dd.summary,dd.advice,dd.follow_up_date,dd.follow_up_notes,dd.final_status,dd.written_by,dd.updated_at,
            u.name AS written_by_name,TRUE AS "exists"
       FROM discharge_drafts dd LEFT JOIN users u ON u.id=dd.written_by
      WHERE dd.admission_id=$1`, [id]);
  if (user.role === "RECEPTION") {
    return ok({ draft: draftForRole(user.role, draft) || { exists: false } });
  }
  return ok({ draft: draftForRole(user.role, draft) || { exists: false } });
});

export const PUT = route<{ id: string }>("discharge.clinical", async (req, { params, user }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, "Invalid id");
  const d = await body(req, draftSchema);
  const draft = await tx(async (c) => {
    const admission = (await c.query("SELECT id,doctor_id,status FROM admissions WHERE id=$1 FOR UPDATE", [id])).rows[0];
    if (!admission) throw new ApiError(404, "Admission not found");
    if (user.role === "DOCTOR" && admission.doctor_id !== user.doctorId)
      throw new ApiError(403, "This patient is under another doctor");
    if (admission.status !== "Admitted") throw new ApiError(409, "Patient has already been discharged");

    const row = (await c.query(
      `INSERT INTO discharge_drafts (admission_id,diagnosis,summary,advice,follow_up_date,follow_up_notes,final_status,written_by,updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())
       ON CONFLICT (admission_id) DO UPDATE SET diagnosis=$2,summary=$3,advice=$4,follow_up_date=$5,
         follow_up_notes=$6,final_status=$7,written_by=$8,updated_at=now()
       RETURNING admission_id,diagnosis,summary,advice,follow_up_date,follow_up_notes,final_status,written_by,updated_at`,
      [id,d.diagnosis,d.summary,d.advice ?? null,d.follow_up_date,d.follow_up_notes ?? null,d.final_status,user.id]
    )).rows[0];
    await audit(c,user.id,"DISCHARGE_DRAFT","admission",id,{finalStatus:d.final_status});
    return row;
  });
  return ok({ draft });
});
