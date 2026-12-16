import type { Role } from "./permissions";

type Row = Record<string, any>;

function pick(row: Row | null | undefined, keys: readonly string[]): Row | null {
  if (!row) return null;
  const out: Row = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(row, key)) out[key] = row[key];
  }
  return out;
}

function list(rows: Row[] | undefined, keys: readonly string[]): Row[] {
  return (rows || []).map((row) => pick(row, keys) || {});
}

const PATIENT_IDENTITY = ["id", "uhid", "full_name", "age", "dob", "gender", "blood_group"] as const;
const PATIENT_CONTACT = ["phone", "email", "address", "emergency_contact_name", "emergency_contact_phone", "created_at", "updated_at"] as const;

export function patientForRole(role: Role, patient: Row): Row {
  return pick(patient, [...PATIENT_IDENTITY, ...(role === "LAB" ? ["phone"] : PATIENT_CONTACT)]) || {};
}

export function consultationListForRole(role: Role, rows: Row[]): Row[] {
  const keys = role === "RECEPTION"
    ? ["id", "appointment_id", "created_at", "doctor_name"]
    : ["id", "appointment_id", "diagnosis", "created_at", "doctor_name"];
  return list(rows, keys);
}

export function dischargeForRole(role: Role, discharge: Row | null | undefined): Row | null {
  const fields: Record<Role, readonly string[]> = {
    ADMIN: ["id", "admission_no", "discharged_at", "diagnosis", "summary", "advice", "follow_up_date", "follow_up_notes", "final_status", "balance_at_discharge", "override_used", "override_reason", "discharged_by", "discharged_by_name"],
    RECEPTION: ["id", "admission_no", "discharged_at", "final_status", "follow_up_date", "follow_up_notes"],
    DOCTOR: ["id", "admission_no", "discharged_at", "diagnosis", "summary", "advice", "follow_up_date", "follow_up_notes", "final_status"],
    NURSE: ["id", "admission_no", "discharged_at", "diagnosis", "summary", "advice", "follow_up_date", "follow_up_notes", "final_status"],
    BILLING: ["id", "admission_no", "discharged_at", "balance_at_discharge", "override_used"],
    LAB: [],
  };
  return pick(discharge, fields[role]);
}

const BILL_LIST_FULL = ["id", "bill_no", "total", "paid", "balance", "payment_status", "created_at", "patient_id", "patient_name", "uhid", "admission_no", "admission_status", "item_count"] as const;
const BILL_LAB = ["id", "bill_no", "created_at", "patient_id", "patient_name", "uhid", "admission_no", "admission_status"] as const;
const BILL_DETAIL_FULL = ["id", "bill_no", "patient_id", "patient_name", "uhid", "phone", "address", "admission_id", "admission_no", "admission_status", "admitted_at", "discharged_at", "ward_name", "daily_rate", "bed_number", "stay_days", "discount_percent", "tax_percent", "subtotal", "discount_amount", "tax_amount", "total", "paid", "balance", "payment_status", "created_at", "updated_at", "created_by"] as const;
const BILL_DETAIL_LAB = ["id", "bill_no", "patient_id", "patient_name", "uhid", "admission_no", "admission_status", "created_at"] as const;
const ITEM_FIELDS = ["id", "bill_id", "category", "description", "quantity", "unit_price", "amount", "created_by", "created_at", "added_by"] as const;
const PAYMENT_FIELDS = ["id", "bill_id", "amount", "mode", "reference", "paid_at", "received_by", "received_by_name"] as const;

export function billListForRole(role: Role, rows: Row[]): Row[] {
  return list(rows, role === "LAB" ? BILL_LAB : BILL_LIST_FULL);
}

export function billDetailForRole(role: Role, data: { bill: Row; items: Row[]; payments?: Row[] }): Row {
  const isLab = role === "LAB";
  return {
    bill: pick(data.bill, isLab ? BILL_DETAIL_LAB : BILL_DETAIL_FULL),
    items: list(data.items, isLab ? ["id", "category", "description", "quantity", "created_at"] : ITEM_FIELDS),
    ...(!isLab ? { payments: list(data.payments, PAYMENT_FIELDS) } : {}),
  };
}

const ADMISSION_BASE = ["id", "admission_no", "patient_id", "patient_name", "uhid", "age", "gender", "doctor_id", "doctor_name", "department", "bed_id", "ward_name", "bed_number", "bed_status", "admitted_at", "discharged_at", "status", "days"] as const;

export function admissionForRole(role: Role, admission: Row): Row {
  return pick(admission, [
    ...ADMISSION_BASE,
    ...(role === "ADMIN" || role === "RECEPTION" || role === "DOCTOR" || role === "NURSE" ? ["reason"] : []),
    ...(role === "ADMIN" || role === "RECEPTION" || role === "BILLING" ? ["daily_rate", "bill_id", "balance", "payment_status"] : []),
  ]) || {};
}

export function draftForRole(role: Role, draft: Row | null | undefined): Row | null {
  const fields = role === "RECEPTION"
    ? ["exists", "final_status", "follow_up_date", "follow_up_notes", "updated_at", "written_by_name"]
    : ["exists", "diagnosis", "summary", "advice", "follow_up_date", "follow_up_notes", "final_status", "updated_at", "written_by_name", "written_by"];
  return pick(draft, fields);
}

export function doctorForRole(role: Role, doctor: Row): Row {
  return pick(doctor, [
    "id", "name", "department_id", "department", "speciality", "consultation_fee", "available_days",
    "slot_start", "slot_end", "slot_minutes", "active",
    ...(role === "ADMIN" || role === "RECEPTION" ? ["phone"] : []),
    ...(role === "ADMIN" ? ["user_id", "user_email"] : []),
  ]) || {};
}
