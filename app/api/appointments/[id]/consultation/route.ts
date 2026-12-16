import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { one, query, tx } from "@/lib/db";
import { consultationSchema } from "@/lib/validators";
import { recalcBill, defaultTaxPercent } from "@/lib/billing";
import { can, canSeeDiagnosis } from "@/lib/permissions";

export const GET = route<{ id: string }>("appointments.view", async (_req, { params, user }) => {
  const id = idParam(params.id);
  const a = await one<any>("SELECT doctor_id FROM appointments WHERE id=$1", [id]);
  if (!a) throw new ApiError(404, "Appointment not found");
  if (user.role === "DOCTOR" && a.doctor_id !== user.doctorId) throw new ApiError(403, "This appointment is assigned to another doctor");
  const consultation = await one<any>(
    `SELECT id,appointment_id,patient_id,doctor_id,symptoms,${canSeeDiagnosis(user.role) ? "diagnosis," : ""}${can(user.role, "clinical.notes") ? "notes," : ""}advice,created_at,updated_at
       FROM consultations WHERE appointment_id=$1`, [id]);
  const prescription = consultation
    ? await query("SELECT id,consultation_id,medicine,dosage,frequency,duration,instructions FROM prescription_items WHERE consultation_id=$1 ORDER BY id", [consultation.id])
    : [];
  return ok({ consultation, prescription });
});

export const PUT = route<{ id: string }>("consultation.write", async (req, { params, user }) => {
  const id = idParam(params.id);
  const d = await body(req, consultationSchema);
  const out = await tx(async (c) => {
    const a = (await c.query(
      `SELECT a.*, d.consultation_fee, d.name AS doctor_name FROM appointments a JOIN doctors d ON d.id=a.doctor_id WHERE a.id=$1 FOR UPDATE OF a`, [id])).rows[0];
    if (!a) throw new ApiError(404, "Appointment not found");
    if (user.role === "DOCTOR" && a.doctor_id !== user.doctorId) throw new ApiError(403, "This appointment is assigned to another doctor");
    if (a.status === "Cancelled") throw new ApiError(422, "Cannot record a consultation for a cancelled appointment");
    if (d.complete && !d.diagnosis) throw new ApiError(422, "diagnosis: Diagnosis is required to complete the visit");

    const { rows } = await c.query(
      `INSERT INTO consultations (appointment_id, patient_id, doctor_id, symptoms, diagnosis, notes, advice)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (appointment_id) DO UPDATE SET symptoms=$4, diagnosis=$5, notes=$6, advice=$7, updated_at=now()
       RETURNING *`,
      [id, a.patient_id, a.doctor_id, d.symptoms, d.diagnosis, d.notes, d.advice]
    );
    const cons = rows[0];
    await c.query("DELETE FROM prescription_items WHERE consultation_id=$1", [cons.id]);
    for (const p of d.prescription)
      await c.query(
        "INSERT INTO prescription_items (consultation_id, medicine, dosage, frequency, duration, instructions) VALUES ($1,$2,$3,$4,$5,$6)",
        [cons.id, p.medicine, p.dosage, p.frequency, p.duration, p.instructions]
      );

    let billId: number | null = null;
    if (d.complete && a.status !== "Completed") {
      await c.query("UPDATE appointments SET status='Completed', updated_at=now() WHERE id=$1", [id]);
      // Auto-generate OPD bill with consultation fee (configurable per doctor)
      const tax = await defaultTaxPercent(c);
      billId = (await c.query("INSERT INTO bills (patient_id, tax_percent, created_by) VALUES ($1,$2,$3) RETURNING id", [a.patient_id, tax, user.id])).rows[0].id;
      await c.query(
        "INSERT INTO bill_items (bill_id, category, description, quantity, unit_price, amount, created_by) VALUES ($1,'Consultation',$2,1,$3,$3,$4)",
        [billId, `OPD Consultation - ${a.doctor_name}`, a.consultation_fee, user.id]
      );
      await recalcBill(c, billId!);
      await audit(c, user.id, "COMPLETE", "appointment", id, { billId });
    } else {
      await audit(c, user.id, "SAVE", "consultation", cons.id);
    }
    return { consultation: cons, billId };
  });
  return ok(out);
});
