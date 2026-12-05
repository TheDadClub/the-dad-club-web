"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "../../../lib/admin";
import { uuid } from "../../../lib/facilitatorPortal";

function field(f:FormData,key:string) {
  const v=f.get(key);
  return typeof v==="string"?v.trim():"";
}

export async function manageFacilitators(f:FormData) {
  const { database }=await requireAdmin();
  const id=field(f,"id"), action=field(f,"action"), session=field(f,"session");
  const fail=()=>redirect("/admin/facilitator-workspace?state=invalid");
  if(!uuid.test(id)) return fail();
  let failure = true;
  if(action==="enable"){
    const name=field(f,"name");
    if(!name||name.length>100) return fail();
    const result=await database.from("facilitator_profiles").insert({user_id:id,display_name:name});
    failure=!!result.error;
  } else if(action==="save"){
    const result=await database.from("facilitator_profiles").update({
      active:f.get("active")==="on",cleared_to_deliver:f.get("cleared")==="on",payment_setup_complete:f.get("payment")==="on",
    }).eq("user_id",id).select("user_id").single();
    failure=!!result.error;
  } else if(action==="assign"&&uuid.test(session)){
    const result=await database.from("facilitator_assignments").insert({facilitator_id:id,session_id:session});
    failure=!!result.error;
  } else if(action==="unassign"&&uuid.test(session)){
    const result=await database.from("facilitator_assignments").delete().eq("facilitator_id",id).eq("session_id",session);
    failure=!!result.error;
  } else if(["approved","returned","paid"].includes(action)){
    const note=field(f,"note");
    if(note.length>500||(action==="returned"&&!note)) return fail();
    const result=await database.rpc("review_facilitator_sheet",{p_id:id,p_action:action,p_note:note});
    failure=!!result.error;
  }
  redirect(`/admin/facilitator-workspace?state=${failure?"invalid":"saved"}`);
}
