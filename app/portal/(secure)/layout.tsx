import { redirect } from "next/navigation";
import { getPatientSession } from "@/lib/patient-auth";
import { PortalShell } from "@/components/portal-shell";

export const dynamic="force-dynamic";
export default async function PortalLayout({children}:{children:React.ReactNode}){
  const patient=await getPatientSession(); if(!patient)redirect("/portal/login");
  return <PortalShell patient={{name:patient.name,uhid:patient.uhid}}>{children}</PortalShell>
}
