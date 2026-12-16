"use client";
import { ClientError } from "./client";

export async function portalApi<T = any>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method || "GET",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  let data: any = null;
  try { data = await res.json(); } catch {}
  if (typeof window !== "undefined") {
    if (res.status === 401) window.location.href = "/portal/login?next=" + encodeURIComponent(window.location.pathname);
    if (data?.code === "PASSWORD_CHANGE_REQUIRED") window.location.href = "/portal/profile?forceChange=1";
  }
  if (!res.ok) throw new ClientError(res.status, data?.error || `Request failed (${res.status})`, data?.details);
  return data as T;
}
