import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const PUBLIC = [
  "/login", "/api/auth/login", "/api/health",
  "/portal/login", "/portal/register", "/portal/forgot",
  "/api/portal/auth/login", "/api/portal/auth/register", "/api/portal/auth/link"
];

/** Edge gate: unauthenticated users are redirected to /login (APIs get 401). Role checks happen in each API route. */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p)) return NextResponse.next();
  const patientArea = pathname === "/portal" || pathname.startsWith("/portal/") || pathname.startsWith("/api/portal/");
  const cookieName = patientArea ? "hims_patient" : "hims_session";
  const audience = patientArea ? "hims-portal" : "hims-staff";
  const typ = patientArea ? "patient" : "staff";
  const token = req.cookies.get(cookieName)?.value;
  let valid = false;
  if (token && process.env.JWT_SECRET) {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET), { audience });
      valid = payload.typ === typ;
    } catch {}
  }
  if (valid) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const url = req.nextUrl.clone();
  if (patientArea) {
    url.pathname = "/portal/login";
    url.search = pathname !== "/portal" ? `?next=${encodeURIComponent(pathname)}` : "";
  } else {
    url.pathname = "/login";
    url.search = pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
  }
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/|.*\\.(?:svg|png|jpg|jpeg|webp|woff2)$).*)"] };
