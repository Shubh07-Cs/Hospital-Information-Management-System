import { z } from "zod";
import { route, ok, body, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";

// Occupied is only set by admission and cleared by discharge — never manually.
const schema = z.object({ status: z.enum(["Available", "Cleaning", "Maintenance"]) });

export const PATCH = route<{ id: string }>("beds.write", async (req, { params, user }) => {
  const id = idParam(params.id);
  const { status } = await body(req, schema);
  const bed = await tx(async (c) => {
    const b = (await c.query("SELECT * FROM beds WHERE id=$1 FOR UPDATE", [id])).rows[0];
    if (!b) throw new ApiError(404, "Bed not found");
    if (b.status === "Occupied") throw new ApiError(409, "Bed is occupied. It is released automatically on discharge.");
    const { rows } = await c.query("UPDATE beds SET status=$2 WHERE id=$1 RETURNING *", [id, status]);
    await audit(c, user.id, "STATUS", "bed", id, { from: b.status, to: status });
    return rows[0];
  });
  return ok({ bed });
});
