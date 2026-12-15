import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { one } from "@/lib/db";
import { body, toErrorResponse, ApiError } from "@/lib/api";
import { signSession, SESSION_COOKIE, cookieOptions } from "@/lib/auth";

const schema = z.object({ email: z.email("Enter a valid email"), password: z.string().min(1, "Password is required") });

export async function POST(req: Request) {
  try {
    const { email, password } = await body(req, schema);
    const u = await one<any>(
      `SELECT u.*, d.id AS doctor_id FROM users u LEFT JOIN doctors d ON d.user_id=u.id WHERE lower(u.email)=lower($1)`,
      [email]
    );
    // Same message for unknown email / wrong password (no user enumeration)
    if (!u || !(await bcrypt.compare(password, u.password_hash))) throw new ApiError(401, "Invalid email or password");
    if (!u.active) throw new ApiError(403, "This account is disabled. Contact the administrator.");
    const session = { id: u.id, name: u.name, email: u.email, role: u.role, doctorId: u.doctor_id ?? null };
    const res = NextResponse.json({ user: session });
    res.cookies.set(SESSION_COOKIE, await signSession(session), cookieOptions);
    return res;
  } catch (e) {
    return toErrorResponse(e);
  }
}
