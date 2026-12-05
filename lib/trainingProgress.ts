import manifest from "../facilitator-course/manifest.json";

export const { units, sections } = manifest;
export const emptyState = {
  started: false, active: 0, positions: {} as Record<number, number>,
  completed: {} as Record<number, boolean>,
  responses: {} as Record<string, {value: string | number; answeredAt: string}>,
  readDone: {} as Record<string, boolean>,
};
export type TrainingState = typeof emptyState;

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
      if (!(step.type === "written" ? typeof v === "string" && v.trim().length > 0 && v.length <= 2000
        : !!step.options && typeof v === "number" && Number.isInteger(v) && v >= 0 && v < step.options.length)) return null;
      if (!next.responses[step.id]) next.responses[step.id] = { value: typeof v === "string" ? v.trim() : v as number, answeredAt: new Date().toISOString() };
      return next;
    }
    case "advance":
      if (!state.started || !step || step.id !== command.screen) return null;
      if (["check","fish","written"].includes(step.type) && !next.responses[step.id]) return null;
      if (step.type === "reading") next.readDone[`${i}:${at}`] = true;
      next.positions[i] = at+1;
      if (at+1 === units[i].length) next.completed[i] = true;
      return next;
    default:
      return null;
  }
}
