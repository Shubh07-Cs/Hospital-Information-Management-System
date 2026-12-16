import { route, ok, body, ApiError, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { admissionSchema } from "@/lib/validators";
import { defaultTaxPercent } from "@/lib/billing";
import { can } from "@/lib/permissions";
import { admissionForRole } from "@/lib/redact";

export const GET = route("admissions.view", async (req, { user }) => {
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const params: unknown[] = [status === "Admitted" || status === "Discharged" ? status : null];
  let extra = "";
  if (q) { params.push(`%${q}%`); extra += ` AND (lower(p.full_name) LIKE $2 OR lower(p.uhid) LIKE $2 OR lower(ad.admission_no) LIKE $2)`; }
  if (user.role === "DOCTOR") { params.push(user.doctorId ?? -1); extra += ` AND ad.doctor_id=$${params.length}`; }
  const rows = await query<any>(
    `SELECT ad.id,ad.admission_no,ad.admitted_at,ad.discharged_at,ad.status,
            ${can(user.role, "clinical.view") ? "ad.reason," : ""}
            p.id AS patient_id, p.full_name AS patient_name, p.uhid, d.name AS doctor_name, dp.name AS department,
            w.name AS ward_name,b.bed_number
            ${can(user.role, "billing.amounts") ? ",bl.id AS bill_id,bl.balance,bl.payment_status" : ""}
       FROM admissions ad JOIN patients p ON p.id=ad.patient_id JOIN doctors d ON d.id=ad.doctor_id
       JOIN departments dp ON dp.id=ad.department_id JOIN beds b ON b.id=ad.bed_id JOIN wards w ON w.id=b.ward_id
       ${can(user.role, "billing.amounts") ? "LEFT JOIN bills bl ON bl.admission_id=ad.id" : ""}
      WHERE ($1::text IS NULL OR ad.status=$1) ${extra}
      ORDER BY ad.status='Admitted' DESC, ad.admitted_at DESC LIMIT 300`,
    params
  );
  return ok({ admissions: rows.map((row) => admissionForRole(user.role, row)) });
});

export const POST = route("admissions.write", async (req, { user }) => {
  const d = await body(req, admissionSchema);
  const admittedAt = d.admitted_at ? new Date(d.admitted_at) : new Date();
  if (isNaN(admittedAt.getTime())) throw new ApiError(422, "admitted_at: Invalid date/time");
  if (admittedAt.getTime() > Date.now() + 5 * 60000) throw new ApiError(422, "admitted_at: Admission time cannot be in the future");

  const out = await tx(async (c) => {
    // Lock the bed row so two receptionists can't grab the same bed concurrently
    const bed = (await c.query("SELECT * FROM beds WHERE id=$1 FOR UPDATE", [d.bed_id])).rows[0];
    if (!bed) throw new ApiError(400, "Bed not found");
    if (bed.status !== "Available") throw new ApiError(409, `Bed ${bed.bed_number} is ${bed.status} and cannot be allocated`);
    const pat = (await c.query("SELECT id FROM patients WHERE id=$1", [d.patient_id])).rows[0];
    if (!pat) throw new ApiError(400, "Patient not found");
    const active = (await c.query("SELECT admission_no FROM admissions WHERE patient_id=$1 AND status='Admitted'", [d.patient_id])).rows[0];
    if (active) throw new ApiError(409, `Patient is already admitted (${active.admission_no})`);
    const doc = (await c.query("SELECT id, department_id, active FROM doctors WHERE id=$1", [d.doctor_id])).rows[0];
    if (!doc || !doc.active) throw new ApiError(400, "Attending doctor not found or inactive");

    const adm = (await c.query(
      `INSERT INTO admissions (patient_id, doctor_id, department_id, bed_id, reason, admitted_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [d.patient_id, d.doctor_id, doc.department_id, d.bed_id, d.reason, admittedAt, user.id]
    )).rows[0];
    await c.query("UPDATE beds SET status='Occupied' WHERE id=$1", [d.bed_id]);
    const tax = await defaultTaxPercent(c);
    const bill = (await c.query("INSERT INTO bills (patient_id, admission_id, tax_percent, created_by) VALUES ($1,$2,$3,$4) RETURNING id", [d.patient_id, adm.id, tax, user.id])).rows[0];
    await audit(c, user.id, "ADMIT", "admission", adm.id, { bed: bed.bed_number, billId: bill.id });
    return { admission: adm, billId: bill.id };
  });
  return ok(out, 201);
});
