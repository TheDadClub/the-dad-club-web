import { requireAdmin } from "../../../../lib/admin";
import { uuid } from "../../../../lib/facilitatorPortal";
import { trainingBucket, trainingJson } from "../../../../lib/trainingServer";

export async function GET(request:Request) {
  const {database}=await requireAdmin();
  const id=new URL(request.url).searchParams.get("facilitator");
  if(!id||!uuid.test(id))return trainingJson({error:"No recording available."},404);
  const result=await database.from("facilitator_training_reviews").select("video_path").eq("facilitator_id",id).maybeSingle();
  if(result.error||!result.data)return trainingJson({error:"No recording available."},404);
  const signed=await database.storage.from(trainingBucket).createSignedUrl(result.data.video_path,120);
  if(signed.error)return trainingJson({error:"Couldn’t open recording."},503);
  return new Response(null,{status:303,headers:{Location:signed.data.signedUrl,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}
