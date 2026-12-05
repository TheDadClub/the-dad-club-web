"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "../../../lib/admin";
import { uuid } from "../../../lib/facilitatorPortal";

export async function reviewTraining(form: FormData) {
  const {database,user}=await requireAdmin();
  const id=form.get("facilitator"), path=form.get("recording"), action=form.get("review"), feedback=form.get("feedback");
  const base="/admin/facilitator-training";
  if(typeof id!=="string"||!uuid.test(id))redirect(base);
  const destination=`${base}?facilitator=${id}`;
  if(typeof path!=="string"||path.length>100||typeof feedback!=="string"||feedback.trim().length>4000
    ||typeof action!=="string"||!["feedback","rerecord","approved"].includes(action))redirect(destination+"&state=failed");
  const result=await database.rpc("review_facilitator_training",{
    p_reviewer:user.id,p_user:id,p_path:path,p_action:action,p_feedback:feedback.trim(),
    p_signoff:form.get("signoff")==="yes",
  });
  redirect(destination+(result.error?"&state=failed":"&state=saved"));
}
