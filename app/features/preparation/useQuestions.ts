import { useMemo, useState, useEffect } from "react"
import { localOverview, resolveExperience } from "../../../lib/preparation/overview"
import { redact } from "../../../lib/materials/resume"
import { orderCore } from "../../../lib/live/coverage"
import { dimension } from "../../../lib/preparation/planning"
import { Entry } from "../../../lib/domain"

type Input = {
  app: Entry
  index: number
  direct?: boolean
  points: Entry["job"]["points"]
  expand: (v: boolean) => void
  writing: number[]
  swap: number[]
  swapQuestions: (v: number[]) => void
  answers: string[]
  stage: number
}
export function useQuestions({
  app,
  index,
  direct,
  points,
  expand,
  writing,
  swap,
  swapQuestions,
  answers,
  stage,
}: Input) {
  const [alternates, alternate] = useState<number[]>([])
  const wording = points.map((pt, i) =>
    alternates.includes(i)
      ? { ...pt, ask: "换一段经历谈谈「" + pt.name + "」。当时有哪些限制，你做了什么，结果如何？" }
      : pt,
  )
  const sequence = orderCore(points).map((i) => ({ pt: wording[i], i }))
  if (stage < 4 && swap.length) sequence.sort((a, b) => swap.indexOf(a.i) - swap.indexOf(b.i))
  const fixedCount = points.filter((p) => p.fixed).length
  const shown = Math.min(points.length, Math.max(6, fixedCount))
  const hiddenCount = sequence.slice(shown).filter(({ i }) => !answers[i] && !writing.includes(i)).length
  function replaceQuestion(index: number) {
    const order = sequence.map((x) => x.i)
    const old = order[index]
    const replacement = order.findIndex(
      (i, k) =>
        k >= shown && dimension(points[i]) === dimension(points[old]) && !answers[i] && !writing.includes(i),
    )
    if (replacement === -1) {
      alternate((a) => (a.includes(old) ? a.filter((i) => i !== old) : [...a, old]))
      return
    }
    order[index] = order[replacement]
    order.splice(replacement, 1)
    order.push(old)
    swapQuestions(order)
  }

  const savedBrief = app.sessions?.[index].overview
  const brief = useMemo(() => {
    if (stage !== 2 || direct) return
    const raw = redact(app.resume, app.profile)
    if (!savedBrief) return localOverview(raw, app.job.jd, points)
    return { ...savedBrief, experience: resolveExperience(raw, points, savedBrief.experience) }
  }, [stage, direct, savedBrief, app.resume, app.profile, app.job.jd, points])
  const history = brief?.experience || []
  const [moreHistory, showHistory] = useState(false)
  const [destination, seek] = useState<{ i: number }>()
  const questionNo = (i: number) => "Q" + String(sequence.findIndex((x) => x.i === i) + 1).padStart(2, "0")
  function showQuestion(i: number) {
    if (!points[i]) return
    if (sequence.findIndex((x) => x.i === i) >= shown) expand(true)
    seek({ i })
  }
  useEffect(() => {
    if (!destination) return
    const el = document.getElementById("prep-question-" + destination.i)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: "center", behavior: "smooth" })
  }, [destination])
  const major = app.resume.match(/(?:所学专业|专业名称|专业)\s*[:：]\s*([^,，。;；|｜\s]{2,22})/)?.[1]
  const meta = [
    app.profile.years && app.profile.years + "经验",
    app.profile.school,
    app.profile.education,
    major,
  ].filter(Boolean)
  return {
    alternates,
    alternate,
    wording,
    sequence,
    shown,
    hiddenCount,
    replaceQuestion,
    brief,
    history,
    moreHistory,
    showHistory,
    questionNo,
    showQuestion,
    meta,
  }
}
