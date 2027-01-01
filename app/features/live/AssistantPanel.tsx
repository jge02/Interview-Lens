import { Button } from "../../shared/Button"

import { dimension } from "../../../lib/preparation/planning"
import { Send, Sparkles } from "lucide-react"
import { stamp } from "../../../lib/live/live"
import type { LiveState } from "./useLive"
export function AssistantPanel({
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
}: LiveState["assistant"]) {
  return (
    <section className="assistantSide">
      <div className="sideTitle">
        <h2>智能助手</h2>
        <div className="helperTabs">
          {["简历", "岗位", "全部提纲"].map((t) => (
            <button
              key={t}
              aria-pressed={reference === t}
              onClick={() => showReference(reference === t ? "" : t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      {reference && (
        <div className="quickRead">
          {reference === "简历" ? (
            <>
              <b>{session?.overview?.intro}</b>
              <p>{app.resume || "未提供简历"}</p>
            </>
          ) : reference === "岗位" ? (
            <>
              <b>{app.job.title}</b>
              <p>{[app.job.jd, ...(app.job.criteria || [])].filter(Boolean).join("\n")}</p>
            </>
          ) : (
            order.map((i, n) => (
              <button
                key={i}
                className="outlinePick"
                aria-current={cursor === n ? "step" : undefined}
                onClick={() => {
                  chooseQuestion(n)
                  showReference("")
                }}
              >
                {n + 1}. {points[i].ask}
              </button>
            ))
          )}
        </div>
      )}
      <div className="leadQuestion">
        <div className="questionBar">
          <small>
            当前问题　·　{dimension(active)}
            {active.axis ? " · " + active.name : ""}
          </small>
          <div className="questionNav">
            <button onClick={() => chooseQuestion(prevIndex)}>← 上一题</button>
            <span>{cursor < core.length ? cursor + 1 + " / " + core.length : "补充题"}</span>
            <button title="Alt + Shift + N" onClick={() => chooseQuestion(nextIndex)}>
              下一题 →
            </button>
          </div>
        </div>
        <h3 className="motionQuestion" key={cursor} data-reverse={reverse}>
          {active.ask}
        </h3>
      </div>
      <div className="response" aria-live="polite">
        {basis && !reply && <small className="followBasis">依据 · {basis}</small>}
        {loading ? (
          <p className="motionLoading">正在整理…</p>
        ) : reply ? (
          <>
            <small>你问　{asked}</small>
            <p className="motionAnswer" key={reply}>
              {reply}
            </p>
          </>
        ) : primary ? (
          <div className="nextPrompt motionAnswer" key={primary}>
            <small>建议追问</small>
            <h3>{primary}</h3>
          </div>
        ) : (
          <p className="followHint">
            {selectedRow
              ? "将针对选中的回答追问"
              : canAsk
                ? "将针对最近一轮问答追问，也可在转录中选中一段回答。"
                : "收到候选人回答后，可手动生成追问。"}
          </p>
        )}
      </div>
      {assistantError && <p role="alert">{assistantError}</p>}
      {selectedRow && (
        <button className="selectedTurn" disabled={loading} onClick={() => focusRow(undefined)}>
          已选 {stamp(selectedRow.time)} · {selectedRow.text.slice(0, 22)}　取消 ×
        </button>
      )}
      <div className="liveSettings">
        <Button
          variant="primary"
          title="Alt + Shift + Q"
          disabled={loading || !canAsk}
          onClick={() => void generate()}
        >
          <Sparkles size={15} />
          智能追问
        </Button>
        <small className="followKey">Alt + Shift + Q</small>
        <small className="chatNote">{cloud ? "Chat 不计入转录" : "本地规则追问"}</small>
      </div>
      <form
        className="chatInput"
        onSubmit={(e) => {
          e.preventDefault()
          if (question.trim()) void generate(question.trim())
        }}
      >
        <input
          aria-label="向 AI 提问"
          maxLength={1200}
          value={question}
          disabled={!cloud || loading}
          onChange={(e) => typeChat(e.target.value)}
          placeholder={cloud ? "例如，这段回答还有什么需要核实？" : "请在「模型与密钥」启用 DeepSeek"}
        />
        <Button variant="primary" disabled={!cloud || loading || !question.trim()}>
          <Send size={14} />
          发送
        </Button>
      </form>
    </section>
  )
}
