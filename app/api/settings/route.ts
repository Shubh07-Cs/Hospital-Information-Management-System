import { z } from "zod";
import { route, ok, body, audit } from "@/lib/api";
import { query, tx } from "@/lib/db";

export const GET = route(null, async () => {
  const rows = await query<{ key: string; value: string }>("SELECT key, value FROM settings");
  return ok({ settings: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
});

const schema = z.object({ tax_percent: z.coerce.number().min(0).max(100), hospital_name: z.string().trim().min(2).max(120) });

export const PUT = route("settings.manage", async (req, { user }) => {
  const d = await body(req, schema);
  await tx(async (c) => {
    for (const [k, v] of Object.entries(d))
      await c.query("INSERT INTO settings (key,value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=$2", [k, String(v)]);
    await audit(c, user.id, "UPDATE", "settings", null, d);
  });
  return ok({ ok: true });
});
