import { route, ok } from "@/lib/api";
import { query } from "@/lib/db";

export const GET = route("audit.view", async (req) => {
  const action = new URL(req.url).searchParams.get("action");
  const logs = await query(
    `SELECT l.*, u.name AS user_name, u.role FROM audit_logs l LEFT JOIN users u ON u.id=l.user_id
      WHERE ($1::text IS NULL OR l.action=$1) ORDER BY l.created_at DESC LIMIT 200`,
    [action || null]
  );
  return ok({ logs });
});
