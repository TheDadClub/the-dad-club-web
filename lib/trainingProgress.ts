import manifest from "../facilitator-course/manifest.json";

export const { units, sections } = manifest;
export const courseVersion = 2;
type Responses = Record<string, {value: string | number; answeredAt: string}>;
export const emptyState = {
  version: courseVersion,
  legacyResponses: {} as Responses,
  started: false, active: 0, positions: {} as Record<number, number>,
  completed: {} as Record<number, boolean>,
  responses: {} as Responses,
  readDone: {} as Record<string, boolean>,
};
export type TrainingState = typeof emptyState;

// V1 IDs included screen indexes. Only matches generated from identical
// assessment prompts/context and choice order are eligible for carry-over.
export function upgradeTrainingState(saved: unknown): TrainingState {
  if (!saved || typeof saved !== "object" || !("started" in saved)) return structuredClone(emptyState);
  const old = saved as Omit<TrainingState,"version"|"legacyResponses"> & {version?:number};
  if(old.version === courseVersion) return old as TrainingState;
  const now = structuredClone(emptyState);
  now.started=old.started;
  now.active=old.active;
  now.completed={...old.completed};
  now.legacyResponses={...old.responses};
  units.forEach((section,i)=>{
    for(const step of section){
      if(step.legacyId && old.responses[step.legacyId]) {
        now.responses[step.id]=old.responses[step.legacyId];
        delete now.legacyResponses[step.legacyId];
      }
      if(step.type==="reading"&&step.legacyIndex!==null&&old.readDone[`${i}:${step.legacyIndex}`]) now.readDone[step.id]=true;
    }
    if(now.completed[i]) {
      now.positions[i]=section.length;
      return;
    }
    if(!(i in old.positions) && i!==old.active)return;
    const oldPosition=old.positions[i]??0;
    const mapped=section.findIndex(s=>s.legacyIndex===oldPosition);
    const firstNew=section.findIndex(s=>s.legacyIndex===null||
      (s.legacyIndex<oldPosition&&(s.written||s.options)&&!now.responses[s.id]));
    now.positions[i]=mapped<0?Math.max(0,firstNew):firstNew<0?mapped:Math.min(mapped,firstNew);
  });
  return now;
}

export function applyTrainingCommand(state: TrainingState, command: Record<string, unknown>) {
  const next = structuredClone(state);
  const i = state.active, at = state.positions[i] ?? 0, step = units[i]?.[at];
  switch (command.type) {
    case "section": {
      const n = command.index;
      if (typeof n !== "number" || !Number.isInteger(n) || !units[n]
        || (!state.started && n !== 0) || (n !== 0 && !state.completed[n-1])) return null;
      next.started = true;
      next.active = n;
      return next;
    }
    case "back":
      if (!state.started || at <= 0 || !step) return null;
      next.positions[i] = at-1;
      return next;
    case "revisit":
      if (!state.started || !state.completed[i]) return null;
      next.positions[i] = 0;
      return next;
    case "answer": {
      if (!state.started || !step || step.id !== command.screen) return null;
      const v = command.value;
      if (!(step.written ? typeof v === "string" && v.trim().length > 0 && v.length <= 2000
        : !!step.options && typeof v === "number" && Number.isInteger(v) && v >= 0 && v < step.options.length)) return null;
      if (!next.responses[step.id]) next.responses[step.id] = { value: typeof v === "string" ? v.trim() : v as number, answeredAt: new Date().toISOString() };
      return next;
    }
    case "advance":
      if (!state.started || !step || step.id !== command.screen) return null;
      if(step.checklist && !next.readDone[step.id] && command.checked!==step.checklist) return null;
      if(step.written && !next.responses[step.id] && !["written","fish","check"].includes(step.type)) {
        const reply=command.value;
        if(typeof reply!=="string"||!reply.trim()||reply.length>2000)return null;
        next.responses[step.id]={value:reply.trim(),answeredAt:new Date().toISOString()};
      }
      if ((step.options || step.written) && !next.responses[step.id]) return null;
      if (step.type === "reading") next.readDone[step.id] = true;
      next.positions[i] = at+1;
      if (at+1 === units[i].length) next.completed[i] = true;
      return next;
    default:
      return null;
  }
}
