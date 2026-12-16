import "./env";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { pool, tx } from "../lib/db";
import { recalcBill } from "../lib/billing";

/**
 * Seeds DEMO data only (fictional names/phones). WARNING: wipes existing data.
 * Usage: npm run db:seed
 */
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || "Demo@1234";

function today(offset = 0) {
  const d = new Date(Date.now() + offset * 86400000);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const schema = fs.readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8");
  await pool().query(schema);

  await tx(async (c) => {
    await c.query(`TRUNCATE patient_accounts, audit_logs, payments, bill_items, bills, discharge_drafts, discharges, admissions, prescription_items,
      consultations, appointments, beds, wards, doctors, departments, patients, users, charge_rates, settings
      RESTART IDENTITY CASCADE`);
    await c.query("ALTER SEQUENCE uhid_seq RESTART 1001; ALTER SEQUENCE admission_seq RESTART 1; ALTER SEQUENCE bill_seq RESTART 1;");

    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const users = [
      ["Asha Admin", "admin@hims.demo", "ADMIN"],
      ["Rita Reception", "reception@hims.demo", "RECEPTION"],
      ["Dr. Arjun Mehta", "doctor@hims.demo", "DOCTOR"],
      ["Neha Nurse", "nurse@hims.demo", "NURSE"],
      ["Bimal Billing", "billing@hims.demo", "BILLING"],
      ["Lalit Lab", "lab@hims.demo", "LAB"],
      ["Dr. Kavya Rao", "kavya@hims.demo", "DOCTOR"],
    ];
    const uid: Record<string, number> = {};
    for (const [name, email, role] of users) {
      const { rows } = await c.query("INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id", [name, email, hash, role]);
      uid[email] = rows[0].id;
    }

    const depts = ["General Medicine", "Cardiology", "Orthopaedics", "Paediatrics", "Gynaecology", "ENT"];
    const dep: Record<string, number> = {};
    for (const d of depts) dep[d] = (await c.query("INSERT INTO departments (name) VALUES ($1) RETURNING id", [d])).rows[0].id;

    const doctors: [string, string, string, number, number | null][] = [
      ["Dr. Arjun Mehta", "General Medicine", "Internal Medicine", 500, uid["doctor@hims.demo"]],
      ["Dr. Kavya Rao", "Cardiology", "Interventional Cardiology", 900, uid["kavya@hims.demo"]],
      ["Dr. Sameer Khan", "Orthopaedics", "Joint Replacement", 800, null],
      ["Dr. Priya Nair", "Paediatrics", "Neonatology", 600, null],
      ["Dr. Meera Iyer", "Gynaecology", "Obstetrics", 700, null],
    ];
    const doc: number[] = [];
    for (const [name, d, spec, fee, user] of doctors) {
      const { rows } = await c.query(
        `INSERT INTO doctors (name, department_id, speciality, consultation_fee, user_id, phone, slot_start, slot_end)
         VALUES ($1,$2,$3,$4,$5,$6,'09:00','17:00') RETURNING id`,
        [name, dep[d], spec, fee, user, "90000" + String(10000 + doc.length).slice(-5)]
      );
      doc.push(rows[0].id);
    }

    const wards: [string, string, string, number, number][] = [
      ["General Ward A", "General", "1st Floor", 1500, 8],
      ["Semi-Private B", "Semi-Private", "2nd Floor", 3000, 4],
      ["Private Wing", "Private", "3rd Floor", 5500, 4],
      ["ICU", "ICU", "Ground Floor", 12000, 4],
    ];
    const bedIds: number[] = [];
    for (const [name, type, floor, rate, count] of wards) {
      const w = (await c.query("INSERT INTO wards (name,type,floor,daily_rate) VALUES ($1,$2,$3,$4) RETURNING id", [name, type, floor, rate])).rows[0].id;
      const prefix = name.split(" ").map((s) => s[0]).join("").toUpperCase();
      for (let i = 1; i <= count; i++) {
        const { rows } = await c.query("INSERT INTO beds (ward_id, bed_number) VALUES ($1,$2) RETURNING id", [w, `${prefix}-${String(i).padStart(2, "0")}`]);
        bedIds.push(rows[0].id);
      }
    }
    await c.query("UPDATE beds SET status='Cleaning' WHERE id=$1", [bedIds[7]]);
    await c.query("UPDATE beds SET status='Maintenance' WHERE id=$1", [bedIds[15]]);

    const rates: [string, string, string, number][] = [
      ["CONS-GEN", "OPD Consultation", "Consultation", 500],
      ["CONS-SPL", "Specialist Consultation", "Consultation", 900],
      ["PROC-DRESS", "Wound Dressing", "Procedure", 350],
      ["PROC-ECG", "ECG", "Procedure", 300],
      ["PROC-NEB", "Nebulisation", "Procedure", 200],
      ["LAB-CBC", "Complete Blood Count", "Lab", 400],
      ["LAB-LFT", "Liver Function Test", "Lab", 750],
      ["LAB-XRAY", "X-Ray Chest", "Lab", 600],
      ["PHAR-IV", "IV Fluids (per bottle)", "Pharmacy", 120],
      ["PHAR-KIT", "Admission Kit", "Pharmacy", 450],
      ["OTH-NURS", "Nursing Charges (per day)", "Other", 400],
    ];
    for (const r of rates) await c.query("INSERT INTO charge_rates (code,name,category,rate) VALUES ($1,$2,$3,$4)", r);
    await c.query("INSERT INTO settings (key,value) VALUES ('tax_percent','5'), ('hospital_name','Mercy Care Hospital (Demo)')");

    // Fictional demo patients
    const patients: [string, number, string, string, string][] = [
      ["Rahul Verma", 42, "Male", "9810000001", "12 MG Road, Bengaluru"],
      ["Sneha Kapoor", 29, "Female", "9810000002", "45 Park Street, Kolkata"],
      ["Mohan Das", 67, "Male", "9810000003", "7 Lake View, Pune"],
      ["Anita Sharma", 35, "Female", "9810000004", "22 Civil Lines, Jaipur"],
      ["Vikram Singh", 51, "Male", "9810000005", "3 Sector 15, Noida"],
      ["Fatima Sheikh", 8, "Female", "9810000006", "18 Bandra West, Mumbai"],
    ];
    const pid: number[] = [];
    for (const [n, age, g, ph, addr] of patients) {
      const { rows } = await c.query(
        `INSERT INTO patients (full_name, age, gender, phone, address, emergency_contact_name, emergency_contact_phone, blood_group)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [n, age, g, ph, addr, "Family Member", "98200000" + String(pid.length + 10), ["A+", "B+", "O+", "AB+", "O-", "B-"][pid.length]]
      );
      pid.push(rows[0].id);
    }

    const patientHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    await c.query(
      `INSERT INTO patient_accounts (patient_id,email,password_hash) VALUES
       ($1,'rahul.verma@patient.demo',$3),
       ($2,'vikram.singh@patient.demo',$3)`,
      [pid[0], pid[4], patientHash]
    );

    const depOf = async (d: number) => (await c.query("SELECT department_id FROM doctors WHERE id=$1", [d])).rows[0].department_id;
    const appts: [number, number, string, string, string, string][] = [
      [pid[0], doc[0], today(), "09:30", "Confirmed", "Fever and body ache"],
      [pid[1], doc[0], today(), "10:00", "Booked", "Routine check-up"],
      [pid[2], doc[1], today(), "11:00", "Checked-in", "Chest discomfort"],
      [pid[3], doc[4], today(1), "09:15", "Booked", "Follow-up"],
      [pid[5], doc[3], today(), "12:00", "Booked", "Cough and cold"],
    ];
    for (const [p, d, date, slot, status, reason] of appts) {
      await c.query(
        `INSERT INTO appointments (patient_id, doctor_id, department_id, appointment_date, slot_time, status, reason, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [p, d, await depOf(d), date, slot, status, reason, uid["reception@hims.demo"]]
      );
    }

    // Completed demo visit for Rahul Verma (prescription portal).
    const rahulPast = (await c.query(
      `INSERT INTO appointments (patient_id,doctor_id,department_id,appointment_date,slot_time,status,reason,created_by)
       VALUES ($1,$2,$3,$4,'10:15','Completed','Follow-up for fever',$5) RETURNING id`,
      [pid[0], doc[0], await depOf(doc[0]), today(-7), uid["reception@hims.demo"]]
    )).rows[0].id;
    const rahulCons = (await c.query(
      `INSERT INTO consultations (appointment_id,patient_id,doctor_id,symptoms,diagnosis,notes,advice)
       VALUES ($1,$2,$3,'Fever and body ache','Viral fever','Symptoms improving','Rest and hydration') RETURNING id`,
      [rahulPast,pid[0],doc[0]]
    )).rows[0].id;
    await c.query(
      `INSERT INTO prescription_items (consultation_id,medicine,dosage,frequency,duration,instructions)
       VALUES ($1,'Tab. Paracetamol','500 mg','Every 6 hours','3 days','Take after food'),
              ($1,'ORS solution','200 ml','As needed','2 days','Stay hydrated')`,
      [rahulCons]
    );

    // A completed past visit + an active admission with a partially paid bill (Mohan Das)
    const past = (await c.query(
      `INSERT INTO appointments (patient_id, doctor_id, department_id, appointment_date, slot_time, status, reason, created_by)
       VALUES ($1,$2,$3,$4,'10:30','Completed','Breathlessness',$5) RETURNING id`,
      [pid[4], doc[1], await depOf(doc[1]), today(-2), uid["reception@hims.demo"]]
    )).rows[0].id;
    const cons = (await c.query(
      `INSERT INTO consultations (appointment_id, patient_id, doctor_id, symptoms, diagnosis, notes, advice)
       VALUES ($1,$2,$3,'Breathlessness on exertion','Suspected unstable angina','ECG changes noted','Admit for observation') RETURNING id`,
      [past, pid[4], doc[1]]
    )).rows[0].id;
    await c.query(`INSERT INTO prescription_items (consultation_id, medicine, dosage, frequency, duration) VALUES ($1,'Tab. Aspirin','75 mg','Once daily','30 days')`, [cons]);

    const adm = (await c.query(
      `INSERT INTO admissions (patient_id, doctor_id, department_id, bed_id, reason, admitted_at, created_by)
       VALUES ($1,$2,$3,$4,'Observation for unstable angina', now() - interval '2 days', $5) RETURNING id`,
      [pid[4], doc[1], await depOf(doc[1]), bedIds[16], uid["reception@hims.demo"]]
    )).rows[0].id;
    await c.query("UPDATE beds SET status='Occupied' WHERE id=$1", [bedIds[16]]);
    const bill = (await c.query("INSERT INTO bills (patient_id, admission_id, tax_percent, created_by) VALUES ($1,$2,5,$3) RETURNING id", [pid[4], adm, uid["billing@hims.demo"]])).rows[0].id;
    await c.query(
      `INSERT INTO bill_items (bill_id, category, description, quantity, unit_price, amount) VALUES
       ($1,'Consultation','Specialist Consultation',1,900,900),
       ($1,'Room/Bed','Bed charges: ICU / I-01 (2 days)',2,12000,24000),
       ($1,'Procedure','ECG',1,300,300)`,
      [bill]
    );
    await c.query("INSERT INTO payments (bill_id, amount, mode, reference, received_by) VALUES ($1,10000,'UPI','UPI-DEMO-001',$2)", [bill, uid["billing@hims.demo"]]);
    await recalcBill(c, bill);
  });

  console.log("✔ Demo data seeded. Password for all demo users:", DEMO_PASSWORD);
  await pool().end();
}
main().catch((e) => { console.error(e); process.exit(1); });
