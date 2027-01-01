import { Button } from "../../shared/Button"

import { dimensions, dimension } from "../../../lib/preparation/planning"
import { priorities } from "../../../lib/review/evidence"
import type { InterviewState } from "../interview/useInterview"
export function QuestionList({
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
}: InterviewState["questions"]) {
  const detail = (i: number) => (
    <div className="guidance">
      {!direct && points[i].why && (
        <p>
          <b>为什么问</b>
          {points[i].why}
        </p>
      )}
      <p>
        <b>{direct ? "核对要点" : "回答要点"}</b>
        {points[i].tip}
      </p>
      {points[i].source && (
        <p>
          <b>简历原文</b>
          {points[i].source}
        </p>
      )}
    </div>
  )
  return (
    <>
      {stage === 2 && !direct && (
        <div className="evidenceTools">
          <h2>核心问题 · {shown} 道</h2>
        </div>
      )}
      {stage === 2 && !direct && points.some((p) => p.axis) && (
        <details className="card pad">
          <summary>本场考察点 · 查看题目归属</summary>
          {dimensions.map((d) => (
            <p key={d}>
              <b>{d}</b>　
              {points
                .filter((p) => p.criterion && p.group === d)
                .map((p) => {
                  const n = sequence
                    .slice(0, shown)
                    .flatMap(({ pt }, i) => (pt.axis === p.axis && pt.group === d ? [i + 1] : []))
                  return p.name + (n.length ? "（第 " + n.join("、") + " 题）" : "")
                })
                .join(" · ")}
            </p>
          ))}
          <small>每题主要考察一项。同一段回答可为多项提供证据。未列题号的项目可在面试中按需补问。</small>
        </details>
      )}
      {stage !== 2 ? null : direct ? (
        <section className="card pad direct">
          <h2>本场考察点</h2>
          <p>已根据岗位整理考察点，可直接前往面试记录确认材料。</p>
          {dimensions.map((d) => (
            <div key={d}>
              <b>{d}</b>
              <p>
                {points
                  .filter((p) => dimension(p) === d && (!points.some((t) => t.axis) || p.criterion))
                  .map((p) => p.name)
                  .join(" · ")}
              </p>
            </div>
          ))}
        </section>
      ) : (
        sequence.map(({ pt, i }, rank) => {
          if (!extra && rank >= shown && !answers[i] && !writing.includes(i)) return null
          return (
            <section
              className="card question prepCard"
              id={"prep-question-" + i}
              tabIndex={-1}
              key={"prep" + i}
            >
              <div className="line">
                <small>
                  <b className="qNumber">{questionNo(i)}</b>
                  <span className="topicTag">{dimension(pt)}</span> {(!pt.fixed || pt.axis) && pt.name}
                </small>
                <span className={"priority p" + pt.priority}>
                  {pt.fixed ? "岗位必问" : pt.priority === 1 ? "优先" : priorities[pt.priority || 1]}
                </span>
              </div>
              <h3>{pt.ask}</h3>
              <div className="noteActions">
                {app.task &&
                  !pt.fixed &&
                  rank < shown &&
                  hiddenCount > 0 &&
                  !answers[i] &&
                  !writing.includes(i) && <button onClick={() => replaceQuestion(rank)}>换一道</button>}
                {!pt.fixed && hiddenCount === 0 && !answers[i] && !writing.includes(i) && (
                  <button
                    onClick={() => alternate((a) => (a.includes(i) ? a.filter((n) => n !== i) : [...a, i]))}
                  >
                    {alternates.includes(i) ? "恢复原题" : "换一道"}
                  </button>
                )}
                {!answers[i] && !writing.includes(i) && (
                  <button disabled={busy || locked} onClick={() => writeAt([...writing, i])}>
                    ＋ 记回答
                  </button>
                )}
              </div>
              <details>
                <summary>查看回答要点与依据</summary>
                {detail(i)}
              </details>
              {(!!answers[i] || writing.includes(i)) && (
                <textarea
                  className="answerNote"
                  autoFocus={writing.includes(i) && !answers[i]}
                  onFocus={(e) => e.currentTarget.scrollIntoView({ block: "nearest" })}
                  disabled={busy || locked}
                  aria-label={pt.name + "笔记"}
                  maxLength={2000}
                  rows={1}
                  placeholder="记几个关键词即可"
                  value={answers[i] || ""}
                  onBlur={() => writeAt((prev) => prev.filter((k) => k !== i))}
                  onChange={(e) => editNotes(answers.map((v, k) => (k === i ? e.target.value : v)))}
                />
              )}
            </section>
          )
        })
      )}
      {stage === 2 && !direct && (
        <>
          {hiddenCount > 0 && (
            <button className="btn full" onClick={() => expand(!extra)}>
              {extra ? "收起备选问题" : "查看 " + hiddenCount + " 道备选问题"}
            </button>
          )}
          <div className="prepProceed">
            <small>
              {noteCount > 0 ? "已记 " + noteCount + " 条 · " : ""}
              {list.length ? "已保存 " + list.length + " 份材料" : "也可从面试记录导入已有转录"}
            </small>
            <Button
              variant="primary"
              disabled={busy || locked}
              onClick={() => {
                viewRecord(false)
                go(3)
              }}
            >
              进入实时面试 →
            </Button>
          </div>
        </>
      )}
    </>
  )
}
