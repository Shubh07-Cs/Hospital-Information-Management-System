import { z } from "zod";
import bcrypt from "bcryptjs";
import { route, ok, body, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";
import { ROLES } from "@/lib/permissions";
import { passwordRule } from "@/lib/validators";

export const GET = route("users.manage", async () => {
  const users = await query(
    `SELECT u.id, u.name, u.email, u.role, u.active, u.created_at, d.id AS doctor_id, d.name AS doctor_profile
       FROM users u LEFT JOIN doctors d ON d.user_id=u.id ORDER BY u.role, u.name`);
  return ok({ users });
});


const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().transform((v) => v.toLowerCase()),
  role: z.enum(ROLES),
  password: passwordRule,
});

export const POST = route("users.manage", async (req, { user }) => {
  const d = await body(req, schema);
  const created = await tx(async (c) => {
    const { rows } = await c.query(
      "INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id, name, email, role, active",
      [d.name, d.email, await bcrypt.hash(d.password, 10), d.role]
    );
    await audit(c, user.id, "CREATE", "user", rows[0].id, { email: d.email, role: d.role });
    return rows[0];
  });
  return ok({ user: created }, 201);
});
