import { promptUser } from "../../shared/prompt"
import { Button } from "../../shared/Button"

import { useState } from "react"
import { Evidence } from "../analysis/Evidence"
import { headings, sections, noRisk } from "../../../lib/review/feedback"
import { dimensions, dimension } from "../../../lib/preparation/planning"
import { Check, Copy, Download } from "lucide-react"
import type { InterviewState } from "../interview/useInterview"
export function FeedbackPanel({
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
}: InterviewState["feedback"]) {
  const [editing, setEditing] = useState(false)
  if (stage !== 5 || !ready) return null
  const edit = editing && !review.confirmed
  const legacy = !review.sections && !!review.feedback
  const pending = scores.some((n, i) => !n && !review.insufficient?.[i])
  return (
    <div className="feedbackLayout lensReport">
      <section className="card pad">
        <div className="line">
          <h2>{review.confirmed ? "已确认反馈" : "反馈草稿"}</h2>
          {!review.confirmed && (
            <button className="btn" disabled={busy || locked} onClick={() => setEditing(!edit)}>
              {edit ? "预览报告" : "编辑文字"}
            </button>
          )}
        </div>
        <div className="scoreStrip">
          {dimensions.map((d, i) => (
            <button
              key={d}
              disabled={busy || locked}
              title={"返回修改" + d + "评分"}
              onClick={() => {
                setRatingTab(i)
                go(4)
                requestAnimationFrame(() => document.getElementById("rating")?.scrollIntoView())
              }}
            >
              {d}
              <strong>
                {scores[i] ? scores[i] + " / 5" : review.insufficient?.[i] ? "证据不足" : "待评"}
              </strong>
            </button>
          ))}
          <label>
            面试结论
            {review.confirmed ? (
              <strong>{review.decision}</strong>
            ) : (
              <select
                aria-label="面试结论"
                disabled={busy || locked}
                value={review.decision || ""}
                onChange={(e) => grade({ decision: e.target.value })}
              >
                <option value="">请选择</option>
                {["通过", "不通过", "待定"].map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            )}
          </label>
        </div>
        {legacy && !edit ? (
          <p className="finalBody">{review.feedback}</p>
        ) : (
          parts.map((v, i) => {
            if (i === 4 && !edit && v === noRisk) return null
            const evidence =
              i > 0 && i < 4
                ? review.items.filter((f) => points[f.p] && dimension(points[f.p]) === dimensions[i - 1])
                : []
            return (
              <section className="reportBlock" key={i}>
                <h3>{headings[i]}</h3>
                <div>
                  {edit ? (
                    <textarea
                      aria-label={headings[i]}
                      value={i === 4 && v === noRisk ? "" : v}
                      maxLength={12000}
                      disabled={busy || locked}
                      rows={Math.min(10, Math.max(2, v.split("\n").length + 1))}
                      onChange={(e) => {
                        setUndo(undefined)
                        editPart(i, i === 4 && !e.target.value.trim() ? noRisk : e.target.value)
                      }}
                    />
                  ) : (
                    <p>{v || "请补充评价"}</p>
                  )}
                  {!!evidence.length && (
                    <details className="reportSources">
                      <summary>查看依据 · {evidence.length} 项</summary>
                      {evidence.map((f) => (
                        <details key={f.p}>
                          <summary>{points[f.p].name}</summary>
                          <Evidence item={f} lines={lines} />
                        </details>
                      ))}
                    </details>
                  )}
                </div>
              </section>
            )
          })
        )}
        <details className="checker">
          <summary>
            {review.confirmed ? "核对提示" : "提交前检查"} ·{" "}
            {feedbackChecks.length ? feedbackChecks.length + " 项提醒" : "暂无提醒"}
          </summary>
          {feedbackChecks.map((c, k) => (
            <div key={c.label + k}>
              <details className="checkRow" open={k === 0 || undefined}>
                <summary>{c.label}</summary>
                <p>{c.message}</p>
                {c.line && (
                  <details>
                    <summary>
                      {lines[c.line - 1]?.source} · 第 {c.line} 行
                    </summary>
                    <p>{lines[c.line - 1]?.quote}</p>
                  </details>
                )}
                {c.with && !review.confirmed && (
                  <button
                    disabled={busy || locked}
                    className="btn"
                    onClick={() => {
                      const i = c.replace ? parts.findIndex((v) => v.includes(c.replace!)) : 0
                      if (i >= 0)
                        editPart(
                          i,
                          c.replace ? parts[i].replace(c.replace, c.with!) : parts[i] + " " + c.with,
                          true,
                        )
                    }}
                  >
                    {c.replace ? "限定表述" : "补充到反馈"}
                  </button>
                )}
              </details>
            </div>
          ))}
        </details>
        {!review.confirmed && (
          <details>
            <summary>更多操作</summary>
            <div className="buttons">
              {["简洁", "详实"].map((t) => (
                <button
                  key={t}
                  className="btn"
                  disabled={busy || locked}
                  onClick={async () => {
                    if (
                      (legacy || review.custom?.some(Boolean)) &&
                      !(await promptUser({
                        title: "重写反馈？",
                        message: "将根据当前证据重写五个栏目，完成后可撤销。",
                        action: "重写反馈",
                      }))
                    )
                      return
                    writeParts(
                      sections(points, review, t),
                      parts.map(() => false),
                    )
                  }}
                >
                  {t === "简洁" ? "精简反馈" : "补充证据"}
                </button>
              ))}
              {undo && (
                <button
                  onClick={() => {
                    setReview({ ...undo, confirmed: false })
                    setUndo(undefined)
                    setDirty(true)
                    setCopied("")
                  }}
                >
                  撤销改写
                </button>
              )}
            </div>
          </details>
        )}
        {!review.confirmed && (pending || !review.decision) && (
          <p className="hint">
            {pending ? "点击上方维度补充评分或标记证据不足。" : ""}
            {!review.decision ? "请选择面试结论。" : ""}
          </p>
        )}
        <div className="buttons" hidden={review.confirmed}>
          <button disabled={busy || locked} className="btn" onClick={() => run("save")}>
            保存草稿
          </button>
          <button
            className="btn primary"
            disabled={
              busy ||
              locked ||
              review.confirmed ||
              scores.some((v, i) => !v && !review.insufficient?.[i]) ||
              !review.decision ||
              parts.some((v) => !v.trim())
            }
            onClick={() => run("save", true)}
          >
            <Check />
            确认反馈
          </button>
        </div>
        {review.confirmed && (
          <div className="buttons">
            <Button variant="primary" onClick={() => copy(review.feedback, "body")}>
              <Copy />
              {copied === "body" ? "正文已复制" : "复制反馈正文"}
            </Button>
            <Button onClick={() => copy(full, "full")}>
              <Copy />
              {copied === "full" ? "报告已复制" : "复制完整报告"}
            </Button>
            <Button
              onClick={() => {
                setReview({ ...review, confirmed: false })
                setDirty(true)
                setCopied("")
                setEditing(true)
                setEdited(true)
              }}
            >
              编辑反馈
            </Button>
            <Button onClick={download}>
              <Download />
              导出文本
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}
