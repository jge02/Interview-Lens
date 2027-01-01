import { Button } from "../../shared/Button"
import { useState } from "react"
import {
  defaults,
  item,
  groups,
  parseStandards,
  validate,
  type Standards,
  type Standard,
} from "../../../lib/preparation/standards"

export default function StandardsEditor({
  value,
  labels,
  save,
  jobs,
  ai,
}: {
  value: Standards
  labels: string[]
  save: (v: Standards) => void
  jobs: () => void
  ai: boolean
}) {
  const [draft, set] = useState<Standards>(),
    [active, open] = useState<[number, number]>()
  const [consent, approve] = useState(false)
  const [raw, type] = useState(""),
    [group, choose] = useState(1),
    [importing, show] = useState(false)
  const [error, report] = useState(""),
    [busy, wait] = useState(false),
    [status, note] = useState("")
  const list = draft || value
  const current = active && list[active[0]][active[1]]
  function begin(upload = false) {
    approve(false)
    set(list)
    show(upload)
    open(undefined)
    report("")
    note("")
  }
  function update(g: number, next: Standard[]) {
    set(list.map((a, i) => (i === g ? next : a)))
    report("")
  }
  function edit(k: keyof Standard, v: string) {
    if (active)
      update(
        active[0],
        list[active[0]].map((x, i) => (i === active[1] ? { ...x, [k]: v } : x)),
      )
  }
  async function parse(cloud = false) {
    if (cloud && !consent) return
    approve(false)
    wait(true)
    report("")
    try {
      let parsed = parseStandards(raw, group)
      if (cloud) {
        const key = sessionStorage.getItem("lens-deepseek-session")
        const res = await fetch("/api", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-lens": "1",
            ...(key ? { "x-lens-key": key } : {}),
          },
          body: JSON.stringify({ op: "parseStandards", rev: 0, text: raw, group: groups[group] }),
        })
        if (!res.ok) throw Error()
        const { items } = await res.json()
        parsed = groups.map((g) => items.filter((x: Standard & { group: string }) => x.group === g))
      }
      if (!parsed.flat().length) return report("没有识别到考察点，请检查原文。")
      const next = list.map((a, g) =>
        parsed[g].length
          ? parsed[g].map((x) => {
              const old = a.find((y) => y.name === x.name)
              return {
                ...x,
                definition: x.definition || old?.definition || "",
                levels: x.levels || old?.levels || "",
                method: x.method || old?.method || "",
              }
            })
          : a,
      )
      const issue = validate(next, labels)
      if (issue) return report(issue)
      set(next)
      show(false)
      open(undefined)
      note("已预览 " + parsed.flat().length + " 项。仅替换识别到的维度，确认后再保存。")
    } catch {
      report("未能整理，请使用本机解析或调整原文后重试。")
    } finally {
      wait(false)
    }
  }
  function commit() {
    const next = list.map((a) => a.map((x) => ({ ...x, name: x.name.trim() })))
    const issue = validate(next, labels)
    if (issue) return report(issue)
    try {
      save(next)
      set(undefined)
      open(undefined)
      type("")
      report("")
      note("已保存，下次新建面试生效。")
    } catch {
      report("本机无法保存，请检查可用空间。")
    }
  }
  return (
    <section className="card pad standardSet">
      <div className="configHead">
        <h2>考察标准</h2>
        <div className="configActions">
          {!importing && <Button onClick={() => begin(true)}>批量导入</Button>}
          {!draft && (
            <Button variant="primary" onClick={() => begin()}>
              编辑标准
            </Button>
          )}
        </div>
      </div>
      <p>新面试使用当前标准，已创建的面试保留原有考点。专业能力优先使用岗位设置。</p>
      {importing && (
        <div className="configInset">
          <div className="configActions">
            <select aria-label="默认导入维度" value={group} onChange={(e) => choose(+e.target.value)}>
              {groups.map((g, i) => (
                <option value={i} key={g}>
                  {g}
                </option>
              ))}
            </select>
            <label className="btn">
              选择文件
              <input
                hidden
                type="file"
                disabled={busy}
                accept=".txt,.md,.csv,.docx,.pdf"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ""
                  if (!f) return
                  wait(true)
                  report("")
                  try {
                    if (f.size > 12000000) throw Error()
                    const content = /\.(md|txt|csv)$/i.test(f.name)
                      ? await f.text()
                      : await (await import("../../../lib/materials/readers")).readResume(f, () => {})
                    if (!content.trim()) throw Error()
                    approve(false)
                    type(content)
                  } catch {
                    report("无法读取，请粘贴正文或使用 TXT、DOCX、PDF 文件。")
                  } finally {
                    wait(false)
                  }
                }}
              />
            </label>
          </div>
          <p>
            单个维度可用逗号、顿号或换行分隔。导入多个维度时用维度名分段，考点用数字编号，定义和等级另起一行。
          </p>
          <textarea
            rows={7}
            value={raw}
            disabled={busy}
            onChange={(e) => {
              approve(false)
              type(e.target.value)
            }}
            aria-label="批量导入原文"
            placeholder={
              "潜力素质\n1. 学习迁移\n定义：能把经验用于新任务\n1 级：能举例\n2 级：能独立应用\n价值观\n坦诚、合作"
            }
          />
          <div className="configActions">
            <Button variant="primary" disabled={busy || !raw.trim()} onClick={() => parse()}>
              本机解析并预览
            </Button>
            {ai && !consent && (
              <Button disabled={busy || !raw.trim()} onClick={() => approve(true)}>
                DeepSeek 整理公开材料
              </Button>
            )}
            {ai && consent && (
              <>
                <p>将把输入框全文发送给 DeepSeek。公司内部标准请使用本机解析。</p>
                <Button disabled={busy} onClick={() => parse(true)}>
                  确认发送公开材料
                </Button>
              </>
            )}
            <Button disabled={busy} onClick={() => show(false)}>
              返回编辑
            </Button>
          </div>
        </div>
      )}
      {status && <p role="status">{status}</p>}
      {!importing &&
        groups.map((name, g) => (
          <div key={name} className="standardGroup">
            <div className="configHead">
              <b>
                {name} <small>{list[g].length ? list[g].length + " 项" : "根据岗位生成"}</small>
              </b>
              {!g && !draft && (
                <button className="textLink" onClick={jobs}>
                  管理常用岗位 →
                </button>
              )}
            </div>
            {!list[g].length && <p>根据岗位要求自动提取。也可在编辑时设置通用考点。</p>}
            <div className="standardChips">
              {list[g].map((x, i) => (
                <button
                  key={i}
                  aria-pressed={g === active?.[0] && i === active[1]}
                  onClick={() => {
                    set(list)
                    open([g, i])
                    report("")
                  }}
                >
                  {x.name || "新考点"}
                </button>
              ))}
              {draft && (
                <button
                  onClick={() => {
                    update(g, [...list[g], item("")])
                    open([g, list[g].length])
                  }}
                >
                  ＋ 添加
                </button>
              )}
            </div>
            {draft && active?.[0] === g && current && (
              <div className="configInset" key={active[1]}>
                <label>
                  考点名称
                  <input
                    autoFocus
                    maxLength={40}
                    value={current.name}
                    onChange={(e) => edit("name", e.target.value)}
                  />
                </label>
                {(["definition", "levels", "method"] as const).map((k, n) => (
                  <label key={k}>
                    {["能力定义", "等级描述", "建议问法"][n]}
                    <textarea
                      rows={n === 1 ? 4 : 2}
                      value={current[k]}
                      onChange={(e) => edit(k, e.target.value)}
                    />
                  </label>
                ))}
                <div className="configActions">
                  <Button onClick={() => open(undefined)}>收起</Button>
                  <button
                    className="textLink"
                    onClick={() => {
                      update(
                        g,
                        list[g].filter((_, i) => i !== active[1]),
                      )
                      open(undefined)
                    }}
                  >
                    移除此项
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      {busy && <p role="status">正在读取并整理材料…</p>}
      {error && <p role="alert">{error}</p>}
      {draft && !importing && (
        <>
          <p>
            启用 AI
            时，自定义考点名称会用于出题和分析，请用可公开的简称。定义、等级和建议问法保存在本机，供评分时查看。
          </p>
          <div className="configActions">
            <Button variant="primary" onClick={commit}>
              保存标准
            </Button>
            <Button
              onClick={() => {
                set(undefined)
                open(undefined)
                report("")
                note("")
                type("")
              }}
            >
              取消
            </Button>
            <button
              className="textLink"
              onClick={() => {
                set(defaults(labels))
                open(undefined)
                report("")
                note("已预览默认标准，保存后生效。")
              }}
            >
              恢复默认标准
            </button>
          </div>
        </>
      )}
    </section>
  )
}
