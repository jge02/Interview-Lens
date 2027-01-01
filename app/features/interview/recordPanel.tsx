import { Button } from "../../shared/Button"

import { useState } from "react"
import type { Session, InterviewRecord } from "../../../lib/domain"
import {
  visibleRecord,
  analysisInput,
  currentSource,
  importRecord,
  reportSource,
  turnPattern,
} from "../../../lib/materials/records"
import { transcript, materialType } from "../../../lib/materials/transcript"
import { classify } from "../../../lib/providers/assistant"
import { stamp } from "../../../lib/live/live"
import { FileText, Plus, CheckCircle2 } from "lucide-react"

type Props = {
  session: Session
  list: InterviewRecord[]
  selected: string
  busy: boolean
  ai: boolean
  store: (rows: InterviewRecord[], selected: string) => Promise<boolean>
  analyze: (record: InterviewRecord) => void
}
function stats(record: InterviewRecord) {
  const lines = visibleRecord(record)
    .split(/\r?\n/)
    .map((l) => l.match(turnPattern))
  const count = (role: string) => lines.filter((m) => m?.[2] === role && m[4].trim()).length
  return [count("面试官"), count("候选人"), count("待核对")]
}
export default function RecordPanel({ session, list, selected, busy, ai, store, analyze }: Props) {
  const [draft, edit] = useState<InterviewRecord>()
  const [reading, read] = useState(false),
    [msg, warn] = useState("")
  const [choosing, choose] = useState("")
  const item = list.find((r) => r.id === (choosing || selected)) || list[0]
  const locked = busy || reading
  const previous = list.find((r) => r.id === reportSource(session))
  const ready = !!session.review?.items.length
  const live = item?.kind === "实时转录"
  const counts = live ? stats(item) : []
  const content = item ? visibleRecord(item) : ""
  const missing = item && (live || item.kind === "面试转录") && !transcript(content).count
  const editing = draft && list.find((r) => r.id === draft.id)
  const duplicate = (r: InterviewRecord) => list.some((l) => l.id !== r.id && l.body.trim() === r.body.trim())
  const save = async (rows: InterviewRecord[], id: string) => {
    warn("")
    if (rows.some((r) => classify(r.name, r.body) === "本地标准"))
      return warn("检测到内部标准，未保存为面试记录。")
    if (rows.some(duplicate)) return warn("相同内容已存在，请直接选择已有材料。")
    if (!rows.length) choose(id)
    try {
      if (await store(rows, id)) edit(undefined)
      else warn("保存失败，请检查材料后重试。")
    } finally {
      choose("")
    }
  }
  async function files(files: File[]) {
    if (!files.length || locked || draft) return
    read(true)
    warn("")
    try {
      const { readResume } = await import("../../../lib/materials/readers")
      const rows: InterviewRecord[] = []
      for (const file of files) {
        const body = (await readResume(file, () => {})).trim()
        if (!body) throw Error("未能读取文件，请粘贴文字。")
        if (rows.some((r) => r.body === body)) continue
        rows.push(importRecord(file.name, body, classify(file.name, body)))
      }
      await save(rows, item?.id || rows[0].id)
    } catch (e) {
      warn(e instanceof Error ? e.message : "无法读取文件。")
    } finally {
      read(false)
    }
  }
  const lines = draft?.body.split(/\r?\n/) || []
  function updateLine(i: number, body: string, role?: string) {
    if (!draft) return
    const m = lines[i].match(turnPattern)
    if (!m) return
    lines[i] = m[1] + (role || m[2]) + m[3] + body.replace(/[\r\n]+/g, " ")
    edit({
      ...draft,
      body: lines.join("\n"),
      manual: role ? [...new Set([...(draft.manual || []), i])] : draft.manual,
    })
  }
  return (
    <section
      className="card pad recordPanel"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void files(Array.from(e.dataTransfer.files))
      }}
    >
      {live && (
        <div className="recordSummary">
          <CheckCircle2 size={18} />
          <strong>面试已结束</strong>
          <span>时长 {stamp(item.duration || 0)}</span>
          <span>面试官 {counts[0]} 条</span>
          <span>候选人 {counts[1]} 条</span>
          {!!counts[2] && <span>待核对 {counts[2]} 条</span>}
        </div>
      )}
      <div className="line">
        <h2>选择用于分析的材料</h2>
        <small>仅分析选中的一份</small>
      </div>
      {list.map((r, i) => (
        <div className="recordRow" data-selected={item.id === r.id} key={r.id}>
          <label>
            <input
              type="radio"
              name="recordChoice"
              checked={item.id === r.id}
              disabled={locked || !!draft}
              onChange={() => void save([], r.id)}
            />
            <b>{r.name}</b>
            <small>
              {r.kind === "实时转录" ? stamp(r.duration || 0) : r.kind} · {r.body.length.toLocaleString()} 字
            </small>
          </label>
          <Button
            aria-label={"查看第 " + (i + 1) + " 份材料"}
            disabled={locked || !!draft}
            onClick={() => {
              edit(r)
              warn("")
            }}
          >
            查看
          </Button>
        </div>
      ))}
      {!list.length && <p>粘贴文字或拖入转录、AI 摘要、会议笔记，也可以切换到实时面试。</p>}
      {!draft ? (
        <div className="recordActions">
          <Button
            disabled={locked}
            onClick={() => {
              warn("")
              edit(importRecord("", "", "面试转录"))
            }}
          >
            <Plus size={16} />
            粘贴材料
          </Button>
          <label className="btn file">
            <FileText size={16} />
            {reading ? "读取中…" : "添加文件"}
            <input
              type="file"
              hidden
              multiple
              disabled={locked}
              accept=".txt,.srt,.vtt,.md,.csv,.json,.pdf,.docx,.jpg,.jpeg,.png,.webp"
              onChange={(e) => {
                void files(Array.from(e.target.files || []))
                e.target.value = ""
              }}
            />
          </label>
        </div>
      ) : (
        <div className="recordEdit">
          <div className="line">
            <input
              aria-label="材料名称"
              maxLength={300}
              value={draft.name}
              onChange={(e) => edit({ ...draft, name: e.target.value })}
            />
            {draft.kind !== "实时转录" && (
              <select
                aria-label="材料类别"
                value={draft.kind}
                onChange={(e) => edit({ ...draft, kind: e.target.value as InterviewRecord["kind"] })}
              >
                {["面试转录", "AI 摘要", "会议笔记"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
          </div>
          {draft.kind === "实时转录" && visibleRecord(draft) !== draft.body && (
            <small>以下包含被过滤的原始片段，可校对后重新用于分析。</small>
          )}
          {draft.kind === "实时转录" ? (
            <div className="recordLines">
              {lines.map((l, i) => {
                const m = l.match(turnPattern)
                return m ? (
                  <div key={i}>
                    <small>{m[1]}</small>
                    <select
                      aria-label="发言人"
                      value={m[2]}
                      onChange={(e) => updateLine(i, m[4], e.target.value)}
                    >
                      {["候选人", "面试官", "待核对"].map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                    <textarea
                      aria-label="发言内容"
                      rows={2}
                      value={m[4]}
                      onChange={(e) => updateLine(i, e.target.value)}
                    />
                  </div>
                ) : null
              })}
            </div>
          ) : (
            <textarea
              aria-label="面试材料"
              rows={9}
              value={draft.body}
              placeholder="粘贴转录、AI 摘要或会议笔记…"
              onChange={(e) => {
                const body = e.target.value,
                  kind = !draft.body && !editing ? materialType(body) : draft.kind
                edit({ ...draft, body, kind, name: !draft.body && !editing ? kind : draft.name })
              }}
            />
          )}
          <div className="recordActions">
            <Button
              disabled={locked}
              onClick={() => {
                edit(undefined)
                warn("")
              }}
            >
              关闭
            </Button>
            {editing && (
              <Button
                onClick={() => {
                  const file = document.createElement("a")
                  file.href = URL.createObjectURL(
                    new Blob([draft.body], { type: "text/plain;charset=utf-8" }),
                  )
                  file.download = draft.name.replace(/\.[^.]+$/, "") + ".txt"
                  file.click()
                  setTimeout(() => URL.revokeObjectURL(file.href), 3000)
                }}
              >
                导出文本
              </Button>
            )}
            <Button
              variant="primary"
              disabled={locked || editing === draft || !draft.name.trim() || !draft.body.trim()}
              onClick={() => void save([draft], draft.id)}
            >
              {editing ? "保存修改" : "保存材料"}
            </Button>
          </div>
        </div>
      )}
      {msg && <p role="alert">{msg}</p>}
      {!draft && item && (
        <>
          {ready && (
            <p>
              当前报告依据　{previous?.name || "原面试记录"}
              {previous && !currentSource(session, previous) ? "（修改前）" : ""}
              {!currentSource(session, item) ? "。重新分析后才会更新依据。" : ""}
            </p>
          )}
          {!content.trim() ? (
            <p role="status">未收到有效转录，请核对原始片段或添加其他材料。</p>
          ) : (
            missing && (
              <p role="status">
                未识别到候选人声道。
                {ai
                  ? "分析时将尝试区分发言人，无法确认的内容不计入证据。"
                  : "本地模式仅采纳已标明的回答，可在「查看」中核对发言人。"}
              </p>
            )
          )}
          {analysisInput(item).text.length > 65000 && (
            <p role="alert">所选材料超过 65,000 字，请精简后分析。</p>
          )}
          <div className="buttons">
            <Button
              variant="primary"
              disabled={locked || !content.trim() || analysisInput(item).text.length > 65000}
              onClick={() => analyze(item)}
            >
              {ready ? "重新分析" : "开始分析"} →
            </Button>
          </div>
        </>
      )}
    </section>
  )
}
