import { z } from "zod";

const phone = z.string().trim().regex(/^[+0-9][0-9 -]{6,14}$/, "Enter a valid phone number");
const optText = z.string().trim().max(2000).optional().nullable().transform((v) => (v ? v : null));
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
export const timeStr = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM");

export const patientSchema = z
  .object({
    full_name: z.string().trim().min(2, "Name is required").max(120),
    dob: dateStr.optional().nullable().or(z.literal("")).transform((v) => (v ? v : null)),
    age: z.coerce.number().int().min(0).max(130).optional().nullable(),
    gender: z.enum(["Male", "Female", "Other"]),
    phone,
    email: z.email("Invalid email").optional().nullable().or(z.literal("")).transform((v) => (v ? v : null)),
    address: z.string().trim().min(3, "Address is required").max(300),
    blood_group: optText,
    emergency_contact_name: z.string().trim().min(2, "Emergency contact name is required").max(120),
    emergency_contact_phone: phone,
  })
  .refine((v) => v.dob || (v.age !== null && v.age !== undefined), { message: "Provide age or date of birth", path: ["age"] })
  .refine((v) => !v.dob || new Date(v.dob) <= new Date(), { message: "Date of birth cannot be in the future", path: ["dob"] });

export const doctorSchema = z.object({
  name: z.string().trim().min(2).max(120),
  department_id: z.coerce.number().int().positive(),
  speciality: z.string().trim().min(2).max(120),
  phone: optText,
  consultation_fee: z.coerce.number().min(0).max(100000),
  available_days: z.array(z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])).min(1, "Select at least one day"),
  slot_start: timeStr,
  slot_end: timeStr,
  slot_minutes: z.coerce.number().int().min(5).max(120),
  user_id: z.coerce.number().int().positive().optional().nullable(),
  active: z.boolean().optional(),
}).refine((v) => v.slot_end > v.slot_start, { message: "End time must be after start time", path: ["slot_end"] });

export const appointmentSchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  doctor_id: z.coerce.number().int().positive(),
  appointment_date: dateStr,
  slot_time: timeStr,
  reason: optText,
});

export const APPT_STATUSES = ["Booked", "Confirmed", "Checked-in", "Completed", "Cancelled"] as const;

export const consultationSchema = z.object({
  symptoms: optText,
  diagnosis: optText,
  notes: optText,
  advice: optText,
  prescription: z.array(z.object({
    medicine: z.string().trim().min(1, "Medicine name required").max(200),
    dosage: optText, frequency: optText, duration: optText, instructions: optText,
  })).max(30).default([]),
  complete: z.boolean().default(false),
});

export const admissionSchema = z.object({
  patient_id: z.coerce.number().int().positive(),
  doctor_id: z.coerce.number().int().positive(),
  bed_id: z.coerce.number().int().positive(),
  reason: z.string().trim().min(3, "Reason for admission is required").max(1000),
  admitted_at: z.string().optional().nullable(),
});

export const BILL_CATEGORIES = ["Consultation", "Room/Bed", "Procedure", "Lab", "Pharmacy", "Other"] as const;
export const billItemSchema = z.object({
  category: z.enum(BILL_CATEGORIES),
  description: z.string().trim().min(2).max(200),
  quantity: z.coerce.number().positive().max(1000),
  unit_price: z.coerce.number().min(0).max(10000000),
});

export const PAYMENT_MODES = ["Cash", "Card", "UPI", "Insurance", "Bank Transfer"] as const;
export const paymentSchema = z.object({
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  mode: z.enum(PAYMENT_MODES),
  reference: optText,
});

export const dischargeSchema = z.object({
  diagnosis: z.string().trim().min(2, "Final diagnosis is required").max(2000),
  summary: z.string().trim().min(5, "Discharge summary is required").max(5000),
  advice: optText,
  follow_up_date: dateStr.optional().nullable().or(z.literal("")).transform((v) => (v ? v : null)),
  follow_up_notes: optText,
  final_status: z.enum(["Recovered", "Improved", "Referred", "LAMA", "Deceased"]).default("Recovered"),
  override: z.boolean().default(false),
  override_reason: optText,
  bed_after: z.enum(["Available", "Cleaning"]).default("Available"),
});

export const passwordRule = z.string().min(8, "Password must be at least 8 characters")
  .regex(/[A-Za-z]/, "Password must contain a letter").regex(/[0-9]/, "Password must contain a number");
