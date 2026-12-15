import { z } from "zod";
import bcrypt from "bcryptjs";
import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";
import { ROLES } from "@/lib/permissions";
import { passwordRule } from "@/lib/validators";

const schema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(ROLES).optional(),
  active: z.boolean().optional(),
  password: passwordRule.optional(),
});

export const PATCH = route<{ id: string }>("users.manage", async (req, { params, user }) => {
  const id = idParam(params.id);
  const d = await body(req, schema);
  if (id === user.id && (d.active === false || (d.role && d.role !== "ADMIN")))
    throw new ApiError(422, "You cannot deactivate or demote your own account");
  const updated = await tx(async (c) => {
    const hash = d.password ? await bcrypt.hash(d.password, 10) : null;
    const { rows } = await c.query(
      `UPDATE users SET name=COALESCE($2,name), role=COALESCE($3,role), active=COALESCE($4,active),
              password_hash=COALESCE($5,password_hash) WHERE id=$1 RETURNING id, name, email, role, active`,
      [id, d.name ?? null, d.role ?? null, d.active ?? null, hash]
    );
    if (!rows[0]) throw new ApiError(404, "User not found");
    await audit(c, user.id, "UPDATE", "user", id, { ...d, password: d.password ? "(changed)" : undefined });
    return rows[0];
  });
  return ok({ user: updated });
});
