import { promptUser } from "../../shared/prompt"
import { useLayoutEffect, useMemo, useState } from "react"
import { Button } from "../../shared/Button"

import { Plus } from "lucide-react"
import { validTurn, inView, formatTurns, stamp, type Turn } from "../../../lib/live/live"
import type { LiveState } from "./useLive"
export function TranscriptPanel({
  incoming,
  editing,
  setEditing,
  rows,
  only,
  setOnly,
  effective,
  shown,
  selectedRow,
  focusRow,
  preview,
  state,
  warn,
  loading,
  elapsed,
  tick,
  list,
  running,
  busy,
  edit,
}: LiveState["transcript"]) {
  // Capture identities, since the two audio channels can finish out of order.
  const [pausedAt, pauseAt] = useState<Set<Turn> | null>(null)
  const unread = useMemo(() => {
    if (!pausedAt) return 0
    return rows.filter((r) => !pausedAt.has(r) && validTurn(r) && inView(r.role, only)).length
  }, [pausedAt, rows, only])
  useLayoutEffect(() => {
    const el = list.current
    if (el && running && !editing && !pausedAt) el.scrollTop = el.scrollHeight
  }, [list, running, editing, pausedAt, shown, preview])
  function changeEditing(value: boolean) {
    pauseAt(null)
    setEditing(value)
  }
  return (
    <section className="transcriptSide">
      <div className="sideTitle">
        <h2>实时转录</h2>
        <select
          className="speechView"
          aria-label="转录显示范围"
          value={only ? "candidate" : "all"}
          disabled={editing}
          onChange={(e) => {
            pauseAt(null)
            setOnly(e.target.value === "candidate")
          }}
        >
          <option value="all">全部对话</option>
          <option value="candidate">仅候选人</option>
        </select>
      </div>
      <div className="liveGrid">
        <section
          ref={list}
          tabIndex={0}
          aria-label="转录内容"
          onScroll={({ currentTarget: el }) => {
            if (editing) return
            if (el.scrollHeight - el.scrollTop - el.clientHeight <= 12) pauseAt(null)
            else if (!pausedAt) pauseAt(new Set(rows))
          }}
        >
          {!editing && !shown.length && (
            <p className="transcriptEmpty">
              {only
                ? "等待候选人发言，面试官提问仍会记录。"
                : running
                  ? "正在聆听，发言后会显示转录…"
                  : rows.length
                    ? "暂无有效发言，可校对原始片段。"
                    : "开始面试后，这里会显示双方发言。"}
            </p>
          )}
          {!busy && editing ? (
            <>
              <Button onClick={() => changeEditing(false)}>完成校对</Button>
              {rows.map((r, i) => (
                <article key={i}>
                  <small>
                    {stamp(r.time)}　{r.text && !validTurn(r) ? "已过滤" : ""}
                  </small>
                  <select
                    aria-label="发言人"
                    value={r.role}
                    onChange={(e) =>
                      edit(
                        rows.map((x, n) =>
                          n === i ? { ...x, manual: true, role: e.target.value as Turn["role"] } : x,
                        ),
                      )
                    }
                  >
                    {["待核对", "面试官", "候选人"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <textarea
                    aria-label="发言内容"
                    placeholder="空白内容不会计入分析"
                    value={r.text}
                    onChange={(e) => edit(rows.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)))}
                  />
                </article>
              ))}
            </>
          ) : (
            shown.map((r, i) => (
              <article key={i} data-incoming={r.parts[0] === incoming} data-selected={selectedRow === r}>
                {r.role !== "面试官" && (
                  <button
                    className="useTurn"
                    disabled={loading}
                    aria-pressed={selectedRow === r}
                    onClick={() => focusRow(selectedRow === r ? undefined : r)}
                  >
                    {selectedRow === r ? "取消选中" : "选中此段"}
                  </button>
                )}
                <small>{stamp(r.time)}　</small>
                <b>{r.role}</b>
                {busy ? (
                  <p>{r.text}</p>
                ) : (
                  <button
                    className="editSpeech"
                    title="点击校对原始片段"
                    onClick={() => {
                      changeEditing(true)
                      requestAnimationFrame(() =>
                        list.current?.querySelectorAll("textarea")[rows.indexOf(r.parts[0])]?.focus(),
                      )
                    }}
                  >
                    {r.text}
                  </button>
                )}
              </article>
            ))
          )}
          {running &&
            Object.entries(preview).map(([r, t]) =>
              t && inView(r, only) ? (
                <p key={r}>
                  {r} · 识别中　{t}
                </p>
              ) : null,
            )}
          {!busy && !editing && rows.length > effective.length && (
            <Button onClick={() => changeEditing(true)}>校对原始片段</Button>
          )}
          {!busy && (
            <Button
              onClick={() => {
                changeEditing(true)
                edit([...rows, { time: Math.max(elapsed, rows.at(-1)?.time || 0), role: "候选人", text: "" }])
                requestAnimationFrame(() =>
                  list.current?.querySelector<HTMLTextAreaElement>("article:last-of-type textarea")?.focus(),
                )
              }}
            >
              <Plus size={14} />
              补录发言
            </Button>
          )}
        </section>
        {pausedAt && !editing && rows.length > 0 && (
          <button
            className="resumeTranscript"
            onClick={() => {
              pauseAt(null)
              if (list.current) list.current.scrollTop = list.current.scrollHeight
            }}
          >
            ↓ {unread ? unread + " 条新发言" : "回到最新"}
          </button>
        )}
      </div>
      {!busy && rows.length > 0 && (
        <Button
          onClick={async () => {
            if (
              await promptUser({
                title: "清空转录草稿？",
                message: "将清空本次未提交的转录草稿，已保存的面试材料不受影响。",
                action: "清空草稿",
                destructive: true,
              })
            ) {
              changeEditing(false)
              edit([])
              state("准备")
              tick(0)
              warn("")
            }
          }}
        >
          清空草稿
        </Button>
      )}
      <Button
        disabled={!rows.length}
        onClick={() => {
          const a = document.createElement("a")
          a.href = URL.createObjectURL(new Blob([formatTurns(rows)], { type: "text/plain" }))
          a.download = "面试转录.txt"
          a.click()
          setTimeout(() => URL.revokeObjectURL(a.href), 3000)
        }}
      >
        导出转录
      </Button>
    </section>
  )
}
