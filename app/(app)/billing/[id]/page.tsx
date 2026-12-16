"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, fieldErrors, fmtDate, fmtDateTime, inr } from "@/lib/client";
import { Badge, ErrorBox, Field, Icon, Loading, PageHeader, Spinner, useConfirm, useToast } from "@/components/ui";
import { Guard, useCan, useUser } from "@/components/shell";

const CATS = ["Consultation", "Room/Bed", "Procedure", "Lab", "Pharmacy", "Other"];
const MODES = ["Cash", "Card", "UPI", "Insurance", "Bank Transfer"];

export default function BillDetail() {
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const user = useUser();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [d, setD] = useState<any>(null);
  const [rates, setRates] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [item, setItem] = useState({ rate: "", category: user.role === "LAB" ? "Lab" : "Procedure", description: "", quantity: "1", unit_price: "" });
  const [pay, setPay] = useState({ amount: "", mode: "Cash", reference: "" });
  const [adj, setAdj] = useState({ discount_percent: "0", tax_percent: "0" });
  const [ie, setIe] = useState<Record<string, string>>({});
  const [pe, setPe] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

  const load = () => {
    setErr("");
    api(`/api/bills/${id}`).then((r) => { setD(r); setAdj({ discount_percent: String(r.bill.discount_percent), tax_percent: String(r.bill.tax_percent) }); }).catch((e) => setErr(e.message));
  };
  useEffect(() => { load(); api("/api/rates").then((r) => setRates(r.rates)); }, [id]);

  if (err) return <ErrorBox message={err} onRetry={load} />;
  if (!d) return <Loading />;
  const b = d.bill;
  const hasAmounts = can("billing.amounts");
  const locked = b.admission_status === "Discharged";
  const canItems = !locked && (can("billing.write") || can("billing.lab"));
  const labOnly = !can("billing.write");
  const availRates = rates.filter((r) => !labOnly || r.category === "Lab");

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (item.description.trim().length < 2) er.description = "Description required";
    if (!(Number(item.quantity) > 0)) er.quantity = "Must be > 0";
    if (item.unit_price === "" || Number(item.unit_price) < 0) er.unit_price = "Enter a valid rate";
    setIe(er); if (Object.keys(er).length) return;
    setBusy("item");
    try { await api(`/api/bills/${id}/items`, { method: "POST", body: { category: item.category, description: item.description, quantity: Number(item.quantity), unit_price: Number(item.unit_price) } });
      setItem({ ...item, rate: "", description: "", quantity: "1", unit_price: "" }); toast("success", "Charge added"); load(); }
    catch (e: any) { setIe(fieldErrors(e)); toast("error", e.message); } finally { setBusy(""); }
  }
  async function removeItem(it: any) {
    if (!(await confirm({ title: "Remove charge?", message: `Remove "${it.description}" (${inr(it.amount)}) from this bill?`, confirmLabel: "Remove", danger: true }))) return;
    try { await api(`/api/bills/${id}/items/${it.id}`, { method: "DELETE" }); toast("success", "Charge removed"); load(); } catch (e: any) { toast("error", e.message); }
  }
  async function bedCharges() {
    setBusy("bed");
    try { const r = await api(`/api/bills/${id}/bed-charges`, { method: "POST" }); toast("success", `Bed charges updated for ${r.days} day(s)`); load(); }
    catch (e: any) { toast("error", e.message); } finally { setBusy(""); }
  }
  async function addPayment(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    const amt = Number(pay.amount);
    if (!(amt > 0)) er.amount = "Enter an amount greater than 0";
    else if (amt > Number(b.balance) + 1e-9) er.amount = `Cannot exceed balance ${inr(b.balance)}`;
    if (pay.mode !== "Cash" && pay.mode !== "Insurance" && !pay.reference.trim()) er.reference = "Reference required for this mode";
    setPe(er); if (Object.keys(er).length) return;
    setBusy("pay");
    try { await api(`/api/bills/${id}/payments`, { method: "POST", body: { amount: amt, mode: pay.mode, reference: pay.reference } });
      setPay({ amount: "", mode: "Cash", reference: "" }); toast("success", "Payment recorded"); load(); }
    catch (e: any) { setPe(fieldErrors(e)); toast("error", e.message); } finally { setBusy(""); }
  }
  async function saveAdj() {
    setBusy("adj");
    try { await api(`/api/bills/${id}`, { method: "PATCH", body: { discount_percent: Number(adj.discount_percent), tax_percent: Number(adj.tax_percent) } }); toast("success", "Bill updated"); load(); }
    catch (e: any) { toast("error", e.message); } finally { setBusy(""); }
  }

  return (
    <Guard perm="billing.view">
      <PageHeader back="/billing" title={`Bill ${b.bill_no}`}
        subtitle={<span className="flex flex-wrap items-center gap-2">{b.patient_name} · {b.uhid} · {b.admission_no ? `IPD ${b.admission_no}` : "OPD"} {hasAmounts && <Badge value={b.payment_status} />}{locked && <span className="text-xs text-on-surface-variant">🔒 Finalised</span>}</span>}
        actions={<>
          {hasAmounts && <Link className="btn-secondary" href={`/print/bill/${id}`}><Icon name="print" size={18} />Print invoice</Link>}
          {b.admission_id && <Link className="btn-secondary" href={`/admissions/${b.admission_id}`}>Admission</Link>}
          <Link className="btn-secondary" href={`/patients/${b.patient_id}`}>Patient</Link>
        </>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <h2 className="font-title text-title-lg">Charges</h2>
              {b.admission_id && !locked && can("billing.write") && (
                <button className="btn-secondary btn-sm" onClick={bedCharges} disabled={busy === "bed"}>{busy === "bed" && <Spinner />}Calculate bed charges ({b.stay_days}d × {inr(b.daily_rate)})</button>)}
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y">
                <thead className="bg-surface-container-low"><tr><th className="th">Category</th><th className="th">Description</th><th className="th text-right">Qty</th>{hasAmounts && <><th className="th text-right">Rate</th><th className="th text-right">Amount</th></>}<th className="th" /></tr></thead>
                <tbody className="divide-y">
                  {d.items.length === 0 ? <tr><td colSpan={hasAmounts ? 6 : 4} className="td py-8 text-center text-outline">No charges yet. Add bed, procedure, lab or pharmacy charges below.</td></tr> :
                    d.items.map((it: any) => (
                      <tr key={it.id}>
                        <td className="td"><span className="rounded bg-surface-container px-1.5 py-0.5 text-xs">{it.category}</span></td>
                        <td className="td">{it.description}<div className="text-xs text-outline">{it.added_by && `${it.added_by} · `}{fmtDate(it.created_at)}</div></td>
                        <td className="td text-right">{it.quantity}</td>{hasAmounts && <><td className="td text-right">{inr(it.unit_price)}</td>
                        <td className="td text-right font-medium">{inr(it.amount)}</td></>}
                        <td className="td text-right">{!locked && can("billing.write") && <button className="btn-ghost btn-sm text-error" onClick={() => removeItem(it)} aria-label="Remove charge">✕</button>}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {canItems && (
              <form onSubmit={addItem} noValidate className="grid gap-3 border-t bg-surface-container-low/60 p-4 sm:grid-cols-12">
                <div className="sm:col-span-12"><Field label="Pick from rate card (optional)">
                  <select className="input" value={item.rate} onChange={(e) => {
                    const r = rates.find((x) => String(x.id) === e.target.value);
                    setItem(r ? { ...item, rate: e.target.value, category: r.category, description: r.name, unit_price: String(r.rate) } : { ...item, rate: "" });
                  }}><option value="">— Custom charge —</option>{availRates.map((r) => <option key={r.id} value={r.id}>{r.category} · {r.name} · {inr(r.rate)}</option>)}</select></Field></div>
                <div className="sm:col-span-3"><Field label="Category"><select className="input" value={item.category} disabled={labOnly} onChange={(e) => setItem({ ...item, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field></div>
                <div className="sm:col-span-4"><Field label="Description" error={ie.description}><input className={`input ${ie.description ? "input-error" : ""}`} value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} /></Field></div>
                <div className="sm:col-span-2"><Field label="Qty" error={ie.quantity}><input type="number" min="0.01" step="any" className="input" value={item.quantity} onChange={(e) => setItem({ ...item, quantity: e.target.value })} /></Field></div>
                <div className="sm:col-span-3"><Field label="Rate (₹)" error={ie.unit_price}><input type="number" min="0" step="0.01" className="input" value={item.unit_price} onChange={(e) => setItem({ ...item, unit_price: e.target.value })} /></Field></div>
                <div className="flex items-center justify-between sm:col-span-12">
                  <span className="text-sm text-on-surface-variant">Line amount: <b>{inr((Number(item.quantity) || 0) * (Number(item.unit_price) || 0))}</b></span>
                  <button className="btn-primary" disabled={busy === "item"}>{busy === "item" && <Spinner />}Add charge</button>
                </div>
              </form>
            )}
          </section>

          {hasAmounts && <section className="card">
            <div className="border-b px-4 py-3"><h2 className="font-title text-title-lg">Payments</h2></div>
            {d.payments.length === 0 ? <p className="px-4 py-6 text-center text-sm text-outline">No payments recorded.</p> : (
              <ul className="divide-y">{d.payments.map((p: any) => (
                <li key={p.id} className="flex justify-between px-4 py-3 text-sm">
                  <span><b>{p.mode}</b>{p.reference && <span className="text-on-surface-variant"> · {p.reference}</span>}<div className="text-xs text-outline">{fmtDateTime(p.paid_at)} · {p.received_by_name}</div></span>
                  <span className="font-semibold text-success">{inr(p.amount)}</span>
                </li>))}</ul>
            )}
            {can("payments.write") && Number(b.balance) > 0 && (
              <form onSubmit={addPayment} noValidate className="grid gap-3 border-t bg-surface-container-low/60 p-4 sm:grid-cols-4">
                <Field label="Amount (₹)" error={pe.amount}><input type="number" min="0.01" step="0.01" className={`input ${pe.amount ? "input-error" : ""}`} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
                <Field label="Mode"><select className="input" value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value })}>{MODES.map((m) => <option key={m}>{m}</option>)}</select></Field>
                <Field label="Reference" error={pe.reference}><input className={`input ${pe.reference ? "input-error" : ""}`} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder="Txn / claim no." /></Field>
                <div className="flex items-end gap-2">
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setPay({ ...pay, amount: String(b.balance) })}>Full</button>
                  <button className="btn-primary flex-1" disabled={busy === "pay"}>{busy === "pay" && <Spinner />}Record</button>
                </div>
              </form>
            )}
          </section>}
        </div>

        {hasAmounts ? <aside className="card h-fit p-5 lg:sticky lg:top-6">
          <h2 className="mb-4 font-title text-title-lg">Summary</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{inr(b.subtotal)}</dd></div>
            <div className="flex justify-between"><dt>Discount ({b.discount_percent}%)</dt><dd>− {inr(b.discount_amount)}</dd></div>
            <div className="flex justify-between"><dt>Tax ({b.tax_percent}%)</dt><dd>{inr(b.tax_amount)}</dd></div>
            <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Grand total</dt><dd>{inr(b.total)}</dd></div>
            <div className="flex justify-between text-success"><dt>Paid</dt><dd>{inr(b.paid)}</dd></div>
            <div className={`flex justify-between rounded px-3 py-2 text-lg font-semibold ${Number(b.balance) > 0 ? "bg-error-container/60 text-on-error-container" : "bg-success-container/40 text-success"}`}><dt>Balance</dt><dd>{inr(b.balance)}</dd></div>
          </dl>
          {can("billing.write") && !locked && (
            <div className="mt-5 grid grid-cols-2 gap-2 border-t pt-4">
              <Field label="Discount %"><input type="number" min="0" max="100" step="0.5" className="input" value={adj.discount_percent} onChange={(e) => setAdj({ ...adj, discount_percent: e.target.value })} /></Field>
              <Field label="Tax %"><input type="number" min="0" max="100" step="0.5" className="input" value={adj.tax_percent} onChange={(e) => setAdj({ ...adj, tax_percent: e.target.value })} /></Field>
              <button className="btn-secondary col-span-2" onClick={saveAdj} disabled={busy === "adj"}>{busy === "adj" && <Spinner />}Apply</button>
            </div>
          )}
          {b.admission_id && <p className="mt-4 text-xs text-on-surface-variant">Admitted {fmtDateTime(b.admitted_at)} · {b.ward_name} / {b.bed_number}{b.discharged_at && <> · Discharged {fmtDateTime(b.discharged_at)}</>}</p>}
        </aside> : <aside className="card h-fit p-5"><h2 className="font-title text-title-lg">Billing access</h2><p className="mt-2 text-sm text-on-surface-variant">Financial totals and payment details are restricted to billing staff.</p></aside>}
      </div>
      {dialog}
    </Guard>
  );
}
