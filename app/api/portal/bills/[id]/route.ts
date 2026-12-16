import { patientRoute } from "@/lib/patient-api";
import { one,query } from "@/lib/db";
import { ok,ApiError,idParam } from "@/lib/api";

export const GET=patientRoute<{id:string}>(async(_req,{params,patient})=>{
  const id=idParam(params.id);
  const bill=await one<any>(`SELECT id,bill_no,created_at,admission_id,discount_percent,tax_percent,subtotal,discount_amount,tax_amount,total,paid,balance,payment_status FROM bills WHERE id=$1 AND patient_id=$2`,[id,patient.patientId]);
  if(!bill) throw new ApiError(404,"Not found");
  const items=await query(`SELECT category,description,quantity,unit_price,amount FROM bill_items WHERE bill_id=$1 ORDER BY id`,[id]);
  const payments=(await query<any>(`SELECT amount,mode,reference,paid_at FROM payments WHERE bill_id=$1 ORDER BY paid_at DESC`,[id])).map(p=>{
    const r=p.reference?String(p.reference):""; return {...p,reference:r?(r.length>4?"•".repeat(Math.max(0,r.length-4))+r.slice(-4):r):null};
  });
  return ok({bill,items,payments});
});
