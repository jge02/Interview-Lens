"use client"
import type { Finding } from "../../../lib/review/evidence"
import type { split } from "../../../lib/materials/transcript"
import { reasonGroups } from "../../../lib/review/perspective"

type Rows = ReturnType<typeof split>
const labels = { shown: "已说明", missing: "未说明", conflict: "待核实", note: "补充说明" }
function Citation({ lines, line, excerpt }: { lines: Rows; line: number; excerpt?: string }) {
  const row = lines[line - 1]
  if (!row) return null
  const value = row.quote
  const index = excerpt && value.indexOf(excerpt) === value.lastIndexOf(excerpt) ? value.indexOf(excerpt) : -1
  const end = index + (excerpt?.length || 0)
  const before = value.slice(0, index)
  const after = value.slice(end)
  const highlight = index >= 0 ? <mark>{excerpt}</mark> : null
  return (
    <div className="sourceClip">
      {highlight && (
        <div>
          {before.length > 22 ? "…" : ""}
          {before.slice(-22)}
          {highlight}
          {after.slice(0, 22)}
          {after.length > 22 ? "…" : ""}
        </div>
      )}
      <details
        data-line={line}
        onToggle={(e) => {
          if (e.currentTarget.open)
            e.currentTarget.querySelector("mark")?.scrollIntoView({ block: "nearest" })
        }}
      >
        <summary>
          {row.source} · 第 {line} 行 · {highlight ? "上下文" : "查看原文"}
        </summary>
        {lines.slice(Math.max(line - 2, 0), line + 1).map((r) => (
          <div key={r.line} className={r.line === line ? "focusLine" : "nearLine"}>
            {r.line === line && highlight ? (
              <>
                {before}
                {highlight}
                {after}
              </>
            ) : (
              r.quote
            )}
          </div>
        ))}
      </details>
    </div>
  )
}
export function Evidence({ item, lines }: { item: Finding; lines: Rows }) {
  const groups = reasonGroups(item.reason)
  const refs = [item.line, item.otherLine].filter((n): n is number => !!n && !!lines[n - 1]?.speaker)
  const proofs = (item.proofs || []).filter(
    (p) =>
      refs.includes(p.line) &&
      lines[p.line - 1].body.includes(p.excerpt) &&
      lines[p.line - 1].quote.includes(p.excerpt) &&
      [...groups.shown, ...groups.conflict, ...groups.note].includes(p.claim),
  )
  return (
    <div className="factGroups">
      {(Object.keys(labels) as (keyof typeof labels)[]).map(
        (k) =>
          groups[k].length > 0 && (
            <section key={k} className={"factGroup " + k}>
              <b>{labels[k]}</b>
              <ul className="factBullets">
                {groups[k].map((t, i) => {
                  const matches = proofs.filter((p) => p.claim === t && k !== "missing")
                  return (
                    <li key={i}>
                      {t}
                      {matches.length > 0 && (
                        <div className="clipGrid">
                          {matches.map((p, j) => (
                            <Citation key={j} lines={lines} {...p} />
                          ))}
                        </div>
                      )}
                      {k === "conflict" && matches.length < 2 && (
                        <small>对照摘录不完整，请核对原始材料。</small>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ),
      )}
      {refs
        .filter((n) => !proofs.some((p) => p.line === n))
        .map((n) => (
          <Citation key={n} lines={lines} line={n} />
        ))}
    </div>
  )
}
