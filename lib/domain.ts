export const roles = ["HR", "业务面试官", "部门负责人"];
export const labels = ["初面", "复面", "终面"];
export type Profile = {
  name: string;
  phone: string;
  email: string;
  school: string;
  education: string;
  years: string;
  company: string;
  title: string;
};
export type SkillNote = {name:string;detail:string;quote:string}
export type Job = { skillNotes?:SkillNote[]; criteria?:string[]; title: string; jd: string; standard?: string; topics?:string[]; required?:{ask:string;group:string;axis?:string}[] };
export type Point = {
  name: string;
  ask: string;
  tip: string;
  source: string;
  group: string;
  axis?:string; slot?:number; criterion?:boolean; fixed?:boolean;
  priority?: number;
  why?: string;
};
export type Question = { p: number; q: string };
export type Progress = "pending" | "answered" | "follow";
export type Round = {
  notes: string;
  opinion: string;
  done: boolean;
  handoff: Question[];
  marks: Record<number, Progress>;
  edits: Record<number, string>;
  sources?: { text: string }[];
};
export type InterviewRecord={
 id:string;name:string;kind:"实时转录"|"面试转录"|"AI 摘要"|"会议笔记";body:string;duration?:number;version:number;manual?:number[]
}
export type Session = {
 localStandards?:string;
 records?:InterviewRecord[];selectedRecord?:string;
  liveSummary?:string; prepareMs?:number;
  overview?:import("./preparation/overview").Overview;
  answers?:string[];
  memo?:string;
  points:Point[];
  mode:string;
  focus?:string;
  imported?:string;
  review?:import("./review/evidence").Review;
  job?:Job;
  direct?:boolean;
  revision?:number;
  basedOn?:number[];
};
export type Entry = {
  invitationId?:string;
  task?:boolean
  created?:number
  contextText?:string
  sessions?:Session[];
  current?:number;
  id: string;
  name: string;
  profile: Profile;
  job: Job & { points: Point[] };
  resume: string;
  rounds: Round[];
  mode: string;
  review?: import("./review/evidence").Review;
};
export type Example={id:string;role:string;dimension:string;content:string}
export type Data = {
  examples?:Example[]
  style?:"简洁"|"详实"
  apps: Entry[];
  jobs: Job[];
  role: number;
  calls: number;
  since: number;
};
export function empty(): Round {
  return {
    notes: "",
    opinion: "",
    done: false,
    handoff: [],
    marks: {},
    edits: {},
  };
}
export function seed(): Data {
  return { role: 0, calls: 0, since: 0, jobs: [], apps: [] };
}
export function upgrade(d: Data) {
  d.apps = d.apps.filter((a) => a.id !== "demo");
  for (const a of d.apps) {
    a.profile ??= {
      name: a.name,
      phone: "",
      email: "",
      school: "",
      education: "",
      years: "",
      company: "",
      title: a.job.title,
    };
    a.current ??= 0
    a.sessions ??= labels.map((_,i)=>i===0?{points:a.job.points,mode:a.mode,review:a.review,imported:a.rounds[0]?.opinion||""}:{points:[],mode:"",imported:a.rounds[i]?.opinion||""})
    for (const r of a.rounds) {
      if (!r.marks) {
        r.marks = {};
        r.edits = {};
        for (const f of (
          r as Round & {
            facts?: { p: number; confirmed: boolean; keep: boolean }[];
          }
        ).facts || [])
          r.marks[f.p] = f.confirmed && !f.keep ? "answered" : "follow";
      }
    }
  }
  return d;
}
export function visible(data: Data) {
  const d = structuredClone(data);
  for (const a of d.apps) {
    const submitted = a.rounds[d.role].done;
    a.rounds = a.rounds.map((r, i) => {
      if (i > d.role || (i < d.role && !r.done)) return empty();
      const hide = i < d.role && !submitted;
      return {
        done: r.done,
        handoff: r.handoff,
        marks: r.marks,
        edits: hide ? {} : r.edits,
        opinion: hide ? "" : r.opinion,
        notes: hide
          ? ""
          : [r.notes, ...(r.sources || []).map((s) => s.text)]
              .filter(Boolean)
              .join("\n"),
      };
    });
  }
  return d;
}
export function checklist(a: Entry, i: number) {
  const prev = a.rounds[i - 1]?.handoff || [];
  const points = a.job.points;
  const order = [
    ...prev.map((x) => x.p),
    ...points.map((_, p) => p).filter((p) => !prev.some((x) => x.p === p)),
  ];
  return order.map((p) => {
    const pt = points[p],
      incoming = prev.find((x) => x.p === p);
    let state: Progress = "pending";
    for (let j = i; j >= 0; j--) {
      if (a.rounds[j].marks[p]) {
        state = a.rounds[j].marks[p];
        break;
      }
    }
    return {
      p,
      pt,
      q: incoming?.q || pt.ask,
      state: incoming && !a.rounds[i].marks[p] ? ("pending" as const) : state,
      incoming: !!incoming,
    };
  });
}
export function forNext(a: Entry, i: number) {
  return checklist(a, i)
    .filter((x) => x.state !== "answered")
    .sort((x, y) => Number(y.state === "follow") - Number(x.state === "follow"))
    .slice(0, 3)
    .map(({ p, q }) => ({ p, q: a.rounds[i].edits[p]?.trim() || q }));
}
