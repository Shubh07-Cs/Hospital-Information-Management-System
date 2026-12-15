import { route, ok } from "@/lib/api";
export const GET = route(null, async (_req, { user }) => ok({ user }));
