import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "../../../lib/admin";
import { uuid } from "../../../lib/facilitatorPortal";
import legacyManifest from "../../../facilitator-course/legacy-manifest.json";
import { sections, units } from "../../../lib/trainingProgress";
import { loadTraining } from "../../../lib/trainingServer";
import { reviewTraining } from "./actions";

const base="/admin/facilitator-training";
const box="space-y-3 rounded-3xl border border-[#173A2C]/15 bg-[#FBF8F0] p-6";
const button="rounded-full bg-[#173A2C] px-5 py-2.5 font-bold text-white";
const statuses:Record<string,string>={awaiting_review:"Awaiting review",rerecord:"Another recording requested",approved:"Approved"};
export const metadata={title:"Facilitator training review | The Dad Club",robots:{index:false,follow:false},referrer:"no-referrer"};
type Props={searchParams:Promise<{facilitator?:string;state?:string}>};

async function Review({searchParams}:Props){
  const {database}=await requireAdmin();
  const params=await searchParams;
  const profiles=await database.from("facilitator_profiles").select("user_id,display_name,active,cleared_to_deliver").order("display_name");
  if(profiles.error)throw new Error("Couldn’t load facilitators.");
  const selected=typeof params.facilitator==="string"&&uuid.test(params.facilitator)?profiles.data.find(p=>p.user_id===params.facilitator):null;
  const results=selected?await loadTraining(database,selected.user_id):null;
  const video=selected&&results?.review?await database.from("facilitator_training_reviews").select("video_path").eq("facilitator_id",selected.user_id).single():null;
  if(video?.error)throw new Error("Couldn’t load the recording.");
  return <main className="mx-auto max-w-6xl space-y-5 px-5 py-10 text-[#173A2C]">
    <h1 className="text-4xl font-black tracking-tight">Training review</h1>
    <nav aria-label="Facilitators" className="flex flex-wrap gap-3">{profiles.data.map(p=><Link key={p.user_id} href={`${base}?facilitator=${p.user_id}`} aria-current={selected?.user_id===p.user_id?"page":undefined} className="rounded-full border border-[#173A2C]/25 px-4 py-2 underline aria-[current=page]:bg-[#E8EBDD]">{p.display_name}{p.active?"":" (inactive)"}</Link>)}</nav>
    {!selected&&<p>Choose a facilitator to see their progress and recording.</p>}
    {selected&&results&&<>
      <h2 className="text-3xl font-black">{selected.display_name}</h2>
      {params.state==="saved"&&<p role="status">Review saved.</p>}
      {params.state==="failed"&&<p role="alert">The review wasn’t saved. Check that this is the current recording, include feedback if needed and confirm sign-off before approving.</p>}
      <section className={box}><h3 className="text-xl font-black">Progress and first answers</h3>
        <p>Course: {results.progress?.completed_at?"Complete":results.state.started?"In progress":"Not started"} · Delivery clearance: {selected.cleared_to_deliver?"Signed off":"Not signed off"}</p>
        {results.state.started&&<p>Last screen: {sections[results.state.active]?.title} · {units[results.state.active]?.[results.state.positions[results.state.active]??0]?.title??"Section complete"}</p>}
        {sections.map((s,i)=>{
          const answers=units[i].filter(step=>results.state.responses[step.id]);
          const read=units[i].filter(step=>step.type==="reading"&&results.state.readDone[step.id]).length;
          return <details key={s.title} className="border-t border-[#173A2C]/15 py-2"><summary className="cursor-pointer font-bold">{s.title} · {results.state.completed[i]?"Complete":`${read} reading screens completed`} · {answers.length} answers</summary>
            {answers.map(step=>{const submitted=results.state.responses[step.id];return <div key={step.id} className="mt-3"><p className="font-bold">{step.prompt||step.title}</p><p className="whitespace-pre-wrap break-words">{typeof submitted.value==="number"?step.options?.[submitted.value]:submitted.value}</p></div>;})}
          </details>;
        })}
        {!!Object.keys(results.state.legacyResponses).length&&<details className="border-t border-[#173A2C]/15 py-2">
          <summary className="cursor-pointer font-bold">Answers from the earlier pilot</summary>
          <p>These answers belong to earlier screens and aren’t attached to revised questions.</p>
          {legacyManifest.units.flat().filter(step=>results.state.legacyResponses[step.id]).map(step=>{
            const submitted=results.state.legacyResponses[step.id];
            return <div key={step.id} className="mt-3"><p className="font-bold">{step.prompt||step.title}</p><p className="whitespace-pre-wrap break-words">{typeof submitted.value==="number"?step.options?.[submitted.value]:submitted.value}</p></div>;
          })}
        </details>}
      </section>
      <section className={box}><h3 className="text-xl font-black">Practice recording</h3>
        {results.review?<><p className="font-bold">{statuses[results.review.status]}</p><a className="underline" target="_blank" rel="noopener noreferrer" href={`${base}/video?facilitator=${selected.user_id}`}>Open private recording</a>
          {results.review.feedback&&<p className="whitespace-pre-wrap break-words">Feedback: {results.review.feedback}</p>}
          {results.review.status==="awaiting_review"&&video?.data&&selected.active&&<form action={reviewTraining} className="space-y-4">
            <input type="hidden" name="facilitator" value={selected.user_id}/><input type="hidden" name="recording" value={video.data.video_path}/>
            <label className="grid gap-1">Feedback for facilitator<textarea name="feedback" rows={4} maxLength={4000} defaultValue={results.review.feedback} className="rounded-xl border border-[#173A2C]/30 bg-white p-3"/></label>
            <p className="rounded-xl bg-[#E8EBDD] p-3">Safeguarding material in this pilot is draft. Review the facilitator’s responses against the approved procedure before signing them off.</p>
            <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="signoff" value="yes"/>I reviewed the responses and recording, checked the safeguarding decisions against the approved procedure, and confirm the facilitator is ready to deliver.</label>
            <div className="flex flex-wrap gap-2">
              <button className={button} name="review" value="feedback">Save feedback</button>
              <button className={button} name="review" value="rerecord">Request another recording</button>
              <button className={button} name="review" value="approved">Approve facilitator</button>
            </div>
          </form>}</>:<p>No recording submitted yet.</p>}
      </section>
    </>}
  </main>;
}

export default function Page(props:Props){
  return <Suspense fallback={<p className="p-6">Loading training review…</p>}><Review {...props}/></Suspense>;
}
