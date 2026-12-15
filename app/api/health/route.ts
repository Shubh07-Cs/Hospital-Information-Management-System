import { NextResponse } from "next/server";
import { one } from "@/lib/db";
export async function GET() {
  try { await one("SELECT 1"); return NextResponse.json({ status: "ok", db: "up" }); }
  catch { return NextResponse.json({ status: "degraded", db: "down" }, { status: 503 }); }
}
