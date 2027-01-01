import { useId, useState } from "react"
import { SkillCard } from "./SkillCard"
import { X } from "lucide-react"
import { splitNames } from "../../../lib/preparation/axes"

import type { Job } from "../../../lib/domain"
import { selectedSkills, withSkills, skillLength } from "../../../lib/preparation/jobSkills"
import { Button } from "../../shared/Button"
import { promptUser } from "../../shared/prompt"

export function JobSkills({
  job,
  update,
  recommend,
  disabled,
}: {
  job: Job
  update: (j: Job) => void
  recommend?: () => Promise<Job | undefined>
  disabled?: boolean
}) {
  const values = selectedSkills(job)
  const title = "专业能力考察点"
  const cardId = useId()
  const [anchor, setAnchor] = useState<{ index: number; el: HTMLTextAreaElement } | null>(null)
  const closeCard = () => setAnchor(null)
  const limit = 5
  const onChange = (next: string[]) => update(withSkills(job, next))
  async function suggest() {
    if (!recommend) return
    if (
      values.length &&
      !(await promptUser({
        title: "重新提取考察点？",
        message: "AI 会根据岗位要求重新生成标签，结果可能与当前不同。提取成功后替换标签，保留固定必问。",
        action: "重新提取",
      }))
    )
      return
    const result = await recommend()
    if (result?.skillNotes?.length) update(withSkills(job, selectedSkills(result), result.skillNotes))
  }
  const [editing, setEditing] = useState<{ index: number; raw: string; base: string[] } | null>(null)
  const invalid = values.length > limit || values.join("，").length > 500
  const display = editing
    ? [...editing.base.slice(0, editing.index), editing.raw, ...editing.base.slice(editing.index + 1)]
    : values
  const add = display.length < limit
  function edit(index: number, raw: string) {
    const names = splitNames(raw)
    const base = editing?.index === index ? editing.base : values
    const next = names.length
      ? Array.from(new Set([...base.slice(0, index), ...names, ...base.slice(index + 1)]))
      : base
    setEditing({ index, raw, base })
    onChange(next)
  }
  return (
    <section className="jobFields" aria-label={title}>
      <div className="line">
        <strong>{title}</strong>
        {recommend && job.jd.trim() && (
          <Button disabled={disabled} onClick={suggest}>
            AI 提取考察点
          </Button>
        )}
        <small>
          {values.length} / {limit}
        </small>
      </div>

      <ul className="jobTags">
        {(add ? [...display, ""] : display).map((text, i) => {
          const fresh = i === display.length
          const focused = editing?.index === i
          const note = job.skillNotes?.find((n) => n.name === text)
          const excerpt =
            !fresh && text && !note ? job.jd.split(/[。；\n]/).find((line) => line.includes(text)) : undefined
          const quote = note?.quote || excerpt?.trim()
          const visible = !!quote && anchor?.index === i && !focused && !fresh
          return (
            <li
              key={i}
              className={fresh ? "newTag" : "editTag"}
              data-source={quote ? true : undefined}
              data-invalid={(!fresh && i >= limit) || undefined}
            >
              <textarea
                rows={1}
                aria-describedby={visible ? cardId : undefined}
                onMouseEnter={(e) => {
                  if (quote && !focused && !fresh && document.activeElement !== e.currentTarget)
                    setAnchor({ index: i, el: e.currentTarget })
                }}
                onMouseLeave={closeCard}
                onFocus={(e) => {
                  if (quote && !fresh && e.currentTarget.matches(":focus-visible"))
                    setAnchor({ index: i, el: e.currentTarget })
                }}
                onClick={closeCard}
                onPointerDown={closeCard}
                aria-label={fresh ? "添加" + title : title + " " + (i + 1)}
                placeholder={fresh ? "＋ 添加" : ""}
                value={focused ? editing.raw : text}
                onChange={(e) => edit(i, e.target.value)}
                onBlur={() => {
                  setEditing(null)
                  closeCard()
                }}
                onKeyDown={(e) => {
                  closeCard()
                  if (e.nativeEvent.isComposing) return
                  if (["Enter", ",", "，", "、", "；", ";"].includes(e.key)) {
                    e.preventDefault()
                    const parent = e.currentTarget.closest("ul")
                    e.currentTarget.blur()
                    requestAnimationFrame(() =>
                      parent?.querySelector<HTMLTextAreaElement>(".newTag textarea")?.focus(),
                    )
                  }
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text")
                  if (!/[，,、；;\n]/.test(pasted)) return
                  e.preventDefault()
                  const el = e.currentTarget
                  edit(i, el.value.slice(0, el.selectionStart) + pasted + el.value.slice(el.selectionEnd))
                  el.blur()
                }}
              />
              {visible && (
                <SkillCard
                  id={cardId}
                  anchor={anchor.el}
                  name={text}
                  detail={note?.detail}
                  quote={quote}
                  dismiss={closeCard}
                />
              )}
              {!fresh && (
                <button
                  type="button"
                  aria-label={"移除" + title + " " + text}
                  onClick={() => onChange(values.filter((_, n) => n !== i))}
                >
                  <X size={14} />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {invalid ? (
        <small role="alert">最多保留 5 项，合计不超过 500 字，请精简后继续。</small>
      ) : (
        <small>
          {values.length < 3 ? "建议保留 3～5 项，不会自动补齐。" : ""}
          点击文字修改，粘贴多项可用逗号或换行分隔。
        </small>
      )}
      {values.some((v) => v.length > skillLength(v)) && <small>标签偏长，建议用简短的能力名称。</small>}
    </section>
  )
}
