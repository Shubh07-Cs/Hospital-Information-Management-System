"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useDebounced } from "./ui";

export type PatientLite = { id: number; uhid: string; full_name: string; phone: string; age: number | null; gender: string; is_admitted?: boolean };

export function PatientPicker({ value, onChange, error }: { value: PatientLite | null; onChange: (p: PatientLite | null) => void; error?: string }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 250);
  const [list, setList] = useState<PatientLite[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    api<{ patients: PatientLite[] }>(`/api/patients?limit=8&q=${encodeURIComponent(dq)}`).then((r) => setList(r.patients)).catch(() => setList([]));
  }, [dq, open]);

  if (value) return (
    <div className="flex items-center justify-between rounded border border-primary/30 bg-surface-container-low px-3 py-2">
      <div><div className="text-sm font-medium">{value.full_name}</div><div className="text-xs text-on-surface-variant">{value.uhid} · {value.phone}</div></div>
      <button type="button" className="btn-ghost btn-sm" onClick={() => onChange(null)}>Change</button>
    </div>
  );
  return (
    <div className="relative">
      <input className={`input ${error ? "input-error" : ""}`} placeholder="Search by name, UHID or phone…" value={q}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => setQ(e.target.value)} aria-label="Search patient" />
      {open && (
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded border bg-white shadow-lg">
          {list.length === 0 ? <div className="px-3 py-3 text-sm text-on-surface-variant">No patients found</div> :
            list.map((p) => (
              <button type="button" key={p.id} className="block w-full px-3 py-2 text-left hover:bg-surface-container-low" onMouseDown={() => { onChange(p); setQ(""); }}>
                <div className="text-sm font-medium">{p.full_name} {p.is_admitted && <span className="ml-1 text-xs text-error">(admitted)</span>}</div>
                <div className="text-xs text-on-surface-variant">{p.uhid} · {p.phone} · {p.gender}{p.age != null ? `, ${p.age}y` : ""}</div>
              </button>
            ))}
        </div>
      )}
      {error && <span className="mt-1 block text-xs text-error">{error}</span>}
    </div>
  );
}
