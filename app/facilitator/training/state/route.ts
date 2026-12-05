import { applyTrainingCommand, courseVersion } from "../../../../lib/trainingProgress";
import { loadTraining, trainingActor, trainingBody, trainingJson } from "../../../../lib/trainingServer";
import { uuid } from "../../../../lib/facilitatorPortal";

export async function GET() {
  const actor=await trainingActor();
  if (!actor) return trainingJson({error:"Sign in to resume training."},401);
  const {state,revision,review}=await loadTraining(actor.database,actor.user.id);
  return trainingJson({state,revision,review});
}

export async function POST(req:Request) {
  const actor=await trainingActor(), body=await trainingBody(req);
  if(!actor)return trainingJson({error:"Sign in to save your training."},401);
  if(!body || typeof body.id!=="string" || !uuid.test(body.id) || typeof body.revision!=="number")
    return trainingJson({error:"Invalid training update."},400);

  if(body.courseVersion!==courseVersion) return trainingJson({error:"The course has been updated. Reload the training page before continuing."},400);
  const {database,user}=actor;
  const previous=await loadTraining(database,user.id);
  if(previous.progress?.last_command===body.id)
    return trainingJson({state:previous.state,revision:previous.revision,review:previous.review});
  if(body.revision!==previous.revision)
    return trainingJson({error:"Progress changed on another screen.",state:previous.state,revision:previous.revision,review:previous.review},409);
  const next=applyTrainingCommand(previous.state,body);
  if(!next)return trainingJson({error:"That step is not available yet."},400);
  const values={course_state:next,revision:previous.revision+1,last_command:body.id,updated_at:new Date().toISOString(),
    completed_at:previous.progress?.completed_at ?? (next.completed[6] ? new Date().toISOString() : null)};
  const result=previous.progress
    ? await database.from("facilitator_training_progress").update(values).eq("facilitator_id",user.id).eq("revision",previous.revision).select("revision").maybeSingle()
    : await database.from("facilitator_training_progress").insert({...values,facilitator_id:user.id}).select("revision").maybeSingle();
  if(result.error && result.error.code!=="23505")return trainingJson({error:"Couldn’t save yet."},503);
  if(!result.data){
    const latest=await loadTraining(database,user.id);
    return trainingJson({state:latest.state,revision:latest.revision,review:latest.review},latest.progress?.last_command===body.id?200:409);
  }
  return trainingJson({state:next,revision:result.data.revision,review:previous.review});
}
