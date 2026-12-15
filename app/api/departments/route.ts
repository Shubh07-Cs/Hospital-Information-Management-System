import { route, ok } from "@/lib/api";
import { query } from "@/lib/db";
export const GET = route(null, async () => ok({ departments: await query("SELECT * FROM departments ORDER BY name") }));
