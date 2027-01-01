import { DeleteButton } from "../../shared/DeleteButton"
import { promptUser } from "../../shared/prompt"
import { JobSkills } from "./JobFields"
import { Button } from "../../shared/Button"

import { interviewJob, selectedSkills, withSkills } from "../../../lib/preparation/jobSkills"
import { axisFor, type Standards } from "../../../lib/preparation/standards"
import { useRef, useState } from "react"
import { BriefcaseBusiness, ChevronRight, CloudUpload, Plus, Save, Sparkles, X } from "lucide-react"
import { Data, Job } from "../../../lib/domain"
import { questionKey } from "../../../lib/preparation/outline"
import { dimensions } from "../../../lib/preparation/planning"
import type { Workspace } from "../../useWorkspace"
const blank = { title: "", jd: "" }
type ImportState = {
  warning?: string
  raw: string
  applied?: boolean
  file?: string
  result?: Job
  collapsed?: boolean
}

export function useJobDraft() {
  const [baseline, setBaseline] = useState<Job>(blank)
  const [savedJob, setSavedJob] = useState<Job>(blank)
  const [imports, setImports] = useState<Record<string, ImportState>>({})
  function setImport(key: string, value: ImportState) {
    setImports((old) => ({ ...old, [key]: value }))
  }
  function selectJob(j: Job) {
    setBaseline(j)
    setSavedJob(j)
    setImport("library", { raw: "", collapsed: !!j.title })
  }

  return { baseline, savedJob, setSavedJob, imports, setImport, selectJob }
}
type LibraryProps = {
  onDeleted?: (title: string) => void
  draft: ReturnType<typeof useJobDraft>
  workspace: Pick<Workspace, "task" | "start" | "note" | "send">
  rules: Standards
  labels?: string[]
  data: Data
  aiReady: boolean
}
export function JobLibrary({ onDeleted, draft, workspace, rules, labels, data, aiReady }: LibraryProps) {
  const { savedJob, setSavedJob, imports, setImport, selectJob } = draft
  const { task, start, note, send } = workspace
  const dialog = useRef<HTMLDialogElement>(null)
  const [target, setTarget] = useState<Job>(blank)
  const rawPending = !!imports.library?.raw.trim() && !imports.library.applied
  const dirty = rawPending || JSON.stringify(savedJob) !== JSON.stringify(draft.baseline)
  const invalid =
    !savedJob.title.trim() ||
    savedJob.required?.some((q) => !questionKey(q.ask)) ||
    duplicates(savedJob) ||
    selectedSkills(savedJob).length > 5 ||
    (savedJob.criteria?.[0]?.length || 0) > 500
  async function deleteJob(title: string) {
    if (!(await send("deleteJob", { title }))) return
    if (draft.baseline.title === title) selectJob(blank)
    onDeleted?.(title)
  }
  function requestJob(next: Job) {
    if (!dirty) return selectJob(next)
    setTarget(next)
    dialog.current?.showModal()
  }
  async function saveAndOpen(next: Job) {
    if (invalid || task) return
    if (await send("job", { job: interviewJob(withSkills(savedJob, selectedSkills(savedJob))) })) {
      dialog.current?.close()
      if (rawPending) {
        selectJob(savedJob)
        setImport("library", imports.library)
        note("表单已保存，未填入的原文仍保留在导入区")
        return
      }
      selectJob(next.title && next.title === savedJob.title.trim() ? savedJob : next)
      note("岗位已保存")
    } else {
      dialog.current?.close()
    }
  }
  function jobHeading(title: string, value: Job, update: (j: Job) => void, key: "prep" | "library") {
    const state = imports[key] || { raw: "" }
    const { raw, file, result, collapsed } = state
    const busy = !!task
    async function uploadJob(f?: File) {
      if (!f || busy) return
      if (
        raw.trim() &&
        !(await promptUser({
          title: "替换岗位原文？",
          message: "文档内容将替换当前粘贴的原文。",
          action: "替换原文",
          destructive: true,
        }))
      )
        return
      start("读取岗位文档")
      try {
        const { readResume } = await import("../../../lib/materials/readers")
        const content = (await readResume(f, start)).trim()
        if (!content) throw Error("没有识别到文字，请粘贴岗位原文。")
        setImport(key, { raw: content, file: f.name })
      } catch (e) {
        note(e instanceof Error ? e.message.replaceAll("简历", "岗位文档") : "读取失败，请粘贴岗位原文")
      } finally {
        start("")
      }
    }
    async function analyze() {
      if (busy || !raw.trim()) return
      start("整理岗位信息")
      try {
        const response = await send("describe", { job: { title: "", jd: raw } })
        if (response) setImport(key, { raw, file, result: JSON.parse(response.extra), warning: response.msg })
      } finally {
        start("")
      }
    }
    return (
      <>
        <div className="jobHeading">
          <h2>
            <BriefcaseBusiness />
            {title}
            {dirty && <small className="jobDirty">未保存</small>}
          </h2>
          {collapsed && (
            <button className="btn smart" onClick={() => setImport(key, { ...state, collapsed: false })}>
              <Sparkles />
              导入岗位原文
            </button>
          )}
        </div>
        {!collapsed && (
          <section className="jobImport">
            <h3>
              <Sparkles />
              {aiReady ? "AI 智能填表" : "导入岗位原文"}
            </h3>
            <p>整段粘贴或上传招聘文档，无需提前拆分字段。</p>
            {!result ? (
              <>
                <textarea
                  aria-label="岗位原文"
                  value={raw}
                  disabled={busy}
                  onChange={(e) => setImport(key, { raw: e.target.value })}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes("Files")) e.preventDefault()
                  }}
                  onDrop={(e) => {
                    if (e.dataTransfer.files.length) {
                      e.preventDefault()
                      uploadJob(e.dataTransfer.files[0])
                    }
                  }}
                  placeholder="在这里粘贴整份 JD，或把文件拖到这里…"
                />
                {file && (
                  <p>
                    {file} · {raw.length} 字
                  </p>
                )}
                {raw.length > 30000 && <p role="alert">请精简到 30,000 字以内再分析。</p>}
                <div className="importActions">
                  <label className="btn">
                    <CloudUpload />
                    上传文档
                    <input
                      type="file"
                      hidden
                      disabled={busy}
                      accept=".txt,.pdf,.docx,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => {
                        uploadJob(e.target.files?.[0])
                        e.target.value = ""
                      }}
                    />
                  </label>
                  {aiReady ? (
                    <Button
                      variant="primary"
                      disabled={busy || !raw.trim() || raw.length > 30000}
                      onClick={analyze}
                    >
                      {task === "整理岗位信息" ? "整理中…" : "AI 提取岗位信息"}
                    </Button>
                  ) : (
                    <Button
                      disabled={busy || !raw.trim() || raw.length > 10000}
                      onClick={() => {
                        update({ ...value, jd: raw, skillNotes: [] })
                        setImport(key, { ...state, collapsed: true, applied: true })
                      }}
                    >
                      填入岗位要求
                    </Button>
                  )}
                </div>
                <small>PDF、DOCX、TXT、图片 · 最大 12 MB</small>
                <small>
                  {aiReady
                    ? "点击提取后，DeepSeek 将根据原文整理岗位名称、岗位要求和专业能力考察点。"
                    : "未配置 AI，可导入正文后手动完善。"}
                </small>
              </>
            ) : (
              <div className="suggestion">
                <h3>{result.title || "请补充岗位名称"}</h3>
                {state.warning && <p role="status">{state.warning}</p>}
                <JobSkills job={result} update={(job) => setImport(key, { ...state, result: job })} />
                <details open>
                  <summary>岗位要求</summary>
                  <p>{result.jd}</p>
                </details>
                <div className="importActions">
                  <Button onClick={() => setImport(key, { raw, file })}>返回原文</Button>
                  <Button
                    variant="primary"
                    onClick={async () => {
                      if (
                        (value.jd || value.title || selectedSkills(value).length > 0) &&
                        !(await promptUser({
                          title: "更新岗位信息？",
                          message: "将替换岗位名称、要求和专业能力考察点，保留固定必问。",
                          action: "更新岗位信息",
                        }))
                      )
                        return
                      update(withSkills({ ...result, required: value.required }, selectedSkills(result)))
                      setImport(key, { raw, file, collapsed: true, applied: true })
                      note("已填入岗位信息，可继续编辑")
                    }}
                  >
                    确认填入表单
                  </Button>
                </div>
              </div>
            )}
          </section>
        )}
        {!collapsed && (
          <button
            className="manualLink"
            disabled={busy}
            onClick={() => setImport(key, { ...state, collapsed: true })}
          >
            手动填写岗位信息 →
          </button>
        )}
      </>
    )
  }
  return (
    <>
      <dialog
        className="lensDialog jobGuard"
        aria-labelledby="jobGuardTitle"
        aria-describedby="jobGuardInfo"
        ref={dialog}
        onCancel={(e) => {
          if (task) e.preventDefault()
        }}
      >
        <h2 id="jobGuardTitle">当前岗位有未保存的修改</h2>
        <p id="jobGuardInfo">
          {rawPending
            ? "岗位原文尚未填入表单，请继续编辑或放弃修改。"
            : invalid
              ? "请先补全岗位名称并检查专业能力考察点和固定必问。"
              : "要保存后再" + (target.title ? "切换到「" + target.title + "」" : "新增岗位") + "吗？"}
        </p>
        <div className="buttons">
          <Button disabled={!!task} onClick={() => dialog.current?.close()}>
            继续编辑
          </Button>
          <Button
            className="dangerText"
            disabled={!!task}
            onClick={() => {
              dialog.current?.close()
              selectJob(target)
            }}
          >
            放弃修改
          </Button>
          <Button
            variant="primary"
            disabled={!!task || invalid || rawPending}
            onClick={() => saveAndOpen(target)}
          >
            保存并切换
          </Button>
        </div>
      </dialog>
      <div className="heading">
        <div>
          <h1>岗位库</h1>
          <p>设置专业能力考察点和每次面试都要问的问题。</p>
        </div>
        <Button disabled={!!task} onClick={() => requestJob(blank)}>
          <Plus />
          新增岗位
        </Button>
      </div>
      <div className="cols jobDesk">
        <div className="card pad">
          <h2>已保存岗位 · {data.jobs.length}</h2>
          {!data.jobs.length && <p className="zero">还没有保存岗位。</p>}
          {data.jobs.map((j) => (
            <div key={j.title} className="jobItem">
              <button
                className="list"
                aria-pressed={savedJob.title === j.title}
                disabled={!!task}
                onClick={() => requestJob(j)}
              >
                <span>{j.title}</span>
                <ChevronRight />
              </button>
              <DeleteButton
                action="删除岗位"
                label={"删除岗位 " + j.title}
                disabled={!!task}
                message={
                  "将从岗位库删除「" +
                  j.title +
                  "」及其考察点和固定必问。" +
                  (dirty && draft.baseline.title === j.title ? "该岗位尚未保存的修改也会丢失。" : "") +
                  "已创建的面试不受影响。删除后无法撤销。"
                }
                onDelete={() => deleteJob(j.title)}
              />
            </div>
          ))}
        </div>
        <div className="card pad">
          {jobHeading(
            data.jobs.some((j) => j.title === savedJob.title) ? "编辑岗位" : "新建岗位",
            savedJob,
            setSavedJob,
            "library",
          )}
          {imports.library?.collapsed && (
            <>
              <JobForm
                recommend={
                  aiReady
                    ? async () => {
                        start("提取专业能力考察点")
                        try {
                          const res = await send("extractSkills", { job: { title: "", jd: savedJob.jd } })
                          return res ? JSON.parse(res.extra) : undefined
                        } finally {
                          start("")
                        }
                      }
                    : undefined
                }
                disabled={!!task}
                rules={rules}
                labels={labels}
                value={savedJob}
                update={setSavedJob}
              />
              <div className="jobSave">
                <Button variant="primary" disabled={!!task || invalid} onClick={() => saveAndOpen(blank)}>
                  <Save size={17} />
                  {data.jobs.some((j) => j.title === savedJob.title) ? "更新岗位" : "加入岗位库"}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
function duplicates(job: Job) {
  const keys = (job.required || []).map((q) => questionKey(q.ask)).filter(Boolean)
  return new Set(keys).size < keys.length
}
function JobForm({
  recommend,
  disabled,
  value,
  update,
  labels,
  rules,
}: {
  rules: Standards
  labels?: string[]
  recommend?: () => Promise<Job | undefined>
  disabled: boolean
  value: Job
  update: (x: Job) => void
}) {
  const required = value.required || []
  return (
    <>
      <label>
        岗位名称<sup>*</sup>
        <input
          placeholder="请输入面试岗位"
          maxLength={150}
          value={value.title}
          onChange={(e) => update({ ...value, title: e.target.value })}
        />
      </label>
      <label>
        岗位要求
        <textarea
          value={value.jd}
          maxLength={10000}
          onChange={(e) => update({ ...value, jd: e.target.value, skillNotes: [] })}
          placeholder="粘贴岗位职责、所需能力或本轮关注点…"
        />
      </label>
      <JobSkills job={value} update={update} recommend={recommend} disabled={disabled} />
      <div className="mustList">
        <div className="line">
          <strong>固定必问</strong>
          <Button
            disabled={required.length >= 30}
            onClick={() => update({ ...value, required: [...required, { ask: "", group: "专业能力" }] })}
          >
            <Plus />
            添加问题
          </Button>
        </div>
        {!required.length && <small>选填。可指定考察点，固定必问优先保留。</small>}
        {required.map((q, i) => (
          <div className="mustRow" key={i}>
            <select
              aria-label={"问题分类 " + (i + 1)}
              value={JSON.stringify([q.group, q.axis || ""])}
              onChange={(e) => {
                const [group, axis] = JSON.parse(e.target.value)
                update({ ...value, required: required.map((r, k) => (i === k ? { ...r, group, axis } : r)) })
              }}
            >
              {dimensions.map((d, g) => (
                <optgroup key={d} label={d}>
                  <option value={JSON.stringify([d, ""])}>{d} · 自动匹配</option>
                  {(g ? rules[g].map((x) => axisFor(x.name, g, labels)) : selectedSkills(value)).map(
                    (t, k) => (
                      <option key={t} value={JSON.stringify([d, t])}>
                        {d} · {g ? rules[g][k].name : t}
                      </option>
                    ),
                  )}
                </optgroup>
              ))}
            </select>
            <input
              aria-label={"固定必问 " + (i + 1)}
              value={q.ask}
              maxLength={300}
              placeholder="例如，你在哪些项目里使用过 Java？"
              onChange={(e) =>
                update({
                  ...value,
                  required: required.map((r, k) => (i === k ? { ...r, ask: e.target.value } : r)),
                })
              }
            />
            <button
              aria-label={"移除问题 " + (i + 1)}
              onClick={() => update({ ...value, required: required.filter((_, k) => i !== k) })}
            >
              <X size={16} />
            </button>
          </div>
        ))}
        {duplicates(value) && <small role="alert">有重复问题，请合并后再保存。</small>}
        {required.length >= 6 && <small>将保留全部固定必问，不再补充定制问题。</small>}
      </div>
    </>
  )
}
