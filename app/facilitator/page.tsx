import { Suspense } from "react";
import Link from "next/link";
import { loadTraining } from "../../lib/trainingServer";
import { displaySessionDate } from "../../lib/programSessions";
import { duration, requireFacilitator, workLabels } from "../../lib/facilitatorPortal";
import { facilitatorSignOut, saveTime, updatePaymentProfile } from "./actions";

export const metadata = { title: "Facilitator workspace | The Dad Club", robots: { index: false, follow: false } };
const tabs = [["overview","Overview"],["sessions","My sessions"],["training","Training"],["resources","Resources"],["timesheets","Timesheets"],["profile","My profile"]] as const;
const titles = ["The Beginning","Getting Ready","Finding Your Feet","One Year In","The Next Chapter"];
const sections = [["Set the tone",20],["Know the five sessions",35],["Listen and share airtime",25],["Explain activities and adapt examples",25],["Boundaries, safeguarding and referral",30],["Run the night",15],["Prepare and record",30]] as const;
const card = "rounded-3xl border border-[#173A2C]/15 bg-[#FBF8F0] p-6";
const button = "inline-block rounded-full bg-[#173A2C] px-5 py-2.5 font-bold text-white";
const input = "w-full rounded-lg border border-[#173A2C]/35 bg-white p-2.5";
const programPath = "https://thedadclub.sharepoint.com/sites/TheDadClubHQ/Shared%20Documents/01%20%E2%80%94%20Program%20Development";
const sharepoint = (...parts: string[]) => programPath + "/" + parts.map(encodeURIComponent).join("/");
type Delivery = { id:string; session_number:number; starts_at:string; ends_at:string; venue_name:string; venue_address:string; status:string };
type Sheet = { id:string; status:string; review_note:string; facilitator_time_entries:{id:string;work_date:string;category:string;minutes:number;note:string}[] };
type Params = Promise<{ view?:string; state?:string }>;

async function Workspace({ searchParams }: {searchParams: Params}) {
  const { user, profile, database } = await requireFacilitator();
  const { view: rawView, state } = await searchParams;
  const view = tabs.some(([key]) => key === rawView) ? rawView : "overview";
  let deliveries: Delivery[] = [];
  if (profile.cleared_to_deliver && (view === "overview" || view === "sessions" || view === "timesheets")) {
    const assigned = await database.from("facilitator_assignments").select("session_id").eq("facilitator_id",user.id);
    if (assigned.error) throw new Error("Could not load your sessions.");
    if (assigned.data.length) {
      const result = await database.from("program_sessions").select("id,session_number,starts_at,ends_at,venue_name,venue_address,status")
        .in("id",assigned.data.map(row=>row.session_id)).in("status",["published","cancelled"]).order("starts_at");
      if (result.error) throw new Error("Could not load your sessions.");
      deliveries = result.data;
    }
  }
  const polls = view === "sessions" && deliveries.length
    ? await database.from("session_polls").select("session_id,room,scheduled_room,question_key").in("session_id",deliveries.map(d=>d.id)) : null;
  if(polls?.error) throw new Error("Could not load room assignments.");
  const next = deliveries.find(d=>d.status==="published" && Date.parse(d.ends_at)>Date.now());
  let sheets: Sheet[] = [];
  if(view==="timesheets"){
    const result = await database.from("facilitator_timesheets")
      .select("id,status,review_note,facilitator_time_entries(id,work_date,category,minutes,note)")
      .eq("facilitator_id",user.id).order("changed_at",{ascending:false}).limit(25);
    if(result.error) throw new Error("Could not load your timesheets.");
    sheets=result.data;
  }
  const editable = sheets.find(s=>s.status==="draft"||s.status==="returned");
  const training = view==="training" ? await loadTraining(database,user.id) : null;
  const awaiting = sheets.some(s=>s.status==="submitted");

  return <div className="min-h-screen bg-[#F4F0E5] text-[#173A2C] lg:grid lg:grid-cols-[240px_1fr]">
    <aside className="bg-[#173A2C] p-6 text-[#F4F0E5]">
      <Link href="/facilitator" className="text-2xl font-black tracking-tight">THE DAD CLUB <span className="text-[#e29a70]">→</span></Link>
      <p>Facilitator area</p>
      <nav aria-label="Facilitator sections" className="mt-5 flex flex-wrap gap-1 lg:grid">
        {tabs.map(([id,label])=><Link key={id} href={id==="overview"?"/facilitator":`?view=${id}`} aria-current={id===view?"page":undefined} className={`rounded-lg px-3 py-2 font-semibold ${id===view?"bg-white/20":"hover:bg-white/10"}`}>{label}</Link>)}
      </nav>
      <div className="mt-6 space-y-3">
        <Link href="/" className="inline-block underline underline-offset-4">Back to The Dad Club website</Link>
        <form action={facilitatorSignOut}><button className="underline underline-offset-4">Sign out</button></form>
      </div>
    </aside>
    <main className="mx-auto w-full max-w-6xl space-y-5 px-5 py-10 md:px-12">
      <p className="text-sm font-bold uppercase tracking-[.14em] text-[#8c411d]">Facilitator workspace</p>
      <h1 className="text-5xl font-black tracking-[-.055em] md:text-6xl">{view==="overview"?`Welcome, ${profile.display_name}.`:tabs.find(([id])=>id===view)?.[1]}</h1>
      {state==="saved"&&<p role="status" className={card}>Changes saved.</p>}
      {state==="invalid"&&<p role="alert" className={card}>Couldn’t save. Check the details and your current timesheet status.</p>}
      {view==="overview"&&<>
        <section className="rounded-3xl bg-[#173A2C] p-7 text-[#F4F0E5]"><p className="font-bold text-[#ffc6a5]">NEXT DELIVERY</p>
          {next?<><h2 className="mt-2 text-3xl font-black">{titles[next.session_number-1]}</h2><p>{displaySessionDate(next.starts_at)} · {next.venue_name}</p><Link className="mt-3 inline-block rounded-full bg-[#F4F0E5] px-5 py-2 font-bold text-[#173A2C]" href="?view=sessions">Open my sessions</Link></>:
          <p className="mt-2">{profile.cleared_to_deliver?"No upcoming assignments yet.":"Your sessions will appear after sign-off and assignment."}</p>}
        </section>
        <div className="grid gap-4 md:grid-cols-2"><section className={card}><h2 className="text-2xl font-black">Training</h2><p className="my-2">See the training pathway and your sign-off status.</p><Link className={button} href="/facilitator/training" prefetch={false}>Open training</Link></section>
        <section className={card}><h2 className="text-2xl font-black">Hours and pay</h2><p className="my-2">Log paid training, preparation and delivery.</p><Link className={button} href="?view=timesheets">Open timesheets</Link></section></div>
      </>}
      {view==="sessions"&&<>
        {!deliveries.length&&<p>{profile.cleared_to_deliver?"You don’t have any published assignments yet.":"Session access opens after you’re signed off."}</p>}
        {deliveries.map(d=>{
          const matches=polls?.data.filter(p=>p.session_id===d.id && p.question_key === ["starting-point-v1","getting-ready-v1","finding-your-feet-v1","one-year-in-v1","the-next-chapter-v1"][d.session_number-1]);
          const poll=matches?.[0],room=poll?.room??poll?.scheduled_room;
          const title=titles[d.session_number-1], folder=`Session 0${d.session_number} — ${title}`;
          return <article key={d.id} className={card}><h2 className="text-2xl font-black">{title}</h2><p>{displaySessionDate(d.starts_at)} · {d.venue_name}</p><p>{d.venue_address}</p>
            {d.status==="cancelled"?<p className="font-bold">Cancelled</p>:<>
            <p className="mt-2 font-bold">{room?`Poll room ${room}`:"Poll room not assigned yet"}</p>
            {room&&<a className="underline font-semibold" href={sharepoint(folder,"01 — Presentation",`Dad_Club_${title.replaceAll(" ","_")}_V2_Room_${room}.pptx`)}>Open Room {room} PowerPoint</a>}
            <details className="mt-4"><summary className="cursor-pointer font-bold">Prepare</summary><p>Open your room deck and session guide. Check the venue, laptop, projector and internet.</p></details>
            <details className="mt-2"><summary className="cursor-pointer font-bold">On the night</summary><p>Voting opens at the scheduled start. Use slide 4 to close voting and show results, then return to PowerPoint. If results aren’t available, continue with slide 5.</p><p>Sign in to the facilitator area in the browser before presenting. Contact the Dad Club admin to record attendance.</p></details>
            <details className="mt-2"><summary className="cursor-pointer font-bold">After the session</summary><Link className="underline" href="?view=timesheets">Log delivery time</Link></details>
            </>}
          </article>;
        })}
      </>}
      {view==="training"&&<section className={card}><p className="mb-3 font-bold">{profile.cleared_to_deliver?"Signed off for delivery":"Trainer sign-off pending"}</p><p className="mb-4">Plan for three paid hours and use a laptop. Your progress and answers are saved to your facilitator account.</p>
        {training?.review&&<div className="my-3 rounded-xl bg-[#E8EBDD] p-3">
          <p className="font-bold">{training.review.status==="awaiting_review"?"Recording awaiting review":training.review.status==="rerecord"?"Another recording requested":"Recording approved"}</p>
          {training.review.feedback&&<p className="whitespace-pre-wrap break-words">{training.review.feedback}</p>}
        </div>}<Link className={button} href="/facilitator/training" prefetch={false}>Start or resume training</Link><ol className="mt-3 divide-y divide-[#173A2C]/15">{sections.map(([name,mins])=><li key={name} className="flex justify-between gap-3 py-3"><span>{name}</span><span className="shrink-0">{mins} min</span></li>)}</ol></section>}
      {view==="resources"&&<section className={card}><h2 className="text-2xl font-black">Delivery resources</h2><p className="my-2">Use your Dad Club SharePoint access to open the approved guides.</p><ul className="space-y-2">{titles.map((title,i)=><li key={title}><a className="underline" href={sharepoint(`Session 0${i+1} — ${title}`,"02 — Facilitator Guides")}>{title} · facilitator guides</a></li>)}</ul></section>}
      {view==="profile"&&<section className={card}><h2 className="text-2xl font-black">Payment setup</h2><p className="my-3">{profile.payment_setup_complete?"Setup complete":"Setup not yet confirmed"}. Bank and tax details are handled separately.</p>
        <form action={updatePaymentProfile} className="grid max-w-lg gap-3">
          <label>Legal name<input className={input} name="legal_name" maxLength={150} defaultValue={profile.legal_name??""} required /></label>
          <label>Payment contact email<input className={input} type="email" name="payment_email" maxLength={254} defaultValue={profile.payment_email??""} required /></label>
          <button className={`${button} justify-self-start`}>Save details</button>
        </form></section>}
      {view==="timesheets"&&<>
        <section className={card}><h2 className="text-2xl font-black">Current timesheet</h2>
          {editable?.status==="returned"&&<p className="my-3">Returned for changes: {editable.review_note}</p>}
          {editable?.facilitator_time_entries.map(e=><div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#173A2C]/15 py-2">
            <span>{e.work_date} · {workLabels[e.category]} · {duration(e.minutes)}{e.note&&` · ${e.note}`}</span>
            <form action={saveTime}><input name="id" value={e.id} type="hidden"/><button className="underline" name="action" value="remove">Remove</button></form></div>)}
          {awaiting?<p className="my-3">Your timesheet is awaiting review. You can add more time once it’s reviewed.</p>:<>
            <form action={saveTime} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label>Work date<input className={input} name="date" type="date" required/></label>
              <label>Work type<select className={input} name="category"><option value="training">Paid training</option>{profile.cleared_to_deliver&&<><option value="preparation">Session preparation</option><option value="delivery">Session delivery</option></>}</select></label>
              <label>Minutes worked<input className={input} name="minutes" type="number" min={1} max={1440} step={1} required/></label>
              <label>Assigned session, if applicable<select className={input} name="session"><option value="">No session</option>{deliveries.map(d=><option key={d.id} value={d.id}>{titles[d.session_number-1]} · {displaySessionDate(d.starts_at)}</option>)}</select></label>
              <label className="sm:col-span-2">Note (optional)<input className={input} name="note" maxLength={150} placeholder="Work completed, without participant details"/></label>
              <button className={`${button} justify-self-start`} name="action" value="add">Add time entry</button>
            </form>
            {!!editable?.facilitator_time_entries.length&&<form className="mt-4" action={saveTime}><input name="id" type="hidden" value={editable.id}/><p className="mb-2 font-bold">Total: {duration(editable.facilitator_time_entries.reduce((n,e)=>n+e.minutes,0))}</p><button className={button} name="action" value="submit">Submit for review</button></form>}
          </>}
        </section>
        <section className={card}><h2 className="text-2xl font-black">Submitted hours</h2>{sheets.filter(s=>s!==editable).map(s=><details key={s.id} className="mt-3"><summary className="cursor-pointer font-semibold capitalize">{s.status} · {duration(s.facilitator_time_entries.reduce((n,e)=>n+e.minutes,0))}</summary><ul className="mt-2 space-y-1">{s.facilitator_time_entries.map(e=><li key={e.id}>{e.work_date} · {workLabels[e.category]} · {duration(e.minutes)}</li>)}</ul>{s.review_note&&<p>{s.review_note}</p>}</details>)}</section>
      </>}
    </main>
  </div>;
}

export default function Page({ searchParams }: {searchParams:Params}) {
  return <Suspense fallback={<p className="p-6">Loading facilitator workspace…</p>}><Workspace searchParams={searchParams}/></Suspense>;
}
