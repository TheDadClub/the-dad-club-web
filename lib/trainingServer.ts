import "server-only";
import { createAdminDatabase } from "./admin";
import { createAuthClient } from "./supabase/server";
import { emptyState, type TrainingState } from "./trainingProgress";

export const trainingBucket = "facilitator-practice";
export const videoMaxBytes = 52_428_800;
export const videoTypes: Record<string,string> = {"video/mp4":"mp4","video/quicktime":"mov","video/webm":"webm"};

export async function trainingActor() {
  const auth = await createAuthClient();
  const {data:{user}} = await auth.auth.getUser();
  if (!user) return null;
  const database = createAdminDatabase();
  const profile = await database.from("facilitator_profiles").select("user_id").eq("user_id",user.id).eq("active",true).maybeSingle();
  if (profile.error) throw profile.error;
  return profile.data ? {user,database} : null;
}

export async function loadTraining(database: ReturnType<typeof createAdminDatabase>, id: string) {
  const [p,r] = await Promise.all([
    database.from("facilitator_training_progress").select("course_state,revision,last_command,completed_at").eq("facilitator_id",id).maybeSingle(),
    database.from("facilitator_training_reviews").select("status,feedback,submitted_at").eq("facilitator_id",id).maybeSingle(),
  ]);
  if (p.error || r.error) throw p.error || r.error;
  return { progress:p.data, review:r.data,
    state:(p.data?.course_state ?? emptyState) as TrainingState, revision:p.data?.revision ?? 0 };
}

export function trainingJson(body: unknown,status=200) {
  return Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"}});
}

export async function trainingBody(request: Request): Promise<Record<string, unknown>|null> {
  if (request.headers.get("origin") !== new URL(request.url).origin
      || !request.headers.get("content-type")?.startsWith("application/json") || !request.body) return null;
  const reader=request.body.getReader(), decoder=new TextDecoder();
  let length=0, body="";
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>16_384){await reader.cancel();return null;}
      body+=decoder.decode(value,{stream:true});
    }
    const parsed=JSON.parse(body+decoder.decode());
    return parsed && typeof parsed==="object" && !Array.isArray(parsed) ? parsed : null;
  } catch {return null;} finally {reader.releaseLock();}
}
