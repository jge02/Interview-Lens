import { Button } from "../../shared/Button"

import { useState } from "react"
import { evidenceStates } from "../../../lib/review/perspective"
import Scorecard from "../analysis/scorecard"
import type { InterviewState } from "../interview/useInterview"
export function ReviewPanel({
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
}: InterviewState["scoring"]) {
  return (
    <>
      {stage === 4 && ready && !!review.inferred?.length && (
        <p className="speakerCheck">
          AI 识别了 {review.inferred.length} 行发言。
          <Button
            onClick={() => {
              viewRecord(true)
              go(3)
            }}
          >
            核对材料
          </Button>
        </p>
      )}
      {stage === 4 && ready && (
        <Scorecard
          initialTab={ratingTab}
          review={review}
          points={points}
          grade={grade}
          disabled={busy || locked}
          standards={standards}
          renderDetails={(f) => {
            const i = f.p,
              pt = points[i]
            return (
              <div className="expanded">
                {(pt.source || (!direct && pt.ask)) && (
                  <details className="quote">
                    <summary>问题与简历线索</summary>
                    {!direct && pt.ask && (
                      <p>
                        <small>面试问题</small>
                        {pt.ask}
                      </p>
                    )}
                    {pt.source && (
                      <p>
                        <small>简历</small>
                        {pt.source}
                      </p>
                    )}
                  </details>
                )}
                {!!f.quote && (
                  <button
                    className="btn removeRef"
                    disabled={busy || locked}
                    onClick={() =>
                      change(i, {
                        line: 0,
                        quote: "",
                        otherLine: undefined,
                        level: 0,
                        reason: "已移除不相关引用。",
                      })
                    }
                  >
                    移除引用
                  </button>
                )}
                <div className="factDecision">
                  <ReasonEditor
                    value={f.reason}
                    disabled={busy || locked}
                    update={(reason) => change(i, { reason })}
                  />
                  <div className="verdictOptions" role="group" aria-label="判断结果">
                    {[2, 1, 3, 0].map((n) => (
                      <button
                        key={n}
                        className={"level" + n}
                        disabled={busy || locked || (!f.quote && n > 0)}
                        aria-pressed={n === f.level}
                        onClick={() => change(i, { level: n })}
                      >
                        {evidenceStates[n]}
                      </button>
                    ))}
                  </div>
                  {!f.quote && <small>暂无可引用的回答，不能据此判断能力。</small>}
                </div>
              </div>
            )
          }}
          actions={
            <>
              <Button disabled={busy || locked || !dirty} onClick={() => run("save")}>
                保存草稿
              </Button>
            </>
          }
          trace={
            <>
              <details
                className={
                  "analysisTrace compactTrace" + (analysis?.called && !analysis.accepted ? " attention" : "")
                }
              >
                <summary>
                  {analysis ? (
                    <>
                      {analysis.called
                        ? "DeepSeek 采用 " + analysis.accepted + "/" + items.length + " 项"
                        : "本地分析"}{" "}
                      · {analysis.speakerCount} 条原话 ·{" "}
                      {lines.filter((l) => l.speaker && !l.source.includes("转录")).length} 条间接记录
                    </>
                  ) : (
                    "旧报告 · 查看分析来源"
                  )}
                  <span>分析详情</span>
                </summary>
                {analysis ? (
                  <>
                    {analysis.timing && (
                      <p>
                        服务端处理 {(analysis.timing.totalMs / 1000).toFixed(1)} 秒 · 其中模型请求{" "}
                        {(analysis.timing.modelMs / 1000).toFixed(1)} 秒（{analysis.timing.attempts} 次）
                      </p>
                    )}
                    {analysis.message && <p>{analysis.message}</p>}
                    {items.map(
                      (f, i) =>
                        f.fallback && (
                          <p key={i}>
                            {points[i].name} · {f.fallback}
                          </p>
                        ),
                    )}
                  </>
                ) : (
                  <div>
                    当前识别到 {lines.filter((r) => r.speaker).length} 条{notes ? "笔记" : "候选人发言"}
                    。旧报告未记录逐项来源。
                  </div>
                )}
                <Button
                  aria-label="查看面试记录"
                  onClick={() => {
                    viewRecord(true)
                    go(3)
                  }}
                >
                  查看面试记录
                </Button>
                <small>
                  采用项数包含未找到证据的问题。信息不足不代表能力不足。第二视角结合分析线索与本地规则，仅供核对，不会改分。
                </small>
              </details>
            </>
          }
        />
      )}
    </>
  )
}
function ReasonEditor({
  value,
  disabled,
  update,
}: {
  value: string
  disabled: boolean
  update: (reason: string) => void
}) {
  const [editing, setEditing] = useState(false)
  return (
    <>
      <div className="verdictHead">
        <strong>你的判断</strong>
        <button aria-expanded={editing} onClick={() => setEditing(!editing)}>
          编辑理由
        </button>
      </div>
      {editing && (
        <textarea
          aria-label="判断理由"
          maxLength={800}
          disabled={disabled}
          value={value}
          onChange={(e) => update(e.target.value)}
        />
      )}
    </>
  )
}
