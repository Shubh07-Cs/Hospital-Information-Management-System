import { z } from "zod";
import { route,ok,body,idParam,ApiError,audit } from "@/lib/api";
import { one,tx } from "@/lib/db";
import bcrypt from "bcryptjs";

export const GET=route<{id:string}>("patients.write",async(_req,{params})=>{
  const id=idParam(params.id);
  const p=await one("SELECT id FROM patients WHERE id=$1",[id]); if(!p) throw new ApiError(404,"Patient not found");
  const account=await one<any>(`SELECT email,active,locked_until,last_login_at,created_at FROM patient_accounts WHERE patient_id=$1`,[id]);
  if(!account)return ok({account:null});
  return ok({account:{email:account.email,active:account.active,locked:new Date(account.locked_until)>new Date(),lastLoginAt:account.last_login_at,createdAt:account.created_at}});
});

const schema=z.object({action:z.enum(["disable","enable","unlock","reset_password"])});
export const PATCH=route<{id:string}>("patients.write",async(req,{params,user})=>{
  const id=idParam(params.id); const d=await body(req,schema);
  const result=await tx(async c=>{
    const account=(await c.query("SELECT id,active,token_version FROM patient_accounts WHERE patient_id=$1 FOR UPDATE",[id])).rows[0];
    if(!account) throw new ApiError(404,"Portal account not found");
    if(d.action==="disable"){
      await c.query("UPDATE patient_accounts SET active=false,token_version=token_version+1,updated_at=now() WHERE id=$1",[account.id]);
    }else if(d.action==="enable"){
      await c.query("UPDATE patient_accounts SET active=true,updated_at=now() WHERE id=$1",[account.id]);
    }else if(d.action==="unlock"){
      await c.query("UPDATE patient_accounts SET failed_attempts=0,locked_until=NULL,updated_at=now() WHERE id=$1",[account.id]);
      await audit(c,user.id,"UNLOCK_PORTAL","patient",id,{accountId:account.id});
    }else{
      const chars="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
      let temp=""; for(let i=0;i<10;i++)temp+=chars[Math.floor(Math.random()*chars.length)];
      const hash=await bcrypt.hash(temp,10);
      await c.query("UPDATE patient_accounts SET password_hash=$2,must_change_password=true,token_version=token_version+1,failed_attempts=0,locked_until=NULL,updated_at=now() WHERE id=$1",[account.id,hash]);
      await audit(c,user.id,"RESET_PORTAL_PASSWORD","patient",id,{accountId:account.id});
      return {tempPassword:temp};
    }
    if(d.action==="disable"||d.action==="enable") await audit(c,user.id,d.action==="disable"?"DISABLE_PORTAL":"ENABLE_PORTAL","patient",id,{accountId:account.id});
    return {};
  });
  return ok(result);
});
