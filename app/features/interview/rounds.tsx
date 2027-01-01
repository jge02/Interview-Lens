"use client"
import type { Session } from "../../../lib/domain"
import { history, dimensions } from "../../../lib/preparation/planning"

function compareRows(sessions: Session[], i: number) {
  return sessions.slice(0, i + 1).flatMap((s) => {
    const rows: { label: string; scores: number[]; decision: string; text: string }[] = []
    const v = s.review
    if (v?.confirmed)
      rows.push({ label: "当前反馈", scores: v.scores || [], decision: v.decision || "", text: v.feedback })
    for (const chunk of (s.imported || "").split(/(?=面试官[：:])/)) {
      if (!chunk.trim()) continue
      const triple = chunk.match(/([1-5])\s*[/／]\s*([1-5])\s*[/／]\s*([1-5])/)
      const scores = dimensions.map((name, n) =>
        Number(chunk.match(new RegExp(name + "\\s*[：:]?\\s*([1-5])(?!\\d)"))?.[1] || triple?.[n + 1] || 0),
      )
      const decision = chunk.match(/不通过|通过|待定/)?.[0] || ""
      if (!scores.some(Boolean) && !decision && !chunk.includes("反馈：") && chunk !== (s.imported || ""))
        continue
      rows.push({
        label: "评价 · " + (chunk.match(/面试官[：:]\s*([^，,。\s]+)/)?.[1] || "Moka"),
        scores,
        decision,
        text: chunk.trim(),
      })
    }
    return rows
  })
}
export function Comparison({ sessions, index }: { sessions: Session[]; index: number }) {
  const rows = compareRows(sessions, index)
  const gaps = dimensions.filter((_, n) => {
    const scores = rows.map((r) => r.scores[n]).filter(Boolean)
    return Math.max(...scores) - Math.min(...scores) >= 2
  })
  const mixed = new Set(rows.map((x) => x.decision).filter(Boolean)).size > 1
  const themes = history(sessions, index + 1)
  const repeated = Array.from(new Set(themes.map((t) => t.name))).filter(
    (name) => new Set(themes.filter((t) => t.name === name).map((t) => t.round)).size > 1,
  )
  return (
    <div className="comparison">
      <h3>评价对照</h3>
      <p>仅展示已确认的评价与导入内容。分差按最高和最低分计算，跨轮考察重点可能不同。</p>
      {rows.length === 0 ? (
        <p>还没有可对照的评价。</p>
      ) : (
        <>
          <div className="matrix">
            {["来源", ...dimensions, "结论"].map((x) => (
              <b key={x}>{x}</b>
            ))}
            {rows.map((r, k) => (
              <div className="matrixRow" key={k}>
                <strong>{r.label}</strong>
                {dimensions.map((d, n) => (
                  <span key={d} className={gaps.includes(d) ? "accent" : ""}>
                    {r.scores[n] || "—"}
                  </span>
                ))}
                <span>{r.decision || "—"}</span>
              </div>
            ))}
          </div>
          {(mixed || gaps.length > 0) && (
            <p className="caution">
              {mixed ? "结论不一致。" : ""}
              {gaps.length > 0 && gaps.join("、") + "相差至少 2 分。"}请结合下方原文核对，不自动合并结论。
            </p>
          )}
          {rows.map((r, k) => (
            <details key={k}>
              <summary>{r.label} · 查看反馈原文</summary>
              <p>{r.text}</p>
            </details>
          ))}
        </>
      )}
      {repeated.length > 0 && <p>多轮涉及　{repeated.join("、")}</p>}
      {dimensions.map((d) => {
        const checked = sessions
          .slice(0, index + 1)
          .some((s) => s.review?.items.some((f) => f.level === 2 && s.points[f.p].group === d))
        return checked ? null : <p key={d}>{d} · 暂无符合要点的已定位回答</p>
      })}
    </div>
  )
}
