import { Button } from "../../shared/Button"

import { Crystal } from "../../shared/Crystal"
import { useContext, type Ref, useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import {
  PanelsTopLeft,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Settings2,
  Minus,
  X,
  MessageSquare,
  Send,
  Sparkles,
  ArrowDown,
  AudioLines,
} from "lucide-react"
import { inView, stamp, type Turn } from "../../../lib/live/live"
import { dimensions } from "../../../lib/preparation/planning"
import type { coverage } from "../../../lib/live/coverage"
import { RefreshCoverage, type RefreshState } from "./refreshCoverage"
import { MotionContext, ProgressCount, Wave } from "../../shared/motion"
import { overlayStyle } from "./overlayStyle"

type Props = {
  reverse: boolean
  incoming?: Turn
  meter: Ref<HTMLSpanElement>
  progress: ReturnType<typeof coverage>
  target: (x: ReturnType<typeof coverage>[number]) => void
  refresh: RefreshState
  nextIndex: number
  prevIndex: number
  rows: Turn[]
  preview: Record<string, string>
  selected?: Turn
  select: (r?: Turn) => void
  questions: string[]
  count: number
  cursor: number
  choose: (n: number) => void
  elapsed: number
  status: string
  basis: string
  tip: string
  reply: string
  loading: boolean
  message: string
  generate: (chat?: string) => void
  draft: string
  typeChat: (v: string) => void
  cloud: boolean
}
export default function Floating(p: Props) {
  const motion = useContext(MotionContext)
  const [win, setWin] = useState<Window | null>(null)
  const ref = useRef<Window | null>(null)
  const [chat, showChat] = useState(false)
  const [panel, pop] = useState(""),
    [error, report] = useState(""),
    [opacity, fade] = useState(92)
  const [follow, track] = useState(true)
  const body = useRef<HTMLDivElement>(null),
    result = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [only, setOnly] = useState(true)
  const visible = p.rows.filter((r) => inView(r.role, only))
  const preview = Object.entries(p.preview).filter(([r, t]) => t && inView(r, only))
  const tail = JSON.stringify(preview)
  useEffect(
    () => () => {
      ref.current?.close()
    },
    [],
  )
  useLayoutEffect(() => {
    const el = body.current
    if (el && follow) el.scrollTop = el.scrollHeight
  }, [follow, win, p.rows, tail, only])
  useLayoutEffect(() => {
    if (result.current) result.current.scrollTop = 0
  }, [p.tip, p.reply, win, p.cursor])
  useEffect(() => {
    if (chat && p.cloud) input.current?.focus()
  }, [chat, p.cloud])
  useEffect(() =>
    window.lensDesktop?.onKey((cmd) => {
      if (cmd === "toggle") open()
      if (["next", "follow"].includes(cmd)) pop("")
    }),
  )
  useEffect(() => {
    if (!win) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (panel) pop("")
        else showChat(false)
      }
    }
    win.addEventListener("keydown", escape)
    return () => win.removeEventListener("keydown", escape)
  }, [win, panel])
  function open() {
    if (ref.current && !ref.current.closed) {
      window.lensDesktop?.windowAction("focus")
      return
    }
    const w = window.open("about:blank", "lens-prompts", "popup,width=700,height=350")
    if (!w) {
      report("悬浮窗未打开，请重试。")
      return
    }
    w.document.title = "Interview Lens · 追问"
    w.document.documentElement.lang = "zh-CN"
    ref.current = w
    setWin(w)
    pop("")
    showChat(false)
    report("")
    fade(92)
    track(true)
    w.addEventListener(
      "pagehide",
      () => {
        if (ref.current === w) {
          ref.current = null
          setWin(null)
        }
      },
      { once: true },
    )
  }
  function step(n: number) {
    pop("")
    p.choose(n)
  }
  const disabled = !p.rows.some((r) => r.role !== "面试官" && r.text.trim()) || p.loading
  const current = p.questions[p.cursor] || p.questions[0]
  return (
    <>
      <Button onClick={open}>
        <PanelsTopLeft size={16} />
        {win ? "定位悬浮窗" : "开启悬浮窗"}
      </Button>
      {error && <small role="alert">{error}</small>}
      {win &&
        createPortal(
          <main data-motion={motion}>
            <link rel="stylesheet" href={window.location.origin + "/motion.css"} />
            <style>{overlayStyle}</style>
            <header>
              <i className={p.status === "转写中" ? "on" : ""} />
              {p.status === "转写中" && <Wave meter={p.meter} />}
              <b>{p.status}</b>
              <time>{stamp(p.elapsed)}</time>
              <span className="drag">
                <Crystal
                  place="overlay"
                  mood={
                    p.loading || p.refresh.busy ? "thinking" : p.status === "转写中" ? "listening" : "idle"
                  }
                />
                Interview Lens
              </span>
              <button
                aria-label="设置"
                title="设置"
                aria-expanded={panel === "settings"}
                onClick={() => pop(panel === "settings" ? "" : "settings")}
              >
                <Settings2 />
              </button>
              <button
                aria-label="最小化"
                title="最小化"
                onClick={() => window.lensDesktop?.windowAction("minimize")}
              >
                <Minus />
              </button>
              <button aria-label="关闭悬浮窗" title="关闭悬浮窗" onClick={() => win.close()}>
                <X />
              </button>
            </header>
            <nav>
              <button
                className="current"
                title={current}
                aria-label="面试提纲"
                aria-expanded={panel === "list"}
                onClick={() => pop(panel === "list" ? "" : "list")}
              >
                <em>{p.cursor < p.count ? p.cursor + 1 + "/" + p.count : "补充题"}</em>
                <span className="motionQuestion" key={p.cursor} data-reverse={p.reverse}>
                  {current}
                </span>
                <ChevronDown />
              </button>
              <button aria-label="上一题" title="上一题" onClick={() => step(p.prevIndex)}>
                <ChevronLeft />
              </button>
              <button aria-label="下一题" title="Alt + Shift + N" onClick={() => step(p.nextIndex)}>
                <ChevronRight />
              </button>
            </nav>
            {panel && (
              <>
                <button className="backdrop" aria-label="收起" onClick={() => pop("")} />
                {dimensions.includes(panel) ? (
                  <aside className={"axisMenu pos" + dimensions.indexOf(panel)}>
                    <small>{panel} · 点击切换主问题</small>
                    {p.progress
                      .filter((x) => x.group === panel)
                      .map((x) => (
                        <button
                          key={x.i}
                          data-level={x.level}
                          onClick={() => {
                            p.target(x)
                            pop("")
                          }}
                        >
                          <i />
                          {x.pt.name}
                          <span>{["未涉及", "建议深挖", "已有证据"][x.level]}</span>
                        </button>
                      ))}
                  </aside>
                ) : panel === "settings" ? (
                  <aside className="settings">
                    <label>
                      透明度{" "}
                      <input
                        aria-label="透明度"
                        type="range"
                        min={45}
                        max={100}
                        value={opacity}
                        onChange={(e) => {
                          fade(+e.target.value)
                          window.lensDesktop?.opacity(+e.target.value / 100)
                        }}
                      />
                      {opacity}%
                    </label>
                  </aside>
                ) : (
                  <aside className="outline">
                    {p.questions.map((q, i) => (
                      <button key={i} aria-pressed={p.cursor === i} onClick={() => step(i)}>
                        <em>{i < p.count ? i + 1 : "备选" + (i - p.count + 1)}</em>
                        {q}
                      </button>
                    ))}
                  </aside>
                )}
              </>
            )}
            {p.message && (
              <div role="alert" title={p.message}>
                {p.message}
              </div>
            )}
            <div className="panes" onClick={() => pop("")}>
              <section className="left">
                <div className="heading">
                  <AudioLines />
                  实时转录
                  <select
                    className="speechView"
                    aria-label="转录显示范围"
                    value={only ? "candidate" : "all"}
                    onChange={(e) => setOnly(e.target.value === "candidate")}
                  >
                    <option value="candidate">仅候选人</option>
                    <option value="all">全部对话</option>
                  </select>
                  {p.selected && (
                    <button disabled={p.loading} onClick={() => p.select()}>
                      已选 {stamp(p.selected.time)} ×
                    </button>
                  )}
                  {!follow && (
                    <button onClick={() => track(true)}>
                      最新
                      <ArrowDown />
                    </button>
                  )}
                </div>
                <div
                  ref={body}
                  className="transcript"
                  onScroll={(e) => {
                    const el = e.currentTarget
                    track(el.scrollHeight - el.scrollTop - el.clientHeight < 12)
                  }}
                >
                  {!visible.length && !preview.length && (
                    <small>
                      {only
                        ? "等待候选人发言…"
                        : p.status === "转写中"
                          ? "正在聆听…"
                          : "开始面试后显示双方发言"}
                    </small>
                  )}
                  {visible.map((r, i) => (
                    <button
                      className="turn"
                      data-incoming={r === p.incoming}
                      key={i}
                      disabled={p.loading || r.role === "面试官" || !r.text.trim()}
                      aria-pressed={r === p.selected}
                      title={r.role === "面试官" ? "面试官发言" : "选中此段追问"}
                      onClick={() => p.select(r === p.selected ? undefined : r)}
                    >
                      <strong data-self={r.role === "面试官"}>{r.role}</strong>
                      <time>{stamp(r.time)}</time>
                      <span>{r.text}</span>
                    </button>
                  ))}
                  {preview.map(([r, t]) => (
                    <div className="partial" key={r}>
                      {r} · {t}
                    </div>
                  ))}
                </div>
              </section>
              <section className="right">
                <div className="heading">
                  <Sparkles />
                  {p.reply ? "AI 回复" : "建议追问"}
                  <button aria-label="Chat" aria-expanded={chat} onClick={() => showChat(!chat)}>
                    <MessageSquare />
                    {chat ? "收起" : "Chat"}
                  </button>
                </div>
                <div className="result" ref={result} aria-live="polite">
                  {p.basis && !p.reply && <small className="axisTag">依据 · {p.basis}</small>}

                  {p.loading ? (
                    <span className="motionLoading">正在整理…</span>
                  ) : p.reply || p.tip ? (
                    <span className="motionAnswer" key={p.reply || p.tip}>
                      {p.reply || p.tip}
                    </span>
                  ) : (
                    <small>听完回答后点击智能追问，或按 Alt + Shift + Q。</small>
                  )}
                </div>
                <footer>
                  <button
                    className="primary"
                    disabled={disabled}
                    title="Alt + Shift + Q"
                    onClick={() => p.generate()}
                  >
                    智能追问
                  </button>
                </footer>
                {chat &&
                  (p.cloud ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (p.draft.trim() && !p.loading) p.generate(p.draft.trim())
                      }}
                    >
                      <input
                        ref={input}
                        placeholder="针对本场面试提问…"
                        aria-label="向 AI 提问"
                        maxLength={1200}
                        disabled={p.loading}
                        value={p.draft}
                        onChange={(e) => p.typeChat(e.target.value)}
                      />
                      <button aria-label="发送" title="发送" disabled={p.loading || !p.draft.trim()}>
                        <Send />
                      </button>
                    </form>
                  ) : (
                    <small>请在「模型与密钥」中启用 DeepSeek</small>
                  ))}
              </section>
            </div>
            <div className="axisBar" aria-label="考察进度">
              {dimensions.map((d) => {
                const items = p.progress.filter((x) => x.group === d)
                return (
                  <button
                    key={d}
                    disabled={!items.length}
                    aria-expanded={panel === d}
                    onClick={() => pop(panel === d ? "" : d)}
                    title="仅统计有回答证据的考察点，进度不代表评分"
                  >
                    {d}
                    <b>
                      <ProgressCount value={items.filter((x) => x.level === 2).length} total={items.length} />
                    </b>
                    <ChevronDown />
                  </button>
                )
              })}
              <RefreshCoverage state={p.refresh} compact />
            </div>
            {p.refresh.message && (
              <div className="coverageNotice" role="status">
                {p.refresh.message}
              </div>
            )}
          </main>,
          win.document.body,
        )}
    </>
  )
}
