"use client";
import { createContext,useContext } from "react";
import Link from "next/link";
import { usePathname,useRouter } from "next/navigation";
import { Icon,ToastProvider } from "./ui";
import { portalApi } from "@/lib/portal-client";

type Patient={name:string;uhid:string};
const Ctx=createContext<Patient|null>(null);
export const usePatient=()=>useContext(Ctx);

export function PortalShell({patient,children}:{patient:Patient;children:React.ReactNode}) {
  const pathname=usePathname(); const router=useRouter();
  const desktop=[
    ["Home","/portal","home"],["Appointments","/portal/appointments","calendar_month"],["Prescriptions","/portal/prescriptions","medication"],["Bills","/portal/bills","receipt_long"],["Admissions","/portal/admissions","bed"],["Profile","/portal/profile","person"]
  ];
  const mobile=[
    ["Home","/portal","home"],["Appointments","/portal/appointments","calendar_month"],["Bills","/portal/bills","receipt_long"],["Prescriptions","/portal/prescriptions","medication"],["Profile","/portal/profile","person"]
  ];
  async function logout(){await portalApi("/api/portal/auth/logout",{method:"POST"});router.replace("/portal/login");router.refresh();}
  return <Ctx.Provider value={patient}><ToastProvider>
    <div className="portal-typography min-h-screen bg-surface pb-20 lg:pb-0">
      <header className="border-b border-outline-variant bg-surface-container-lowest">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/portal" className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded bg-primary text-on-primary"><Icon name="local_hospital" size={22}/></div><div><div className="font-title text-title-lg">Mercy Care</div><div className="font-label text-label-sm text-on-surface-variant">Patient Portal</div></div></Link>
          <div className="flex items-center gap-2"><div className="hidden text-right sm:block"><div className="font-title text-title-md">{patient.name}</div><div className="font-mono text-label-sm text-on-surface-variant">{patient.uhid}</div></div><button onClick={logout} className="rounded p-2 text-on-surface-variant hover:bg-surface-container" aria-label="Sign out"><Icon name="logout"/></button></div>
        </div>
        <nav className="mx-auto hidden max-w-5xl gap-1 px-6 pb-3 lg:flex">{desktop.map(([label,href,icon])=>{
          const active=pathname===href||(href!=="/portal"&&pathname.startsWith(href));return <Link key={href} href={href} className={`flex items-center gap-2 rounded px-3 py-2 font-label text-label-lg ${active?"bg-primary text-on-primary":"text-on-surface-variant hover:bg-surface-container"}`}><Icon name={icon} size={18}/>{label}</Link>
        })}</nav>
        <div id="page-header-slot" className="px-4 sm:px-6"/>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-outline-variant bg-surface-container-lowest px-1 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Patient navigation">{mobile.map(([label,href,icon])=>{
        const active=pathname===href||(href!=="/portal"&&pathname.startsWith(href));return <Link key={href} href={href} className={`flex flex-1 flex-col items-center gap-1 py-2 font-label text-label-sm ${active?"text-primary":"text-on-surface-variant"}`}><Icon name={icon} size={20}/><span>{label}</span></Link>
      })}</nav>
    </div>
  </ToastProvider></Ctx.Provider>
}
