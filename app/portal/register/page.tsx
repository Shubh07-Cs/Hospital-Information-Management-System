"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { portalApi } from "@/lib/portal-client";
import { fieldErrors } from "@/lib/client";
import { Field,Icon,Spinner,Notice } from "@/components/ui";

export default function Register(){
 const router=useRouter(); const [mode,setMode]=useState<"link"|"new">("link"); const [loading,setLoading]=useState(false);const [error,setError]=useState("");const [errors,setErrors]=useState<Record<string,string>>({});const [uhid,setUhid]=useState("");
 const [form,setForm]=useState<any>({full_name:"",dob:"",age:"",gender:"Female",phone:"",account_email:"",password:"",confirm:"",address:"",blood_group:"",emergency_contact_name:"",emergency_contact_phone:""});
 const set=(k:string,v:string)=>setForm((x:any)=>({...x,[k]:v}));
 async function register(e:React.FormEvent){
  e.preventDefault();setError("");setErrors({});
  if(form.password!==form.confirm){setErrors({confirm:"Passwords do not match"});return}
  setLoading(true);
  try{
   if(mode==="link"){
    const r=await portalApi("/api/portal/auth/link",{method:"POST",body:{uhid:form.uhid,phone:form.phone,dob:form.dob||null,age:form.age?Number(form.age):null,account_email:form.account_email,password:form.password}});
    setUhid(r.uhid);
   }else{
    const r=await portalApi("/api/portal/auth/register",{method:"POST",body:{...form,account_email:form.account_email,age:form.age?Number(form.age):null,dob:form.dob||null,blood_group:form.blood_group||null,confirm:undefined}});
    setUhid(r.uhid);
   }
  }catch(e:any){setError(e.message);setErrors(fieldErrors(e))}
  finally{setLoading(false)}
 }
 if(uhid)return <div className="portal-typography flex min-h-screen items-center justify-center bg-surface p-4"><div className="card max-w-md p-6 text-center"><Notice tone="success">Account created successfully</Notice><p className="mt-5 text-on-surface-variant">Your UHID</p><p className="font-mono text-headline-md text-primary">{uhid}</p><button className="btn-primary mt-6" onClick={()=>router.replace("/portal")}>Go to Home</button></div></div>
 return <div className="portal-typography min-h-screen bg-surface p-4 sm:p-8"><div className="mx-auto max-w-3xl card p-5 sm:p-8"><div className="flex items-center justify-between"><div><h1 className="font-headline text-headline-md">Create patient account</h1><p className="text-body-sm text-on-surface-variant">Use your existing visit record or register as a new patient.</p></div><Link href="/portal/login" className="btn-ghost btn-sm">Sign in</Link></div>
 <div className="mt-5 grid grid-cols-2 rounded bg-surface-container p-1" role="tablist"><button role="tab" aria-selected={mode==="link"} onClick={()=>setMode("link")} className={`rounded px-3 py-2 font-label ${mode==="link"?"bg-primary text-on-primary":""}`}>I've visited before</button><button role="tab" aria-selected={mode==="new"} onClick={()=>setMode("new")} className={`rounded px-3 py-2 font-label ${mode==="new"?"bg-primary text-on-primary":""}`}>I'm new here</button></div>
 {error&&<div role="alert" className="mt-4 rounded bg-error-container p-3 text-on-error-container">{error}</div>}
 <form className="mt-5 space-y-4" onSubmit={register} noValidate>{mode==="link"&&<div className="grid gap-4 sm:grid-cols-2"><Field label="UHID" required error={errors.uhid}><input className="input" value={form.uhid||""} onChange={e=>set("uhid",e.target.value)} placeholder="UHID1001"/></Field><Field label="Registered phone" required error={errors.phone}><input className="input" value={form.phone} onChange={e=>set("phone",e.target.value)} /></Field><Field label="Date of birth" error={errors.dob}><input className="input" type="date" value={form.dob} onChange={e=>set("dob",e.target.value)} /></Field><Field label="Age" error={errors.age}><input className="input" type="number" value={form.age} onChange={e=>set("age",e.target.value)} /></Field></div>}
 {mode==="new"&&<div className="grid gap-4 sm:grid-cols-2"><Field label="Full name" required error={errors.full_name}><input className="input" value={form.full_name} onChange={e=>set("full_name",e.target.value)} /></Field><Field label="Gender" required><select className="input" value={form.gender} onChange={e=>set("gender",e.target.value)}><option>Male</option><option>Female</option><option>Other</option></select></Field><Field label="Date of birth"><input className="input" type="date" value={form.dob} onChange={e=>set("dob",e.target.value)} /></Field><Field label="Age"><input className="input" type="number" value={form.age} onChange={e=>set("age",e.target.value)} /></Field><Field label="Phone" required error={errors.phone}><input className="input" value={form.phone} onChange={e=>set("phone",e.target.value)} /></Field><Field label="Blood group"><input className="input" value={form.blood_group} onChange={e=>set("blood_group",e.target.value)} /></Field><div className="sm:col-span-2"><Field label="Address" required error={errors.address}><input className="input" value={form.address} onChange={e=>set("address",e.target.value)} /></Field></div><Field label="Emergency contact name" required><input className="input" value={form.emergency_contact_name} onChange={e=>set("emergency_contact_name",e.target.value)} /></Field><Field label="Emergency contact phone" required><input className="input" value={form.emergency_contact_phone} onChange={e=>set("emergency_contact_phone",e.target.value)} /></Field></div>}
 <div className="grid gap-4 border-t pt-4 sm:grid-cols-2"><Field label="Account email" required error={errors.account_email}><input className="input" type="email" value={form.account_email} onChange={e=>set("account_email",e.target.value)} /></Field><div/><Field label="Password" required error={errors.password}><input className="input" type="password" value={form.password} onChange={e=>set("password",e.target.value)} /></Field><Field label="Confirm password" required error={errors.confirm}><input className="input" type="password" value={form.confirm} onChange={e=>set("confirm",e.target.value)} /></Field></div><button className="btn-primary w-full" disabled={loading}>{loading&&<Spinner/>}Create account</button></form></div></div>
}
