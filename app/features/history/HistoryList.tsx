import { DeleteButton } from "../../shared/DeleteButton"
import { inHistory } from "../../../lib/deletion"
import { useState } from "react"
import { ChevronRight } from "lucide-react"
import { Data, labels } from "../../../lib/domain"
import { useAnalyses } from "../analysis/analysisTasks"

type Props = {
  blocked: boolean
  onDelete: (id: string, round: number) => Promise<void>
  data: Data
  view: number
  query: string
  setQuery: (value: string) => void
  scope: string
  filterHistory: (value: string) => void
  analyses: Pick<ReturnType<typeof useAnalyses>, "label" | "badge">
  go: (view: number, id?: string, index?: number) => void
}
export function HistoryList({
  blocked,
  onDelete,
  data,
  view,
  query,
  setQuery,
  scope,
  filterHistory,
  analyses,
  go,
}: Props) {
  const [pendingOnly, showPending] = useState(false)
  const [phase, setPhase] = useState("")
  const records = data.apps.flatMap((a) =>
    (a.sessions || []).map((s, k) => ({ a, s, k })).filter(({ s }) => inHistory(s)),
  )
  const labeled = records.map((r) => ({ ...r, state: analyses.label(r.a.id, r.k, r.s) }))
  const states = labeled.map((r) => r.state)
  const filter = states.includes(scope) ? scope : "全部"
  const pending = labeled.filter((r) => r.state !== "已完成")
  const phases = Array.from(new Set(pending.map((r) => r.state)))
  const activePhase = phases.includes(phase) ? phase : ""
  const matches =
    view === 0
      ? pendingOnly
        ? pending.filter((r) => !activePhase || r.state === activePhase)
        : labeled.slice(0, 5)
      : labeled.filter(
          ({ a, state }) =>
            (a.name + a.job.title).toLowerCase().includes(query.trim().toLowerCase()) &&
            (filter === "全部" || filter === state),
        )
  return (
    <section className="recentTasks">
      <div className="line">
        {view === 0 ? (
          <div className="homeFilters" role="group" aria-label="工作台面试记录">
            <button aria-pressed={!pendingOnly} onClick={() => showPending(false)}>
              最近使用
            </button>
            <button aria-pressed={pendingOnly} onClick={() => showPending(true)}>
              未完成 <small>{pending.length}</small>
            </button>
          </div>
        ) : (
          <h2>历史记录</h2>
        )}
        {view === 0 ? (
          <>
            {pendingOnly && phases.length > 1 && (
              <select
                className="pendingPhase"
                aria-label="筛选未完成状态"
                value={activePhase}
                onChange={(e) => setPhase(e.target.value)}
              >
                <option value="">全部状态</option>
                {phases.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            )}
            <button onClick={() => go(1)}>查看全部 →</button>
          </>
        ) : (
          <input
            aria-label="搜索"
            placeholder="姓名或岗位"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
      </div>
      {view === 1 && (
        <div className="segBar">
          {["全部", ...Array.from(new Set(states))].map((x) => (
            <button key={x} aria-pressed={filter === x} onClick={() => filterHistory(x)}>
              {x}{" "}
              <small>{x === "全部" ? records.length : states.filter((state) => state === x).length}</small>
            </button>
          ))}
        </div>
      )}
      <div className="card">
        {records.length > 0 && !matches.length && (
          <p className="zero">{view === 0 ? "所有面试都已完成" : "未找到匹配记录"}</p>
        )}
        {!records.length && <p className="zero">完成准备或评价后，记录会出现在这里。</p>}
        {matches.map(({ a, s, k, state }) => (
          <div className="historyItem" key={a.id + ":" + k}>
            <button className="historyLine" onClick={() => go(6, a.id, k)}>
              <strong>{a.name}</strong>
              <span title={a.job.title}>{a.job.title || "未指定岗位"}</span>
              <small>
                {a.task ? new Date(a.created!).toLocaleDateString("zh-CN") : "旧档案 · " + labels[k]}
              </small>
              {analyses.badge(a.id, k, s)}
              <ChevronRight />
            </button>
            {view === 1 && (
              <DeleteButton
                label={
                  "删除面试记录 " +
                  a.name +
                  " " +
                  a.job.title +
                  " " +
                  (a.task ? new Date(a.created!).toLocaleString("zh-CN") : labels[k])
                }
                action="删除面试记录"
                disabled={blocked || state === "分析中"}
                reason={state === "分析中" ? "分析完成后可删除" : undefined}
                message={
                  "将删除「" +
                  a.name +
                  " · " +
                  a.job.title +
                  "」的" +
                  (a.task ? new Date(a.created!).toLocaleString("zh-CN") + " 这场面试" : labels[k]) +
                  "，包括提纲、转录、草稿、评分和反馈。其他面试、岗位模板及单独保存的录音不受影响。删除后无法撤销。"
                }
                onDelete={() => onDelete(a.id, k)}
              />
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
