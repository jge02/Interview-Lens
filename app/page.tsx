"use client"
import { Crystal } from "./shared/Crystal"
import { defaults, validate, type Standards } from "../lib/preparation/standards"
import { MotionContext, useIndicator, useMotion } from "./shared/motion"
import "./features/settings/preferences.css"
import { useMailbox, matchInvitation, type Invitation } from "./features/mailbox/mail"
import { useState, useEffect, useRef } from "react"
import { Aperture, BriefcaseBusiness, ArrowLeft, X } from "lucide-react"
import { Comparison } from "./features/interview/rounds"
import Interview from "./features/interview/interview"
import { taskKey, useAnalyses } from "./features/analysis/analysisTasks"
import { LayoutGrid, History, BookOpen } from "lucide-react"

import { useWorkspace } from "./useWorkspace"
import { Dashboard } from "./features/dashboard/Dashboard"
import { HistoryList } from "./features/history/HistoryList"
import { Preferences } from "./features/settings/Preferences"
import { JobLibrary, useJobDraft } from "./features/jobs/JobLibrary"
import { Intake, clean } from "./features/preparation/Intake"
const nav = ["工作台", "历史记录", "常用岗位", "工作偏好"]
const icons = [LayoutGrid, History, BriefcaseBusiness, BookOpen]
export default function Home() {
  const workspace = useWorkspace()
  const { task, toast, setToast, error, useAI, personal, box, note, send } = workspace
  const jobs = useJobDraft()
  const [view, setView] = useState(0),
    [id, setCandidateId] = useState(""),
    [index, setSessionIndex] = useState(0),
    [query, setQuery] = useState("")
  const motion = useMotion(),
    navRef = useIndicator(view)
  const mail = useMailbox()
  const [invite, setInvite] = useState<Invitation>()
  const [manual, setManual] = useState(clean)
  const [mailForm, setMailForm] = useState(clean)
  const form = invite ? mailForm : manual,
    fill = invite ? setMailForm : setManual
  const [loaded, ready] = useState(false),
    [standards, local] = useState("")
  const [templateRules, setRules] = useState<Standards>()
  const [common, setCommon] = useState<string[]>([])
  useEffect(() => {
    try {
      setCommon(JSON.parse(localStorage.getItem("lens-common-v1") || "[]"))
      const rules = JSON.parse(localStorage.getItem("lens-standards-v1") || "null")
      if (rules && !validate(rules)) setRules(rules)
    } catch {}
  }, [])
  const [scope, filterHistory] = useState("全部"),
    [prefTab, choosePref] = useState(0)
  const [seconds, tick] = useState(0)
  const screen = useRef(0),
    [result, finish] = useState("")
  useEffect(() => {
    try {
      const d = sessionStorage.getItem("lens-intake")
      if (d) setManual(JSON.parse(d))
    } catch {}
    ready(true)
  }, [])
  useEffect(() => {
    if (loaded)
      try {
        sessionStorage.setItem("lens-intake", JSON.stringify(manual))
      } catch {
        setToast("本机草稿空间不足，请保留原文")
      }
  }, [loaded, manual, setToast])
  useEffect(() => {
    if (!task) return
    tick(0)
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [task])
  const guard = useRef<null | (() => Promise<boolean>)>(null)
  const analyses = useAnalyses(send, view === 6 ? taskKey(id, index) : "", (candidate, n) =>
    go(6, candidate, n),
  )
  const labelsLocal = box?.localAxes || []
  const rules = templateRules || defaults(labelsLocal, common[0])
  const aiReady = !!box?.ai || personal
  const data = box?.data
  const handled = data?.apps.map((a) => a.invitationId).filter(Boolean) || []
  const pending = {
    ...mail,
    status: { ...mail.status, items: mail.status.items.filter((i) => !handled.includes(i.id)) },
  }
  function openInvitation(item: Invitation) {
    if (!data || blocked) return
    const docs: typeof clean.docs = item.resume
      ? [{ name: item.file || "邮件简历", kind: "简历", body: item.resume }]
      : []
    go(4)
    setInvite(item)
    setMailForm({ ...clean, ...matchInvitation(item, data.jobs), docs })
  }
  const entry = data?.apps.find((a) => a.id === id)
  const session = entry?.sessions?.[index]
  const blocked = !!task
  function go(v: number, key = "", n = 0) {
    if (document.querySelector('.liveLens[data-capturing="true"]'))
      return note("请先结束实时面试并等待转写完成")
    if (v === 6 && blocked && key !== id) return note("当前任务完成后可打开其他记录")
    if (key) {
      setCandidateId(key)
      setSessionIndex(n)
      finish("")
    }
    if (invite) {
      setInvite(undefined)
      setMailForm(clean)
    }
    setView(v)
    screen.current = v
    setQuery("")
    filterHistory("全部")
    window.scrollTo(0, 0)
  }
  async function work(op: string, args: object) {
    if (op === "analyze") return analyses.launch({ ...args, id, round: index })
    return send(op, { ...args, round: index })
  }
  if (!data || !box) return <div className="loading">{error || "连接面试工作台…"}</div>

  async function deleteHistory(candidate: string, round: number) {
    const response = await send("deleteInterview", { id: candidate, round })
    if (!response) return
    const allGone = !response.data.apps.some((a) => a.id === candidate)
    for (const n of allGone ? [0, 1, 2] : [round]) {
      analyses.forget(candidate, n)
      const suffix = candidate + "-" + n
      try {
        sessionStorage.removeItem("lens-task-" + suffix)
        sessionStorage.removeItem("lens-task-" + suffix + "-answers")
        sessionStorage.removeItem("lens-live-" + suffix)
        localStorage.removeItem("lens-live-" + suffix)
      } catch {
        note("记录已删除，未能清理本机草稿。")
      }
    }
    if (candidate === id && (allGone || round === index)) {
      setCandidateId("")
      setSessionIndex(0)
      finish("")
    }
  }
  function unlinkJob(title: string) {
    const detach = (draft: typeof clean) =>
      draft.template === title ? { ...draft, template: "", skillDraft: undefined } : draft
    setManual(detach)
    setMailForm(detach)
  }
  const recent = (
    <HistoryList
      onDelete={deleteHistory}
      blocked={blocked}
      {...{ data, view, query, setQuery, scope, filterHistory, analyses, go }}
    />
  )
  function onCreated(createdId: string) {
    if (invite) setInvite(undefined)
    if (screen.current === view) {
      setCandidateId(createdId)
      setSessionIndex(0)
      setView(6)
      screen.current = 6
      window.scrollTo(0, 0)
    } else finish(createdId)
  }
  return (
    <MotionContext.Provider value={motion.effective}>
      <div className="studio" data-motion={motion.effective}>
        <aside className="studioNav">
          <button className="logo" onClick={() => go(0)}>
            <span>
              <Aperture aria-hidden="true" />
            </span>
            Interview Lens
          </button>
          <div ref={navRef} className="navLinks">
            {nav.map((name, i) => {
              const Icon = icons[i]
              return (
                <button
                  key={name}
                  aria-current={view === i || (view > 3 && i === 0) ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <Icon />
                  {name}
                  {i === 1 && analyses.indicator}
                </button>
              )
            })}
          </div>
          <button
            className="mode"
            onClick={() => {
              choosePref(2)
              go(3)
            }}
          >
            模型与密钥
          </button>
        </aside>
        <main className="studioMain">
          {task ? (
            <div className="activity" role="status">
              <Crystal place="status" mood="thinking" />
              {task} · {seconds} 秒　可切换栏目，请保留此页
            </div>
          ) : (
            result && (
              <button className="activity" onClick={() => go(6, result)}>
                <Crystal place="status" mood="done" />
                任务完成 · 查看结果 →
              </button>
            )
          )}

          {view === 0 && (
            <Dashboard {...{ task, analyses, pending, data, openInvitation, blocked, go, form, recent }} />
          )}
          {view === 1 && recent}
          {(view === 4 || view === 5) && (
            <Intake
              {...{
                workspace,
                data,
                mail,
                invite,
                view,
                form,
                fill,
                go,
                rules,
                templateRules,
                local,
                onCreated,
              }}
            />
          )}
          {view === 2 && (
            <JobLibrary
              onDeleted={unlinkJob}
              draft={jobs}
              labels={box.localAxes}
              {...{ workspace, data, rules, aiReady }}
            />
          )}
          {view === 3 && (
            <Preferences
              serverAI={box.ai}
              {...{
                workspace,
                motion,
                mail,
                prefTab,
                choosePref,
                go,
                data,
                labelsLocal,
                rules,
                aiReady,
                blocked,
                standards,
                local,
                setRules,
                setCommon,
              }}
            />
          )}
          {entry && session && (
            <div hidden={view !== 6} className="roundDesk single">
              <div className="line taskTitle">
                <div>
                  <button className="crumb" onClick={() => go(0)}>
                    <ArrowLeft />
                    工作台
                  </button>
                  <h1>
                    {entry.name} <span>{entry.job.title}</span>
                  </h1>
                </div>
                {analyses.inline}
              </div>
              <details className="taskInfo">
                <summary>查看简历、岗位与历史材料</summary>
                {entry.resume && (
                  <details>
                    <summary>简历</summary>
                    <p>{entry.resume}</p>
                  </details>
                )}
                {entry.job.jd && (
                  <details>
                    <summary>岗位要求</summary>
                    <p>{entry.job.jd}</p>
                  </details>
                )}
                {(entry.contextText || session.imported) && (
                  <details>
                    <summary>历史反馈与分歧</summary>
                    <Comparison
                      sessions={[{ ...session, imported: entry.contextText || session.imported }]}
                      index={0}
                    />
                  </details>
                )}
              </details>
              {analyses.panel(taskKey(id, index), session, () => go(0)) ?? (
                <Interview
                  key={id + ":" + index}
                  app={{
                    ...entry,
                    current: index,
                    job: { ...(session.job || entry.job), points: session.points },
                    review: session.review,
                    mode: session.mode,
                  }}
                  ai={aiReady}
                  initialAI={useAI}
                  standards={[standards, session.localStandards].filter(Boolean).join("\n")}
                  style={data.style}
                  guard={guard}
                  active={view === 6}
                  locked={blocked}
                  send={work}
                  returnTo={0}
                  returned={() => {}}
                />
              )}
            </div>
          )}
        </main>
        {analyses.alert(data)}
        {toast && (
          <div role="status" className="toast" key={toast}>
            {toast}
            <button aria-label="关闭提示" title="关闭提示" onClick={() => setToast("")}>
              <X />
            </button>
          </div>
        )}
      </div>
    </MotionContext.Provider>
  )
}
