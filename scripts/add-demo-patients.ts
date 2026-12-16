import "./env";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { pool, tx } from "../lib/db";
import { recalcBill } from "../lib/billing";

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || "Demo@1234";

function today(offset = 0) {
  const d = new Date(Date.now() + offset * 86400000);
  return d.toISOString().slice(0, 10);
}

async function ensurePatient(
  c: import("pg").PoolClient,
  values: { fullName: string; age: number; gender: "Male" | "Female"; phone: string; address: string; bloodGroup: string }
) {
  const existing = (await c.query(
    "SELECT id, uhid, full_name FROM patients WHERE lower(full_name)=lower($1) AND phone=$2 LIMIT 1",
    [values.fullName, values.phone]
  )).rows[0];
  if (existing) return existing;

  const nameOnly = (await c.query(
    "SELECT id, uhid, full_name FROM patients WHERE lower(full_name)=lower($1) LIMIT 1",
    [values.fullName]
  )).rows[0];
  if (nameOnly) return nameOnly;

  return (await c.query(
    `INSERT INTO patients
      (full_name, age, gender, phone, address, blood_group, emergency_contact_name, emergency_contact_phone)
     VALUES ($1,$2,$3,$4,$5,$6,'Demo Family Member','9820000000')
     RETURNING id, uhid, full_name`,
    [values.fullName, values.age, values.gender, values.phone, values.address, values.bloodGroup]
  )).rows[0];
}

async function main() {
  const schema = fs.readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8");
  await pool().query(schema);

  await tx(async (c) => {
    const rahul = await ensurePatient(c, {
      fullName: "Rahul Verma",
      age: 42,
      gender: "Male",
      phone: "9810000001",
      address: "12 MG Road, Bengaluru",
      bloodGroup: "A+",
    });
    const vikram = await ensurePatient(c, {
      fullName: "Vikram Singh",
      age: 51,
      gender: "Male",
      phone: "9810000005",
      address: "3 Sector 15, Noida",
      bloodGroup: "O-",
    });

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    for (const account of [
      { patient: rahul, email: "rahul.verma@patient.demo" },
      { patient: vikram, email: "vikram.singh@patient.demo" },
    ]) {
      const emailOwner = (await c.query(
        "SELECT pa.id FROM patient_accounts pa WHERE lower(pa.email)=lower($1)",
        [account.email]
      )).rows[0];
      if (!emailOwner) {
        await c.query(
          `INSERT INTO patient_accounts (patient_id, email, password_hash)
           VALUES ($1, $2, $3)
           ON CONFLICT (patient_id) DO NOTHING`,
          [account.patient.id, account.email, passwordHash]
        );
      }
    }

    const doctor = (await c.query(
      "SELECT id, department_id FROM doctors WHERE active=true ORDER BY id LIMIT 1"
    )).rows[0];
    if (!doctor) throw new Error("No active doctor found. Add a doctor before demo patient setup.");

    const rahulAppointment = (await c.query(
      `SELECT id FROM appointments
       WHERE patient_id=$1 AND appointment_date=$2 AND reason='Demo portal confirmed appointment' LIMIT 1`,
      [rahul.id, today()]
    )).rows[0];
    if (!rahulAppointment) {
      const slot = (await c.query(
        `SELECT to_char(slot_start + (slot_minutes * interval '1 minute'),'HH24:MI') AS slot_time
         FROM doctors WHERE id=$1`,
        [doctor.id]
      )).rows[0];
      await c.query(
        `INSERT INTO appointments
          (patient_id, doctor_id, department_id, appointment_date, slot_time, status, reason, created_by, source)
         VALUES ($1,$2,$3,$4,$5,'Confirmed','Demo portal confirmed appointment',NULL,'STAFF')
         ON CONFLICT DO NOTHING`,
        [rahul.id, doctor.id, doctor.department_id, today(), slot?.slot_time || "09:15"]
      );
    }

    const rahulPastAppointment = (await c.query(
      `SELECT id FROM appointments
       WHERE patient_id=$1 AND reason='Demo portal prescription follow-up' LIMIT 1`,
      [rahul.id]
    )).rows[0];
    if (!rahulPastAppointment) {
      const appt = (await c.query(
        `INSERT INTO appointments
          (patient_id, doctor_id, department_id, appointment_date, slot_time, status, reason, created_by, source)
         VALUES ($1,$2,$3,$4,'10:15','Completed','Demo portal prescription follow-up',NULL,'STAFF')
         RETURNING id`,
        [rahul.id, doctor.id, doctor.department_id, today(-7)]
      )).rows[0];
      const consultation = (await c.query(
        `INSERT INTO consultations
          (appointment_id, patient_id, doctor_id, symptoms, diagnosis, notes, advice)
         VALUES ($1,$2,$3,'Fever and body ache','Viral fever','Demo symptoms are improving','Rest and hydration')
         RETURNING id`,
        [appt.id, rahul.id, doctor.id]
      )).rows[0];
      await c.query(
        `INSERT INTO prescription_items
          (consultation_id, medicine, dosage, frequency, duration, instructions)
         VALUES ($1,'Tab. Paracetamol','500 mg','Every 6 hours','3 days','Take after food'),
                ($1,'ORS solution','200 ml','As needed','2 days','Stay hydrated')`,
        [consultation.id]
      );
    }

    const activeAdmission = (await c.query(
      "SELECT id FROM admissions WHERE patient_id=$1 AND status='Admitted' LIMIT 1",
      [vikram.id]
    )).rows[0];
    if (!activeAdmission) {
      let bed = (await c.query(
        "SELECT id FROM beds WHERE status='Available' ORDER BY id LIMIT 1"
      )).rows[0];
      if (!bed) {
        let ward = (await c.query(
          "SELECT id FROM wards WHERE name='Demo General Ward' LIMIT 1"
        )).rows[0];
        if (!ward) {
          ward = (await c.query(
            "INSERT INTO wards (name,type,floor,daily_rate) VALUES ('Demo General Ward','General','Demo',1500) RETURNING id"
          )).rows[0];
        }
        bed = (await c.query(
          `INSERT INTO beds (ward_id, bed_number, status)
           VALUES ($1,'DEMO-01','Available')
           ON CONFLICT (ward_id, bed_number) DO UPDATE SET status=beds.status
           RETURNING id`,
          [ward.id]
        )).rows[0];
      }

      const admission = (await c.query(
        `INSERT INTO admissions
          (patient_id, doctor_id, department_id, bed_id, reason, admitted_at, status)
         VALUES ($1,$2,$3,$4,'Demo observation',now()-interval '2 days','Admitted')
         RETURNING id`,
        [vikram.id, doctor.id, doctor.department_id, bed.id]
      )).rows[0];
      await c.query("UPDATE beds SET status='Occupied' WHERE id=$1", [bed.id]);

      const bill = (await c.query(
        `INSERT INTO bills (patient_id, admission_id, tax_percent)
         VALUES ($1,$2,5) RETURNING id`,
        [vikram.id, admission.id]
      )).rows[0];
      await c.query(
        `INSERT INTO bill_items (bill_id, category, description, quantity, unit_price, amount)
         VALUES ($1,'Consultation','Demo specialist consultation',1,900,900),
                ($1,'Room/Bed','Demo bed charges',2,1500,3000),
                ($1,'Procedure','Demo ECG',1,300,300)`,
        [bill.id]
      );
      await c.query(
        `INSERT INTO payments (bill_id, amount, mode, reference)
         VALUES ($1,1000,'UPI','DEMO-UPI-001')`,
        [bill.id]
      );
      await recalcBill(c, bill.id);
    }
  });

  console.log("Demo portal patients and accounts added/verified without truncating existing data.");
  console.log(`Password: ${DEMO_PASSWORD}`);
  console.log("Accounts: rahul.verma@patient.demo, vikram.singh@patient.demo");
  await pool().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
