"use client";
import { useRouter } from "next/navigation";
import { PageHeader, useToast } from "@/components/ui";
import { PatientForm } from "@/components/patient-form";
import { Guard } from "@/components/shell";

export default function NewPatient() {
  const router = useRouter();
  const toast = useToast();
  return (
    <Guard perm="patients.write">
      <PageHeader title="Register patient" subtitle="A unique UHID is generated automatically" back="/patients" />
      <div className="card max-w-3xl p-6">
        <PatientForm onCancel={() => router.back()} onSaved={(p) => { toast("success", `Patient registered · UHID ${p.uhid}`); router.push(`/patients/${p.id}?new=1`); }} />
      </div>
    </Guard>
  );
}
