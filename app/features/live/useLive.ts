import { selected } from "../../../lib/live/cloudSpeech"
import { coverage, mergeCitations, type Citation } from "../../../lib/live/coverage"
import { useMemo, useCallback, useEffect, useRef, useState } from "react"
import {
  validTurn,
  usefulSpeech,
  inView,
  blocksOf,
  followFocus,
  formatTurns,
  hints,
  type Turn,
} from "../../../lib/live/live"
import type { Entry } from "../../../lib/domain"
import { useMeter } from "../../shared/motion"
import { capture } from "./capture"
export function useLive({
  app,
  ai,
  pending,
  onBusy,
  finish,
  order,
}: {
  order: number[]
  app: Entry
  ai: boolean
  pending: boolean
  onBusy: (value: boolean) => void
  finish: (text: string, duration: number, manual: number[]) => Promise<boolean>
}) {
  const key = "lens-live-" + app.id + "-" + (app.current || 0)
  useEffect(() => {
    window.lensDesktop?.active(true)
    return () => window.lensDesktop?.active(false)
  }, [])
  useEffect(() =>
    window.lensDesktop?.onKey((cmd) => {
      if (cmd === "follow") void generate()
      else if (cmd === "next") chooseQuestion(nextIndex)
    }),
  )
  const meter = useMeter()
  const [reverse, backwards] = useState(false)
  const [incoming, setIncoming] = useState<Turn>()
  useEffect(() => {
    if (!incoming) return
    const timer = setTimeout(() => setIncoming(undefined), 300)
    return () => clearTimeout(timer)
  }, [incoming])
  const [cursor, move] = useState(0),
    [resumeAt, setResumeAt] = useState(0)
  const [question, typeChat] = useState(""),
    [reply, answer] = useState("")
  const [reference, showReference] = useState("")
  const session = app.sessions?.[app.current || 0]
  const [anchor, pin] = useState<Turn>()
  const [editing, setEditing] = useState(false)
  const [basis, setBasis] = useState("")
  const [assistantError, setAssistantError] = useState("")
  const [asked, setAsked] = useState("")

  const points = app.job.points
  const core = order.slice(0, Math.max(6, points.filter((p) => p.fixed).length))
  const prevIndex = cursor >= core.length ? resumeAt : (cursor + core.length - 1) % core.length
  const nextIndex = ((cursor >= core.length ? resumeAt : cursor) + 1) % core.length
  const active = points[order[cursor] ?? core[0]]
  const [rows, setRows] = useState<Turn[]>([])
  const [only, setOnly] = useState(false)
  const effective = useMemo(() => rows.filter(validTurn), [rows])
  const blocks = useMemo(() => blocksOf(rows), [rows])
  const shown = useMemo(() => blocks.filter((b) => inView(b.role, only)), [blocks, only])
  const selectedRow = anchor ? blocks.find((b) => b.parts.includes(anchor)) : undefined
  function focusRow(block?: Turn) {
    pin(blocks.find((b) => b === block)?.parts[0])
    setBasis("")
    if (block || anchor) {
      suggest([])
      answer("")
      setAssistantError("")
    }
  }
  const [citations, cite] = useState<Citation[]>([])
  const checking = useRef<AbortController | null>(null),
    checked = useRef("")
  const [refreshing, setRefreshing] = useState(false),
    [notice, notify] = useState("")
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  function flash(text: string) {
    clearTimeout(noticeTimer.current)
    notify(text)
    noticeTimer.current = setTimeout(() => notify(""), 4000)
  }
  function invalidate() {
    checking.current?.abort()
    checking.current = null
    checked.current = ""
    setRefreshing(false)
    clearTimeout(noticeTimer.current)
    notify("")
  }
  useEffect(
    () => () => {
      checking.current?.abort()
      clearTimeout(noticeTimer.current)
    },
    [],
  )
  async function refreshProgress() {
    if (checking.current) return
    if (!cloud) return flash("当前仅本地匹配，请在模型与密钥中启用 DeepSeek")
    const snapshot = current.current.filter(validTurn)
    if (!snapshot.some((r) => r.role === "候选人" && r.text.trim() && !r.text.includes("转写失败")))
      return flash("暂无候选人原话，请等待转录或核对发言人")
    const dialogue = formatTurns(snapshot)
    if (checked.current === dialogue) return flash("转录无变化，未重复请求")
    const request = new AbortController()
    checking.current = request
    setRefreshing(true)
    notify("")
    try {
      const token = sessionStorage.getItem("lens-deepseek-session")
      const res = await fetch("/api", {
        method: "POST",
        signal: request.signal,
        headers: {
          "content-type": "application/json",
          "x-lens": "1",
          ...(token ? { "x-lens-key": token } : {}),
        },
        body: JSON.stringify({
          op: "live",
          refreshCoverage: true,
          id: app.id,
          rev: 0,
          round: app.current || 0,
          dialogue,
          summary: "",
          previous: [],
        }),
      })
      if (!res.ok) throw Error()
      const result = await res.json()
      if (request.signal.aborted) return
      if (!Array.isArray(result.evidence)) throw Error()
      const before = coverage(points, current.current.filter(validTurn), latestCitations.current)
      const merged = mergeCitations(
        latestCitations.current,
        result.evidence,
        current.current.filter(validTurn),
        points.length,
      )
      const added = coverage(points, current.current.filter(validTurn), merged).filter(
        (x, i) => x.level === 2 && before[i].level !== 2,
      ).length
      cite((old) => mergeCitations(old, result.evidence, current.current.filter(validTurn), points.length))
      checked.current = dialogue
      flash(added ? "已更新，新增 " + added + " 个考察点的证据" : "已更新，暂无新增充分证据")
    } catch {
      if (!request.signal.aborted) flash("更新失败，已保留原进度。请检查 DeepSeek 后重试")
    } finally {
      if (checking.current === request) {
        checking.current = null
        setRefreshing(false)
      }
    }
  }
  const latestCitations = useRef(citations)
  latestCitations.current = citations
  const refresh = { busy: refreshing, message: notice, run: refreshProgress }
  const progress = useMemo(() => coverage(points, effective, citations), [points, effective, citations])
  const gaps = progress.filter((x) => x.level !== 2)
  const current = useRef<Turn[]>([])
  const speech = typeof window === "undefined" ? undefined : selected()
  const [channels, setChannels] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<Record<string, string>>({})
  const [mode, choose] = useState("线上")
  const cloud = ai
  const [status, state] = useState("准备"),
    [msg, warn] = useState("")
  const [summary, summarize] = useState(""),
    [tips, suggest] = useState<string[]>([]),
    [loading, wait] = useState(false)
  const [elapsed, tick] = useState(0)
  const stop = useRef<() => Promise<void>>(undefined),
    started = useRef(0),
    base = useRef(0)
  const seq = useRef(0),
    history = useRef<string[]>([]),
    controller = useRef<AbortController>(undefined)
  const list = useRef<HTMLDivElement>(null)
  const recent = useRef(""),
    covered = useRef(0)
  const canAsk = effective.some((r) => r.role !== "面试官" && r.text.trim())
  const saved = status === "已保存"
  const running = status === "转写中",
    busy = running || status === "连接中" || status === "收尾中" || (status === "保存中" && !saved)
  useEffect(() => {
    onBusy(busy)
    window.lensDesktop?.capture(busy)
    return () => {
      onBusy(false)
      window.lensDesktop?.capture(false)
    }
  }, [busy, onBusy])
  const update = useCallback(
    (next: Turn[]) => {
      current.current = next
      setRows(next)
      try {
        if (next.length) localStorage.setItem(key, JSON.stringify(next))
        else localStorage.removeItem(key)
      } catch {
        warn("本机草稿保存失败，请及时导出文字。")
      }
    },
    [key],
  )
  useEffect(() => {
    try {
      const draft = localStorage.getItem(key) || sessionStorage.getItem(key)
      if (draft) {
        update(JSON.parse(draft))
        tick(current.current.at(-1)?.time || 0)
        state("已恢复")
        sessionStorage.removeItem(key)
      }
    } catch {
      warn("草稿读取失败，请检查本机存储。")
    }
    const protect = (e: BeforeUnloadEvent) => {
      if (stop.current || current.current.length) e.preventDefault()
    }
    window.addEventListener("beforeunload", protect)
    return () => {
      window.removeEventListener("beforeunload", protect)
      controller.current?.abort()
      void stop.current?.()
    }
  }, [key, update])
  async function generate(chat = "") {
    if (loading || status === "收尾中" || status === "保存中") return
    if (chat && !cloud) return
    if (!chat && !canAsk) {
      setAssistantError("等候选人回答转为文字后再追问。")
      return
    }
    const all = current.current.filter(validTurn)
    const turns = selectedRow ? all.slice(0, all.indexOf(selectedRow.parts.at(-1)!) + 1) : all
    const focus = chat ? undefined : followFocus(blocks, selectedRow)
    if (!chat)
      setBasis(
        focus
          ? (selectedRow ? "选中" : "最近") +
              " · " +
              focus.time +
              " · " +
              focus.answer.slice(0, 18) +
              (focus.answer.length > 18 ? "…" : "")
          : "",
      )
    setAssistantError("")
    const id = ++seq.current
    controller.current?.abort()
    const last = focus?.answer.slice(0, 32)
    const deep = !!last && !!primary && !selectedRow
    const fallback =
      deep && last
        ? [
            "你提到“" + last + "”，能还原当时最关键的一次决策吗？",
            "这一步你亲自做了什么，有什么可以核对的例子？",
            "如果不做这个调整，你预计结果会有什么差别，依据是什么？",
          ]
        : hints(
            focus
              ? [...turns.filter((r) => r.role === "面试官"), { time: 0, role: "候选人", text: focus.answer }]
              : turns.map((r) => (r.role === "待核对" ? { ...r, role: "候选人" } : r)),
            0,
          )
    const gap = gaps.find((x) => x.pt === active) || gaps.find((x) => x.level === 1) || gaps[0]
    const local = () => {
      answer("")
      setAsked("")
      suggest(gap ? [fallback[0], fallback[1], gap.prompt] : fallback)
      summarize(
        turns
          .filter((r) => r.role === "候选人")
          .slice(-5)
          .map((r) => r.text.slice(0, 150))
          .join(" / "),
      )
    }
    if (!cloud) {
      local()
      wait(false)
      return
    }
    const fresh = selectedRow ? 0 : Math.max(0, Math.min(covered.current, turns.length) - 12)
    const dialogue = formatTurns(turns.slice(fresh)).slice(-65000)
    wait(true)
    const c = (controller.current = new AbortController())
    try {
      const token = sessionStorage.getItem("lens-deepseek-session")
      const res = await fetch("/api", {
        method: "POST",
        signal: c.signal,
        headers: {
          "content-type": "application/json",
          "x-lens": "1",
          ...(token ? { "x-lens-key": token } : {}),
        },
        body: JSON.stringify({
          op: "live",
          gaps: gaps.map((x) => x.pt.axis || x.pt.name),
          id: app.id,
          rev: 0,
          round: app.current || 0,
          summary: selectedRow ? "" : recent.current,
          dialogue,
          previous: history.current.slice(-9),
          followFocus: focus,
          active: (focus?.question || active.ask).slice(0, 1500),
          chat: chat || undefined,
          lastReply: chat ? reply || primary : undefined,
        }),
      })
      if (!res.ok) throw Error()
      const b = await res.json()
      if (id !== seq.current) return
      if (chat) {
        answer(b.answer)
        setAsked(chat)
        typeChat("")
        return
      }
      answer("")
      setAsked("")
      if (b.evidence?.length)
        cite((old) => mergeCitations(old, b.evidence, current.current.filter(validTurn), points.length))
      if (!selectedRow) {
        recent.current = b.summary
        covered.current = turns.length
        summarize(b.summary)
      }
      suggest(b.questions)
      history.current.push(...b.questions)
    } catch {
      if (id === seq.current && !c.signal.aborted) {
        if (chat) setAssistantError("Chat 暂不可用，请检查 DeepSeek 配置后重试。")
        else {
          local()
          setAssistantError("DeepSeek 暂不可用，已使用本地提示。")
        }
      }
    } finally {
      if (id === seq.current) wait(false)
    }
  }
  useEffect(() => {
    if (!running) return
    const clock = setInterval(() => tick(base.current + Date.now() - started.current), 1000)
    return () => clearInterval(clock)
  }, [running])
  useEffect(() => {
    if (window.lensDesktop) return
    const handler = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && ["KeyQ", "KeyN"].includes(e.code)) {
        e.preventDefault()
        if (!e.repeat) {
          if (e.code === "KeyQ") void generate()
          else chooseQuestion(nextIndex)
        }
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  })
  async function start() {
    setEditing(false)
    state("连接中")
    warn("")
    setChannels({})
    base.current = Math.max(elapsed, (current.current.at(-1)?.time ?? -1000) + 1000)
    try {
      meter.reset()
      stop.current = await capture(
        mode,
        false,
        (r) => {
          const next = {
            ...r,
            end: r.end === undefined ? undefined : r.end + base.current,
            time: r.time + base.current,
          }
          setIncoming(next)
          update([...current.current, next].sort((a, b) => a.time - b.time))
        },
        warn,
        () => {
          warn("音频来源已断开，已停止采集。")
          void end(true)
        },
        speech,
        (role, text) => setPreview((v) => ({ ...v, [role]: usefulSpeech(role, text) ? text : "" })),
        (role, text) => setChannels((v) => ({ ...v, [role]: text })),
        meter.sample,
      )
      started.current = Date.now()
      state("转写中")
    } catch (e) {
      state("准备")
      warn(e instanceof Error ? e.message : "请检查音频权限")
    }
  }
  async function complete() {
    invalidate()
    const data = current.current.filter((r) => r.text.trim())
    controller.current?.abort()
    seq.current++
    wait(false)
    state("保存中")
    try {
      const duration = Math.max(
        elapsed,
        data.at(-1)?.time || 0,
        started.current ? base.current + Date.now() - started.current : 0,
      )
      if (
        await finish(
          formatTurns(data),
          duration,
          data.flatMap((r, i) => (r.manual ? [i] : [])),
        )
      ) {
        current.current = []
        state("已保存")
        try {
          localStorage.removeItem(key)
          sessionStorage.removeItem(key)
        } catch {}
        return
      }
    } catch {}
    state("待核对")
    warn("保存失败，转录草稿已保留，请重试。")
  }
  const latest = useRef(complete)
  latest.current = complete
  async function end(pause = false) {
    const drain = stop.current
    if (!drain) return
    state("收尾中")
    stop.current = undefined
    tick(base.current + Date.now() - started.current)
    started.current = 0
    await drain()
    if (pause) {
      state("已暂停")
      return
    }
    await latest.current()
  }
  function edit(next: Turn[]) {
    invalidate()
    answer("")
    setAsked("")
    focusRow(undefined)
    history.current = []
    covered.current = 0
    setAssistantError("")
    cite([])
    recent.current = ""
    seq.current++
    controller.current?.abort()
    wait(false)
    summarize("")
    suggest([])
    update(next)
  }
  const primary = tips[0] || ""
  function chooseQuestion(n: number) {
    backwards(n === prevIndex)
    if (n >= core.length && cursor < core.length) setResumeAt(cursor)
    showReference("")
    move(n)
    focusRow(undefined)
    answer("")
    setAsked("")
    setAssistantError("")
    suggest([])
    seq.current++
    controller.current?.abort()
    wait(false)
  }
  function extra(x: (typeof progress)[number]) {
    const n = order.indexOf(x.i)
    if (n >= 0) chooseQuestion(n)
  }

  return {
    shell: {
      pending,
      order,
      meter,
      reverse,
      incoming,
      cursor,
      question,
      typeChat,
      reply,
      basis,
      assistantError,
      points,
      core,
      prevIndex,
      nextIndex,
      rows,
      blocks,
      selectedRow,
      focusRow,
      refresh,
      progress,
      speech,
      channels,
      preview,
      mode,
      choose,
      cloud,
      status,
      msg,
      loading,
      elapsed,
      saved,
      running,
      busy,
      generate,
      start,
      primary,
      chooseQuestion,
      extra,
      notice,
      summary,
      complete,
      end,
    },
    transcript: {
      incoming,
      editing,
      setEditing,
      rows,
      only,
      setOnly,
      effective,
      shown,
      selectedRow,
      focusRow,
      preview,
      state,
      warn,
      loading,
      elapsed,
      tick,
      list,
      running,
      busy,
      edit,
    },
    assistant: {
      app,
      order,
      reverse,
      cursor,
      question,
      typeChat,
      reply,
      reference,
      showReference,
      session,
      basis,
      assistantError,
      asked,
      points,
      core,
      prevIndex,
      nextIndex,
      active,
      selectedRow,
      focusRow,
      cloud,
      loading,
      canAsk,
      generate,
      primary,
      chooseQuestion,
    },
  }
}
export type LiveState = ReturnType<typeof useLive>
