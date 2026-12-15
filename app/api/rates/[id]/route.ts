import { route, ok, idParam, ApiError, audit } from "@/lib/api";
import { tx } from "@/lib/db";

export const DELETE = route<{ id: string }>("settings.manage", async (_req, { params, user }) => {
  const id = idParam(params.id);
  await tx(async (c) => {
    const r = await c.query("DELETE FROM charge_rates WHERE id=$1 RETURNING code", [id]);
    if (!r.rows[0]) throw new ApiError(404, "Rate not found");
    await audit(c, user.id, "DELETE", "charge_rate", id, r.rows[0]);
  });
  return ok({ ok: true });
});
