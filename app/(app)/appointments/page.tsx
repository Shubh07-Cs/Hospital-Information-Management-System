"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, fmtDate, todayISO } from "@/lib/client";
import { Badge, Empty, ErrorBox, Loading, Modal, PageHeader, SearchBox, useConfirm, useDebounced, useToast, Icon } from "@/components/ui";
import { BookAppointment } from "@/components/book-appointment";
import { Guard, useCan, useUser } from "@/components/shell";

const STATUSES = ["Booked", "Confirmed", "Checked-in", "Completed", "Cancelled"];
const NEXT: Record<string, string[]> = { Booked: ["Confirmed", "Checked-in", "Cancelled"], Confirmed: ["Checked-in", "Cancelled"], "Checked-in": ["Cancelled"] };

function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const can = useCan();
  const user = useUser();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const [status, setStatus] = useState("");
  const [date, setDate] = useState(sp.get("date") === "today" ? todayISO() : "");
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const [book, setBook] = useState(sp.get("book") === "1");
  const load = () => {
    setErr(""); setRows(null);
    api(`/api/appointments?q=${encodeURIComponent(dq)}&status=${status}&date=${date}`).then((r) => setRows(r.appointments)).catch((e) => setErr(e.message));
  };
  useEffect(load, [dq, status, date]);

  async function changeStatus(a: any, s: string) {
    if (s === "Cancelled" && !(await confirm({ title: "Cancel appointment?", message: `Cancel ${a.patient_name}'s appointment with ${a.doctor_name} on ${fmtDate(a.appointment_date)} at ${a.slot_time}? The slot will be freed.`, confirmLabel: "Cancel appointment", danger: true }))) return;
    try { await api(`/api/appointments/${a.id}`, { method: "PATCH", body: { status: s } }); toast("success", `Marked ${s}`); load(); }
    catch (e: any) { toast("error", e.message); }
  }

  return (
    <Guard perm="appointments.view">
      <PageHeader title="Appointments (OPD)" subtitle={user.role === "DOCTOR" ? "Your assigned appointments" : "Book and track outpatient visits"}
        actions={can("appointments.write") && <button className="btn-primary" onClick={() => setBook(true)}><Icon name="add" size={18} />Book appointment</button>} />
      <div className="card">
        <div className="flex flex-col gap-2 border-b p-4 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchBox value={q} onChange={setQ} placeholder="Patient name, UHID, phone…" />
          <select className="input sm:w-44" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          <input type="date" className="input sm:w-44" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Filter by date" />
          <div className="flex gap-2">
            <button className="btn-ghost btn-sm" onClick={() => setDate(todayISO())}>Today</button>
            {(date || status || q) && <button className="btn-ghost btn-sm" onClick={() => { setDate(""); setStatus(""); setQ(""); }}>Clear filters</button>}
          </div>
        </div>
        {err ? <div className="p-4"><ErrorBox message={err} onRetry={load} /></div> : !rows ? <Loading /> : rows.length === 0 ? <Empty title="No appointments found" hint="Adjust the filters or book a new appointment." /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y">
              <thead className="bg-surface-container-low"><tr><th className="th">Date / Time</th><th className="th">Patient</th><th className="th">Doctor</th><th className="th">Reason</th><th className="th">Status</th><th className="th text-right">Actions</th></tr></thead>
              <tbody className="divide-y">
                {rows.map((a) => (
                  <tr key={a.id} className="hover:bg-surface-container-low">
                    <td className="td whitespace-nowrap">{fmtDate(a.appointment_date)}<div className="font-mono text-xs text-on-surface-variant">{a.slot_time}</div></td>
                    <td className="td"><Link href={`/patients/${a.patient_id}`} className="font-medium hover:underline">{a.patient_name}</Link><div className="text-xs text-on-surface-variant">{a.uhid}</div></td>
                    <td className="td">{a.doctor_name}<div className="text-xs text-on-surface-variant">{a.department}</div></td>
                    <td className="td max-w-[200px] truncate">{a.reason || "—"}</td>
                    <td className="td"><div className="flex items-center gap-2"><Badge value={a.status} />{a.source==="PORTAL"&&<span className="chip bg-secondary-container text-on-secondary-container">Online</span>}</div></td>
                    <td className="td">
                      <div className="flex justify-end gap-1.5">
                        {(NEXT[a.status] || []).filter((s) => can("appointments.write") || (s === "Checked-in" && can("consultation.write"))).map((s) => (
                          <button key={s} className={s === "Cancelled" ? "btn-ghost btn-sm text-error" : "btn-secondary btn-sm"} onClick={() => changeStatus(a, s)}>{s === "Cancelled" ? "Cancel" : s === "Checked-in" ? "Check in" : "Confirm"}</button>
                        ))}
                        <Link href={`/appointments/${a.id}`} className="btn-primary btn-sm">{can("consultation.write") && a.status !== "Completed" && a.status !== "Cancelled" ? "Consult" : "Open"}</Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Modal open={book} title="Book appointment" onClose={() => { setBook(false); router.replace("/appointments"); }} wide>
        <BookAppointment initialPatientId={Number(sp.get("patient")) || undefined} onCancel={() => setBook(false)}
          onDone={() => { setBook(false); toast("success", "Appointment booked"); router.replace("/appointments"); load(); }} />
      </Modal>
      {dialog}
    </Guard>
  );
}

export default function Page() { return <Suspense><Inner /></Suspense>; }
