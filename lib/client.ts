"use client";

export class ClientError extends Error {
  constructor(public status: number, message: string, public details?: any) { super(message); }
}

/** fetch wrapper: JSON in/out, throws ClientError with server message. Redirects to login on 401. */
export async function api<T = any>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method || "GET",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  let data: any = null;
  try { data = await res.json(); } catch {}
  if (res.status === 401 && typeof window !== "undefined" && !url.includes("/auth/login")) {
    window.location.href = "/login?next=" + encodeURIComponent(window.location.pathname);
  }
  if (!res.ok) throw new ClientError(res.status, data?.error || `Request failed (${res.status})`, data?.details);
  return data as T;
}

/** Turns a server validation error into { field: message } for inline form errors. */
export function fieldErrors(e: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (e instanceof ClientError && Array.isArray(e.details)) for (const d of e.details) if (d.field && !out[d.field]) out[d.field] = d.message;
  if (e instanceof ClientError && !Object.keys(out).length) {
    const m = e.message.match(/^([a-z_]+): (.*)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

export const inr = (n: number | string | null | undefined) =>
  "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtDate = (d?: string | null) =>
  d ? new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export const fmtDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
