import type { Job, SkillNote } from "../domain"
import { jobTerms, splitNames } from "./axes"

export function selectedSkills(job: Job) {
  const saved = job.criteria?.[0] ?? job.topics?.join("，")
  return saved === undefined ? jobTerms(job.jd).slice(0, 5) : splitNames(saved)
}

export function withSkills(job: Job, names: string[], notes = job.skillNotes || []): Job {
  const chosen = splitNames(names.join("，"))
  const old = selectedSkills(job)
  const required = job.required?.map((q) => {
    if (q.group !== "专业能力" || !q.axis || chosen.includes(q.axis)) return q
    const index = old.indexOf(q.axis)
    const renamed = chosen.length === old.length && index >= 0 && !old.includes(chosen[index])
    return { ...q, axis: renamed ? chosen[index] : "" }
  })
  return {
    ...job,
    required,
    topics: chosen,
    criteria: [chosen.join("，"), ...(job.criteria || []).slice(1)],
    skillNotes: notes.filter((n) => chosen.includes(n.name)),
  }
}

export function skillLength(name: string) {
  return /[a-z]/i.test(name) ? 32 : 12
}

export function recommendations(jd: string, suggestions: SkillNote[]) {
  const result: SkillNote[] = []
  for (const { name, detail, quote } of suggestions) {
    if (
      !name ||
      name.length > skillLength(name) ||
      /[，,、；;\n]/.test(name) ||
      result.some((s) => s.name.toLowerCase() === name.toLowerCase())
    )
      continue
    if (quote.length < 4 || !jd.includes(quote)) continue
    result.push({ name, detail, quote })
    if (result.length === 5) break
  }
  return result
}

// Older templates can still contain a locally archived evaluation. Never copy it into a new interview.
export function interviewJob(job: Job): Job {
  const { title, jd, required, topics, skillNotes, criteria } = job
  return { title, jd, required, topics, skillNotes, criteria: criteria?.slice(0, 1) }
}

export function savedTemplate(job: Job, previous?: Job): Job {
  const current = interviewJob(job)
  return previous?.standard === undefined ? current : { ...current, standard: previous.standard }
}
