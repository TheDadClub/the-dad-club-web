import { randomUUID } from "node:crypto";
import { loadTraining, trainingActor, trainingBody, trainingBucket, trainingJson, videoMaxBytes, videoTypes } from "../../../../lib/trainingServer";

export async function GET() {
  const actor=await trainingActor();
  if(!actor)return trainingJson({error:"Sign in to view your recording."},401);
  const result=await actor.database.from("facilitator_training_reviews").select("video_path").eq("facilitator_id",actor.user.id).maybeSingle();
  if(result.error || !result.data)return trainingJson({error:"No recording available."},404);
  const signed=await actor.database.storage.from(trainingBucket).createSignedUrl(result.data.video_path,120);
  if(signed.error)return trainingJson({error:"Couldn’t open recording."},503);
  return new Response(null,{status:303,headers:{Location:signed.data.signedUrl,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}

export async function POST(req:Request) {
  const actor=await trainingActor(), body=await trainingBody(req);
  if(!actor)return trainingJson({error:"Sign in to submit your recording."},401);
  if(!body)return trainingJson({error:"Invalid video request."},400);
  const {database,user}=actor;
  const current=await loadTraining(database,user.id);
  if(!current.progress?.completed_at)return trainingJson({error:"Finish the training screens first."},409);
  const storage=database.storage.from(trainingBucket);
  if(body.type==="prepare"){
    if(current.review && current.review.status!=="rerecord")return trainingJson({error:"Your recording is already submitted."},409);
    const ext=typeof body.mime==="string" && Object.hasOwn(videoTypes,body.mime) ? videoTypes[body.mime] : null;
    if(!ext||typeof body.size!=="number"||!Number.isSafeInteger(body.size)||body.size<1||body.size>videoMaxBytes)
      return trainingJson({error:"Choose an MP4, MOV or WebM video up to 50 MB."},400);
    const file=`${randomUUID()}.${ext}`;
    const signed=await storage.createSignedUploadUrl(`${user.id}/${file}`,{upsert:false});
    if(signed.error)return trainingJson({error:"Couldn’t start your upload."},503);
    return trainingJson({file,url:signed.data.signedUrl});
  }
  if(body.type!=="submit"||typeof body.file!=="string"||!/^[0-9a-f-]{36}\.(mp4|mov|webm)$/.test(body.file))
    return trainingJson({error:"Invalid recording."},400);
  const path=`${user.id}/${body.file}`;
  const info=await storage.info(path);
  if(info.error || !info.data || typeof info.data.size!=="number" || info.data.size<1 || info.data.size>videoMaxBytes
    || videoTypes[info.data.contentType??""]!==body.file.split(".").at(-1))
    return trainingJson({error:"Your upload hasn’t been verified. Please retry."},409);
  const result=await database.rpc("submit_facilitator_video",{p_user:user.id,p_path:path});
  if(result.error)return trainingJson({error:"Couldn’t submit this recording. Refresh to check its status."},409);
  const latest=await loadTraining(database,user.id);
  return trainingJson({review:latest.review});
}
