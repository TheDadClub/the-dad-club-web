import { Suspense } from "react";
import { requireAdmin } from "../../../lib/admin";
import { duration, workLabels } from "../../../lib/facilitatorPortal";
import { displaySessionDate } from "../../../lib/programSessions";
import { manageFacilitators } from "./actions";

export const metadata={title:"Facilitator workspace admin | The Dad Club",robots:{index:false,follow:false}};
const box="rounded-3xl border border-[#173A2C]/15 bg-[#FBF8F0] p-5 space-y-3";
const input="rounded-lg border border-[#173A2C]/35 bg-white p-2.5";
const button="rounded-full bg-[#173A2C] px-4 py-2 font-bold text-white";
const titles=["The Beginning","Getting Ready","Finding Your Feet","One Year In","The Next Chapter"];

async function AdminContent({searchParams}:{searchParams:Promise<{state?:string}>}){
  const {database}=await requireAdmin();
  const {state}=await searchParams;
  const [profiles,sessions,sheets]=await Promise.all([
    database.from("facilitator_profiles").select("user_id,display_name,legal_name,payment_email,active,cleared_to_deliver,payment_setup_complete,facilitator_assignments(session_id)").order("display_name"),
    database.from("program_sessions").select("id,session_number,starts_at,venue_name").eq("status","published").gte("ends_at",new Date().toISOString()).order("starts_at").limit(100),
    database.from("facilitator_timesheets").select("id,facilitator_id,status,facilitator_time_entries(work_date,category,minutes,note)").in("status",["submitted","approved"]).order("changed_at").limit(100),
  ]);
  if(profiles.error||sessions.error||sheets.error) throw new Error("Could not load facilitator records.");
  return <main className="mx-auto max-w-6xl space-y-5 px-5 py-10 text-[#173A2C]">
    <h1 className="text-4xl font-black tracking-tight">Facilitator workspace</h1>
    {state==="saved"&&<p role="status">Changes saved.</p>}{state==="invalid"&&<p role="alert">Couldn’t save. Check the details and current status.</p>}
    <section className={box}><h2 className="text-2xl font-black">Enable an account</h2><p>Create the sign-in in Supabase Auth first, then copy its user ID here.</p>
      <form action={manageFacilitators} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">Auth user ID<input className={input} name="id" required maxLength={36}/></label>
        <label className="grid gap-1">Display name<input className={input} name="name" required maxLength={100}/></label>
        <button className={button} name="action" value="enable">Enable facilitator</button>
      </form>
    </section>
    <h2 className="text-2xl font-black">Facilitators and assignments</h2>
    {profiles.data.map(p=><section key={p.user_id} className={box}>
      <h3 className="text-xl font-black">{p.display_name}</h3>
      {(p.legal_name||p.payment_email)&&<p>{p.legal_name} · {p.payment_email}</p>}
      <form action={manageFacilitators} className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="id" value={p.user_id}/>
        <label><input type="checkbox" name="active" defaultChecked={p.active}/> Active account</label>
        <label><input type="checkbox" name="cleared" defaultChecked={p.cleared_to_deliver}/> Signed off to deliver</label>
        <label><input type="checkbox" name="payment" defaultChecked={p.payment_setup_complete}/> Payment setup complete</label>
        <button className={button} name="action" value="save">Save access</button>
      </form>
      {p.facilitator_assignments.map(a=>{
        const d=sessions.data.find(s=>s.id===a.session_id);
        if(!d)return null;
        return <form key={a.session_id} action={manageFacilitators} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="id" value={p.user_id}/><input type="hidden" name="session" value={a.session_id}/>
          <span>{titles[d.session_number-1]} · {displaySessionDate(d.starts_at)}</span>
          <button name="action" value="unassign" className="underline">Remove assignment</button>
        </form>;
      })}
      {!!sessions.data.length&&<form action={manageFacilitators} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={p.user_id}/>
        <label className="grid gap-1">Upcoming session<select className={input} name="session" required>
          <option value="">Choose a session</option>{sessions.data.filter(d=>!p.facilitator_assignments.some(a=>a.session_id===d.id)).map(d=><option key={d.id} value={d.id}>{titles[d.session_number-1]} · {displaySessionDate(d.starts_at)} · {d.venue_name}</option>)}
        </select></label>
        <button className={button} name="action" value="assign">Assign session</button>
      </form>}
    </section>)}
    <h2 className="text-2xl font-black">Timesheets to review or pay</h2>
    {!sheets.data.length&&<p>No timesheets waiting.</p>}
    {sheets.data.map(s=><section className={box} key={s.id}>
      <h3 className="text-xl font-black">{profiles.data.find(p=>p.user_id===s.facilitator_id)?.display_name} · {duration(s.facilitator_time_entries.reduce((n,e)=>n+e.minutes,0))} · {s.status}</h3>
      <ul className="space-y-1">{s.facilitator_time_entries.map((e,i)=><li key={i}>{e.work_date} · {workLabels[e.category]} · {duration(e.minutes)}{e.note&&` · ${e.note}`}</li>)}</ul>
      <form action={manageFacilitators} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="id" value={s.id}/>
        <label className="grid gap-1">Review note (required if returning)<input className={input} name="note" maxLength={500}/></label>
        {s.status==="submitted"?<><button className={button} name="action" value="approved">Approve</button><button className={button} name="action" value="returned">Return</button></>:<button className={button} name="action" value="paid">Mark as paid</button>}
      </form>
    </section>)}
  </main>;
}
export default function Page(props:{searchParams:Promise<{state?:string}>}){
  return <Suspense fallback={<p className="p-6">Loading facilitator workspace…</p>}><AdminContent {...props}/></Suspense>;
}
