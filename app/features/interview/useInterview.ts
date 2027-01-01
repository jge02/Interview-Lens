import { promptUser } from "../../shared/prompt"
import { useMemo, useState, useEffect, useEffectEvent, useRef, MutableRefObject } from "react"
import { useIndicator } from "../../shared/motion"
import { recordsFor, analysisInput, reportSource } from "../../../lib/materials/records"
import type { InterviewRecord } from "../../../lib/domain"
import { body, complete, refresh, sections } from "../../../lib/review/feedback"
import { historyGaps } from "../../../lib/review/perspective"
import { audit } from "../../../lib/providers/assistant"
import { Entry, labels } from "../../../lib/domain"
import { Review, Finding, split } from "../../../lib/review/evidence"
import { useQuestions } from "../preparation/useQuestions"
type Props = {
  standards?: string
  style?: "简洁" | "详实"
  returnTo: number
  returned: () => void
  locked: boolean
  active: boolean
  app: Entry
  ai: boolean
  initialAI: boolean
  guard: MutableRefObject<null | (() => Promise<boolean>)>
  send: (op: string, args: object) => Promise<{ data: { apps: Entry[] } } | undefined>
}
export function useInterview({
  app,
  ai,
  initialAI,
  standards,
  style,
  guard,
  send,
  locked,
  active,
  returnTo,
  returned,
}: Props) {
  const visible = useRef(active)
  visible.current = active
  const index = app.current || 0
  const prepareMs = app.sessions?.[index].prepareMs
  const direct = app.sessions?.[index].direct
  const points = app.job.points

  const draftKey = "lens-task-" + app.id + "-" + index
  const [extra, expand] = useState(false)
  const [writing, writeAt] = useState<number[]>([])
  const [memo, setMemo] = useState(app.sessions?.[index].memo || "")
  const [swap, swapQuestions] = useState<number[]>([])
  const [restored, setRestored] = useState(false)
  const [undo, setUndo] = useState<Review>()
  const [review, setReview] = useState<Review>(
    app.review || {
      items: [],
      text: "",
      confirmed: false,
      mode: "",
      feedback: "",
    },
  )
  const [material, setMaterial] = useState(review.material ?? review.text),
    [answers, setAnswers] = useState<string[]>(app.sessions?.[index].answers || points.map(() => "")),
    [sync, syncNote] = useState(""),
    useAI = ai && initialAI,
    [busy, setBusy] = useState(false),
    [msg, setMessage] = useState(""),
    [dirty, setDirty] = useState(false),
    [edited, setEdited] = useState(!!review.custom?.some(Boolean) || (!review.sections && !!review.feedback))
  const [recording, setRecording] = useState(false)
  const session = app.sessions![index]
  const list = useMemo(() => recordsFor(session), [session])
  const source = list.find((r) => r.id === reportSource(session))
  const [liveDraft] = useState(() => {
    const key = "lens-live-" + app.id + "-" + index
    try {
      return !!(localStorage.getItem(key) || sessionStorage.getItem(key))
    } catch {
      return false
    }
  })
  const [showRecord, viewRecord] = useState(!liveDraft && (!!direct || !!list.length))
  const text = review.text
  const notes = !!review.notes
  const [stage, setStage] = useState(
    liveDraft
      ? 3
      : review.items.length
        ? 4
        : direct || session.records?.some((r) => r.kind === "实时转录")
          ? 3
          : 2,
  )
  const stageRef = useIndicator(stage)
  async function store(records: InterviewRecord[], selectedRecord: string) {
    if (busy || locked) return false
    setBusy(true)
    try {
      const b = await send("records", { id: app.id, records, selectedRecord })
      return !!b
    } finally {
      setBusy(false)
    }
  }
  async function finishLive(raw: string, duration: number, manual: number[]) {
    const id = crypto.randomUUID()
    const count = list.filter((r) => r.kind === "实时转录").length
    const ok = await store(
      [
        {
          id,
          kind: "实时转录",
          body: raw,
          manual,
          name: "实时面试转录" + (count ? " " + (count + 1) : ""),
          duration,
          version: 1,
        },
      ],
      id,
    )
    if (ok) {
      setRecording(false)
      viewRecord(true)
      setStage(3)
      setMessage("")
      if (visible.current) window.scrollTo(0, 0)
    }
    return ok
  }
  const noteCount = answers.filter((x) => x.trim()).length + Number(!!memo.trim())
  const noteKey = draftKey + "-answers"
  const noteTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  async function persist(values: string[], memo: string) {
    const b = await send("answers", { id: app.id, answers: values, memo })
    try {
      if (sessionStorage.getItem(noteKey) === JSON.stringify({ values, memo })) {
        if (b) sessionStorage.removeItem(noteKey)
        syncNote(b ? "笔记已保存" : "仅暂存本页 · 请检查连接")
      }
    } catch {
      syncNote(b ? "笔记已保存" : "笔记未保存")
    }
  }
  function editNotes(values: string[], nextMemo = memo) {
    setMemo(nextMemo)
    setAnswers(values)
    try {
      sessionStorage.setItem(noteKey, JSON.stringify({ values, memo: nextMemo }))
    } catch {
      setMessage("本页暂存失败，请等待保存完成")
    }
    syncNote("正在保存…")
    clearTimeout(noteTimer.current)
    noteTimer.current = setTimeout(() => persist(values, nextMemo), 500)
  }
  // Only replay notes when entering the session, never on a keystroke.
  const restoreNotes = useEffectEvent(editNotes)
  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(noteKey)
      if (cached) {
        const rows = JSON.parse(cached)
        if (Array.isArray(rows) && rows.length === points.length) restoreNotes(rows)
        else if (rows.values?.length === points.length) restoreNotes(rows.values, rows.memo || "")
      }
    } catch {}
  }, [noteKey, points.length])
  function go(i: number) {
    if (recording && i !== 3) return
    if (i === 3) setMessage("")
    setStage(i)
    if (visible.current) window.scrollTo(0, 0)
  }
  const valid = notes === !!review.notes && text === review.text,
    items = review.items,
    ready = valid && !!items.length
  useEffect(() => {
    if (!ready && stage === 5) setStage(4)
  }, [ready, stage])
  const stale = !valid && !!review.items.length
  const returnToStage = useEffectEvent(() => {
    go(returnTo === 2 && ready ? 4 : 2)
    returned()
  })
  useEffect(() => {
    if (active && returnTo) returnToStage()
  }, [active, returnTo])
  const [copied, setCopied] = useState("")
  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
    } catch {
      setMessage("剪贴板不可用，可导出文本")
    }
  }
  const lines = split(text, notes, valid ? review.candidateLabel : "", valid ? review.inferred : undefined)
  const analysis = review.analysis
  const [ratingTab, setRatingTab] = useState<number>()
  const scores = review.scores || [0, 0, 0]
  // Revision changes must not reload a draft over ongoing edits.
  const currentRevision = useEffectEvent(() => session.revision || 0)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey)
      if (raw) {
        const d = JSON.parse(raw)
        if (d.revision === currentRevision()) {
          setReview(d.review)
          setMaterial(d.material ?? d.text)
          setStage(d.stage)
          setEdited(d.edited)
          setDirty(true)
          setMessage("已恢复本页草稿")
        }
      }
    } catch {}
    setRestored(true)
  }, [draftKey])
  useEffect(() => {
    if (!restored) return
    try {
      if (!dirty) sessionStorage.removeItem(draftKey)
      else
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({ review, text, material, notes, stage, edited, revision: currentRevision() }),
        )
    } catch {
      setMessage("本机空间不足，请手动保存")
    }
  }, [dirty, restored, text, notes, review, stage, edited, draftKey, material])
  const parts =
    review.sections ||
    (review.feedback
      ? [review.feedback, ...sections(points, review, style).slice(1)]
      : sections(points, review, style))
  function writeParts(values: string[], custom: boolean[], snapshot = true) {
    if (snapshot) setUndo(review)
    setEdited(true)
    setReview({ ...review, sections: values, custom, feedback: body(values), confirmed: false })
    setDirty(true)
    setCopied("")
    setMessage("")
  }
  function editPart(i: number, value: string, snapshot = false) {
    const flags =
      review.custom?.slice() || parts.map((_, n) => n === 0 && !review.sections && !!review.feedback)
    flags[i] = true
    writeParts(
      parts.map((v, n) => (n === i ? value : v)),
      flags,
      snapshot,
    )
  }
  const feedbackChecks = audit(points, review)
  const priorGaps = historyGaps(app.contextText || "")
  const full = complete(app.name + " · " + app.job.title + (app.task ? "" : " · " + labels[index]), review)
  function grade(values: Partial<Review>) {
    const next = { ...review, ...values, confirmed: false }
    setReview(review.sections || !review.feedback ? refresh(points, next, style) : next)
    setUndo(undefined)
    setDirty(true)
    setCopied("")
    setMessage("")
  }
  function change(p: number, values: Partial<Finding>) {
    const next = items.map((x) => (x.p === p ? { ...x, ...values, proofs: undefined, check: undefined } : x))
    grade({ items: next })
    setDirty(true)
    setMessage(edited ? "你已编辑过草稿，请同步核对修改后的判断。" : "")
  }
  async function run(action: string, confirming = false, record?: InterviewRecord) {
    if (busy || locked) return
    const input = record ? analysisInput(record) : { text, notes }
    if (input.text.length > 65000) {
      setMessage("所选材料超过 65000 字，请精简后重试")
      return
    }
    if (
      (action === "analyze" || stale) &&
      review.items.length &&
      (edited || review.confirmed || scores.some(Boolean) || review.rationale?.some(Boolean)) &&
      !(await promptUser({
        title: "重新分析面试？",
        message: "将更新评价依据，保留人工评分、理由、评语及结论。反馈需要重新确认。",
        action: "重新分析",
      }))
    )
      return
    setBusy(true)
    setMessage("")
    try {
      if (sync === "正在保存…") {
        clearTimeout(noteTimer.current)
        await persist(answers, memo)
      }
      const b = await send(action, {
        id: app.id,
        ...input,
        recordId: record?.id,
        recordVersion: record?.version,
        useAI,
        keepManual: true,
        sections:
          ready && (action === "save" || (!review.sections && review.feedback)) ? parts : review.sections,
        custom:
          review.custom ??
          (!review.sections && review.feedback ? [true, false, false, false, false] : undefined),
        confirmed: confirming,
        items,
        scores,
        insufficient: review.insufficient,
        rationale: review.rationale,
        decision: review.decision || "",
        feedback: review.feedback,
      })
      const saved = b?.data.apps.find((a) => a.id === app.id)?.sessions?.[index].review
      if (saved) {
        try {
          sessionStorage.removeItem(noteKey)
        } catch {}
        syncNote("笔记已保存")
        setCopied("")
        setUndo(undefined)
        setReview(saved)
        setMaterial(saved.material ?? saved.text)
        if (action === "analyze") go(4)
        setDirty(false)
        setEdited(action === "save" && edited)
        setMessage(action === "analyze" ? "" : confirming ? "反馈已确认" : "已保存")
      }
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    guard.current = async () =>
      !busy &&
      (!dirty ||
        (await promptUser({
          title: "放弃未保存的修改？",
          message: "离开后将丢失本次未保存的修改。",
          action: "放弃并离开",
          destructive: true,
        })))
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty && !restored) e.preventDefault()
    }
    window.addEventListener("beforeunload", warn)
    return () => {
      guard.current = null
      window.removeEventListener("beforeunload", warn)
    }
  }, [busy, dirty, restored, guard])
  function download() {
    const url = URL.createObjectURL(new Blob([full], { type: "text/plain;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = app.name + "-面试反馈.txt"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const {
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
  } = useQuestions({ app, index, direct, points, expand, writing, swap, swapQuestions, answers, stage })
  return {
    shell: {
      app,
      locked,
      prepareMs,
      points,
      memo,
      review,
      answers,
      sync,
      useAI,
      busy,
      msg,
      dirty,
      recording,
      setRecording,
      session,
      list,
      source,
      showRecord,
      viewRecord,
      stage,
      stageRef,
      store,
      finishLive,
      noteCount,
      go,
      items,
      ready,
      lines,
      run,
      wording,
      sequence,
    },
    briefing: {
      app,
      points,
      priorGaps,
      sequence,
      brief,
      history,
      moreHistory,
      showHistory,
      questionNo,
      showQuestion,
      meta,
    },
    questions: {
      app,
      locked,
      direct,
      points,
      extra,
      expand,
      writing,
      writeAt,
      answers,
      busy,
      list,
      viewRecord,
      stage,
      noteCount,
      editNotes,
      go,
      alternates,
      alternate,
      sequence,
      shown,
      hiddenCount,
      replaceQuestion,
      questionNo,
    },
    scoring: {
      ratingTab,
      standards,
      locked,
      direct,
      points,
      review,
      busy,
      dirty,
      viewRecord,
      notes,
      stage,
      go,
      items,
      ready,
      lines,
      analysis,
      grade,
      change,
      run,
    },
    feedback: {
      setRatingTab,
      locked,
      points,
      undo,
      setUndo,
      review,
      setReview,
      busy,
      setDirty,
      setEdited,
      stage,
      go,
      ready,
      copied,
      setCopied,
      copy,
      lines,
      scores,
      parts,
      writeParts,
      editPart,
      feedbackChecks,
      full,
      grade,
      run,
      download,
    },
  }
}
export type InterviewState = ReturnType<typeof useInterview>
