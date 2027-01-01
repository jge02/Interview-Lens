import { Button } from "../../shared/Button"

import { Crystal } from "../../shared/Crystal"
import { useEffect, useRef, useState } from "react"
import { LoaderCircle, X } from "lucide-react"
import type { Data, Session } from "../../../lib/domain"

type Result = { data: Data; extra: string; msg: string }
type Request = {
  text?: string
  material?: string
  notes?: boolean
  id: string
  round: number
  useAI?: boolean
  liveSummary?: string
}
type Task = { args: Request; started: number; error?: string }
type Alert = { failed: boolean; key: string; id: string; round: number; title: string; action: string }
export const taskKey = (id: string, round: number) => id + ":" + round
function Elapsed({ start }: { start: number }) {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const sec = Math.max(0, Math.floor((now - start) / 1000))
  return (
    <time>
      {String(Math.floor(sec / 60)).padStart(2, "0")}:{String(sec % 60).padStart(2, "0")}
    </time>
  )
}
export function useAnalyses(
  send: (op: string, args: object) => Promise<Result | undefined>,
  current: string,
  open: (id: string, n: number) => void,
) {
  const [tasks, update] = useState<Record<string, Task>>({})
  const pending = useRef(new Set<string>())
  const [notice, notify] = useState<Alert>()
  const [unread, mark] = useState<string[]>([])
  const [loaded, ready] = useState(false)
  const active = useRef(current)
  active.current = current
  const count = Object.values(tasks).filter((t) => !t.error).length
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("lens-unread") || "[]")
      if (Array.isArray(stored)) mark(stored)
    } catch {}
    ready(true)
  }, [])
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem("lens-unread", JSON.stringify(unread))
      } catch {}
  }, [unread, loaded])
  useEffect(() => {
    function seen() {
      if (current && !document.hidden)
        mark((prev) => (prev.includes(current) ? prev.filter((k) => k !== current) : prev))
    }
    seen()
    document.addEventListener("visibilitychange", seen)
    return () => document.removeEventListener("visibilitychange", seen)
  }, [current])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(undefined), 8500)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => window.lensDesktop?.onAnalysis?.((id, n) => open(id, n)), [open])
  function remove(key: string) {
    update((prev) => {
      const v = { ...prev }
      delete v[key]
      return v
    })
  }
  function forget(id: string, round: number) {
    const key = taskKey(id, round)
    remove(key)
    mark((prev) => prev.filter((item) => item !== key))
    notify((prev) => (prev?.key === key ? undefined : prev))
  }
  async function launch(args: Request) {
    const key = taskKey(args.id, args.round)
    if (pending.current.has(key)) return
    pending.current.add(key)
    window.lensDesktop?.analyses?.(pending.current.size)
    const task = { args, started: Date.now() }
    update((v) => ({ ...v, [key]: task }))
    notify(undefined)
    function report(title: string, action: string, failed: boolean) {
      if (active.current !== key || document.hidden) mark((prev) => [...new Set([...prev, key])])
      notify({ failed, key, id: args.id, round: args.round, title, action })
      window.lensDesktop?.analysisDone?.(args.id, args.round, failed)
    }
    try {
      const start = await send("analyze", { ...args, background: true })
      if (!start?.extra) throw Error("未能启动分析，请检查材料或连接。")
      const token = start.extra
      let failures = 0
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, args.useAI ? 850 : 250))
        let state
        try {
          const res = await fetch("/api", {
            method: "POST",
            headers: { "content-type": "application/json", "x-lens": "1" },
            body: JSON.stringify({ op: "analysisStatus", rev: 0, token }),
          })
          state = await res.json()
          if (!res.ok && !state.error) throw Error()
          failures = 0
        } catch {
          if (++failures < 5) continue
          throw Error("无法获取分析进度，请检查本机服务后重试。")
        }
        if (state.error) throw Error(state.error)
        if (state.done) break
      }
      const saved = await send("commitAnalysis", { token })
      if (!saved) throw Error("结果未保存，请重试。")
      const review = saved.data.apps.find((a) => a.id === args.id)?.sessions?.[args.round]?.review
      const fallback = args.useAI && !review?.analysis?.accepted
      const suffix = args.id + "-" + args.round
      try {
        sessionStorage.removeItem("lens-task-" + suffix)
        sessionStorage.removeItem("lens-task-" + suffix + "-answers")
        if (args.liveSummary !== undefined) {
          localStorage.removeItem("lens-live-" + suffix)
          sessionStorage.removeItem("lens-live-" + suffix)
        }
      } catch {}
      remove(key)
      report(fallback ? "深度分析未完成，已生成本地报告" : "面试分析已完成", "查看分析", !!fallback)
      return saved
    } catch (e) {
      const error = e instanceof Error ? e.message : "分析失败，请重试。"
      update((v) => ({ ...v, [key]: { ...task, error } }))
      report("面试分析失败", "查看原因", true)
    } finally {
      pending.current.delete(key)
      window.lensDesktop?.analyses?.(pending.current.size)
    }
  }
  function label(id: string, n: number, s: Session) {
    const job = tasks[taskKey(id, n)]
    if (job) return job.error ? "分析失败" : "分析中"
    try {
      if (localStorage.getItem("lens-live-" + id + "-" + n)) return "面试中"
    } catch {}
    const r = s.review
    if (r?.confirmed) return "已完成"
    if (r?.items.length)
      return [0, 1, 2].every((i) => r.scores?.[i] || r.insufficient?.[i]) ? "待确认" : "待评分"
    return r?.text || s.records?.length ? "待分析" : "待面试"
  }
  function badge(id: string, n: number, s: Session) {
    const key = taskKey(id, n),
      job = tasks[key],
      state = label(id, n, s)
    return (
      <b data-state={state}>
        {unread.includes(key) && <i className="fresh" title="未读" />}
        {state}
        {job && !job.error && <Elapsed start={job.started} />}
      </b>
    )
  }
  function panel(key: string, s: Session, back: () => void) {
    const job = tasks[key]
    if (!job) return null
    return (
      <section className="card analysisWait" role="status">
        {job.error ? (
          <>
            <Crystal place="panel" mood="error" />
            <h2>分析失败</h2>
            <p>{job.error}</p>
            <Button variant="primary" onClick={() => void launch(job.args)}>
              重试分析
            </Button>
            <Button onClick={() => remove(key)}>返回核对材料</Button>
          </>
        ) : (
          <>
            <Crystal place="panel" mood="thinking" />
            <h2>{job.args.useAI ? "正在深度分析" : "正在分析面试记录"}</h2>
            <p>
              正在核对回答与考察依据 · 已用时 <Elapsed start={job.started} />
            </p>
            <div className="analysisSkeleton" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <p>可以切换页面，分析完成后会通知你。</p>
          </>
        )}
        <Button onClick={back}>返回工作台</Button>
        {job.error && job.args.material && (
          <details>
            <summary>查看本次分析材料</summary>
            <p>{job.args.material}</p>
          </details>
        )}
        {!!s.review?.items.length && (
          <details>
            <summary>查看上次报告（只读）</summary>
            <p>{s.review.sections?.join("\n\n") || s.review.feedback}</p>
            {s.review.items
              .filter((item) => item.quote)
              .map((item) => (
                <p key={item.p}>
                  <b>{s.points[item.p]?.name}</b>　{item.quote}
                </p>
              ))}
          </details>
        )}
      </section>
    )
  }
  function alert(data: Data) {
    if (!notice || notice.key === current) return null
    const person = data.apps.find((a) => a.id === notice.id)
    return (
      <div className="analysisAlert" role="status">
        <button aria-label="关闭分析提醒" onClick={() => notify(undefined)}>
          <X size={16} />
        </button>
        <strong>
          <Crystal place="status" mood={notice.failed ? "error" : "done"} />
          {notice.title}
        </strong>
        <p>
          {person?.name} · {person?.job.title}
        </p>
        <button
          onClick={() => {
            open(notice.id, notice.round)
            notify(undefined)
          }}
        >
          {notice.action} →
        </button>
      </div>
    )
  }
  const indicator = (
    <>
      {count > 0 && (
        <small className="analysisCount">
          <LoaderCircle className="spin" size={14} />
          {count}
        </small>
      )}
      {unread.length > 0 && <i className="fresh" aria-label="有未读分析" />}
    </>
  )
  const inline =
    notice && notice.key === current ? (
      <span role="status" className="analysisInline">
        <Crystal place="status" mood={notice.failed ? "error" : "done"} />
        {notice.title}
      </span>
    ) : null
  const mood = count ? "thinking" : notice?.failed ? "error" : notice ? "done" : "idle"
  return { launch, forget, label, badge, panel, indicator, alert, inline, mood } as const
}
