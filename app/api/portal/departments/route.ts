import { patientRoute } from "@/lib/patient-api";
import { query } from "@/lib/db";
import { ok } from "@/lib/api";

export const GET=patientRoute(async()=>{ const departments=await query("SELECT id,name FROM departments ORDER BY name"); return ok(departments); });
