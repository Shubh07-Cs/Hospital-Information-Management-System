export const ROLES = ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING", "LAB"] as const;
export type Role = (typeof ROLES)[number];

/** Single source of truth for what each role can do. Used by API guards AND navigation. */
export const PERMISSIONS = {
  "dashboard.view":     ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING", "LAB"],
  "patients.view":      ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING", "LAB"],
  "patients.write":     ["ADMIN", "RECEPTION"],
  "doctors.view":       ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING", "LAB"],
  "doctors.write":      ["ADMIN"],
  "appointments.view":  ["ADMIN", "RECEPTION", "DOCTOR", "NURSE"],
  "appointments.write": ["ADMIN", "RECEPTION"],
  "consultation.write": ["ADMIN", "DOCTOR"],
  "beds.view":          ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING"],
  "beds.write":         ["ADMIN", "NURSE"],
  "wards.write":        ["ADMIN"],
  "admissions.view":    ["ADMIN", "RECEPTION", "DOCTOR", "NURSE", "BILLING"],
  "admissions.write":   ["ADMIN", "RECEPTION"],
  "billing.view":       ["ADMIN", "RECEPTION", "BILLING", "LAB"],
  "billing.write":      ["ADMIN", "BILLING"],
  "billing.lab":        ["ADMIN", "BILLING", "LAB"],
  "payments.write":     ["ADMIN", "BILLING"],
  "discharge.write":    ["ADMIN", "DOCTOR", "RECEPTION"],
  "discharge.override": ["ADMIN"],
  "users.manage":       ["ADMIN"],
  "settings.manage":    ["ADMIN"],
  "audit.view":         ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined | null, perm: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[perm] as readonly Role[]).includes(role);
}
