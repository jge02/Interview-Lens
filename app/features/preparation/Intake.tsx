import { promptUser } from "../../shared/prompt"
import { Button } from "../../shared/Button"

import { type Standards } from "../../../lib/preparation/standards"
import { useMailbox, type Invitation } from "../mailbox/mail"
import { useMemo, useRef } from "react"
import { ArrowRight, CloudUpload, ArrowLeft, FileText, X } from "lucide-react"
import { JobSkills } from "../jobs/JobFields"
import { interviewJob, selectedSkills, withSkills } from "../../../lib/preparation/jobSkills"
import { Data, roles, type Job } from "../../../lib/domain"
import { extract, candidateIdentity } from "../../../lib/materials/resume"
import { importRecord } from "../../../lib/materials/records"
import { materialType } from "../../../lib/materials/transcript"
import { kinds, Kind, classify, titleFrom } from "../../../lib/providers/assistant"
import { jsonMaterial } from "../../../lib/materials/json"
import type { Workspace } from "../../useWorkspace"
type Doc = { name: string; kind: Kind; body: string; who?: string; job?: string }
export const clean = {
  docs: [] as Doc[],
  paste: "",
  name: "",
  nameCleared: false,
  title: "",
  role: "综合面试",
  focus: "",
  template: "",
  skillDraft: undefined as Job | undefined,
}

type Props = {
  workspace: Pick<Workspace, "task" | "start" | "note" | "send" | "setToast" | "useAI">
  data: Data
  mail: ReturnType<typeof useMailbox>
  invite?: Invitation
  view: number
  form: typeof clean
  fill: React.Dispatch<React.SetStateAction<typeof clean>>
  go: (view: number) => void
  rules: Standards
  templateRules?: Standards
  local: (s: string) => void
  onCreated: (id: string) => void
}
export function Intake({
  workspace,
  data,
  mail,
  invite,
  view,
  form,
  fill,
  go,
  rules,
  templateRules,
  local,
  onCreated,
}: Props) {
  const { task, start, note, send, setToast, useAI } = workspace
  const picker = useRef<HTMLInputElement>(null)
  const update = (values: Partial<typeof clean>) => fill((f) => ({ ...f, ...values }))
  const chosen = data?.jobs.find((j) => j.title === form.template)
  const blocked = !!task
  function append(docs: Doc[], fromPaste = false) {
    const safe = docs.filter((x) => x.kind !== "本地标准")
    const privateDocs = docs.filter((x) => x.kind === "本地标准")
    if (privateDocs.length) {
      local(privateDocs.map((x) => x.body).join("\n"))
      note("已隔离标准文件，仅在本页评分时使用")
    }
    if (!safe.length) {
      if (fromPaste) update({ paste: "" })
      return
    }
    const profile = extract(safe.find((x) => x.kind === "简历")?.body || "")
    const title =
      safe.map((x) => x.job).find(Boolean) || titleFrom(safe.find((x) => x.kind === "岗位")?.body || "")
    update({
      docs: [...form.docs, ...safe],
      paste: fromPaste ? "" : form.paste,
      title: form.template || title || form.title || profile.title,
    })
  }
  async function files(list: File[]) {
    if (!list.length || task) return
    start("读取文档")
    const docs: Doc[] = [],
      failed: string[] = []
    try {
      const { readResume } = await import("../../../lib/materials/readers")
      for (const f of list) {
        try {
          const raw = (await readResume(f, start)).trim()
          if (!raw) throw Error()
          const json = jsonMaterial(raw),
            body = json ? json.body : raw,
            kind = classify(f.name, body)
          docs.push({
            name: f.name,
            body,
            who: json?.name,
            job: json?.title,
            kind: view === 5 && kind === "待分类" ? materialType(body) : kind,
          })
        } catch {
          failed.push(f.name)
        }
      }
      append(docs)
      if (failed.length) note("未能读取 " + failed.join("、") + "，请粘贴原文")
    } finally {
      start("")
    }
  }
  const pasted = useMemo((): Doc => {
    const json = jsonMaterial(form.paste)
    if (json) {
      const kind = classify("", json.body)
      return {
        name: "粘贴文本",
        body: json.body,
        who: json.name,
        job: json.title,
        kind: kind === "待分类" ? (view === 5 ? materialType(json.body) : "简历") : kind,
      }
    }
    const body = form.paste.trim(),
      kind = classify("", body)
    if (
      view === 4 &&
      ["待分类", "岗位", "面试转录"].includes(kind) &&
      !/面试官\s*[:：]|说话人\s*[A-Z一二三0-9]|岗位职责|任职要求/i.test(body) &&
      /(?:个人简历|求职简历|教育背景|工作经历|项目经历|求职意向|应聘岗位|姓\s*名\s*[:：]|候选人\s*[:：].{1,12}[\n|｜]|(?:手机|邮箱|学历)\s*[:：])/.test(
        body,
      )
    )
      return { name: "粘贴文本", body, kind: "简历" }
    return {
      name: "粘贴文本",
      body,
      kind: kind === "待分类" ? (view === 5 ? materialType(body) : "简历") : kind,
    }
  }, [form.paste, view])
  const detectedName = useMemo(() => {
    const docs = form.paste.trim() ? [...form.docs, pasted] : form.docs
    const hints = [...new Set(docs.map((d) => d.who).filter(Boolean) as string[])]
    return hints.length === 1 ? hints[0] : hints.length ? "" : candidateIdentity(docs)
  }, [form.docs, form.paste, pasted])
  const jdDocs = [...form.docs, pasted].filter((d) => d.kind === "岗位" && d.body.trim())
  const currentJD =
    jdDocs
      .map((d) => d.body)
      .join("\n")
      .trim() ||
    chosen?.jd ||
    ""
  const baseJob = chosen || { title: form.title, jd: currentJD }
  const defaults = chosen || currentJD ? selectedSkills(baseJob) : rules[0].map((x) => x.name)
  const sourceJob = form.skillDraft ?? withSkills(baseJob, defaults)
  const skillJob = {
    ...sourceJob,
    jd: currentJD,
    skillNotes: sourceJob.jd === currentJD ? sourceJob.skillNotes : [],
  }
  async function recommend() {
    if (jdDocs.some((d) => classify(d.name, d.body) === "本地标准")) {
      note("内部标准仅在工作偏好中使用")
      return
    }
    if (currentJD.length > 30000) {
      note("请把岗位原文精简到 3 万字以内")
      return
    }
    start("提取专业能力考察点")
    try {
      const res = await send("extractSkills", { job: { title: "", jd: currentJD } })
      return res ? JSON.parse(res.extra) : undefined
    } finally {
      start("")
    }
  }
  const displayName = form.name || (form.nameCleared ? "" : detectedName)
  let serial = (data?.apps.length || 0) + 1
  const anonymous = () => "匿名候选人 " + String(serial).padStart(3, "0")
  const taken = new Set(data?.apps.map((a) => a.name))
  while (taken.has(anonymous())) serial++
  async function submit() {
    if (blocked || !data) return
    const direct = view === 5
    const docs = form.paste.trim() ? [...form.docs, pasted] : form.docs
    if (docs.some((d) => d.kind === "本地标准" || classify(d.name, d.body) === "本地标准")) {
      note("标准材料请在工作偏好中单独载入")
      return
    }
    if (docs.some((d) => d.kind === "待分类")) return note("请确认待分类材料类型")
    const get = (kind: Kind) =>
      docs
        .filter((x) => x.kind === kind)
        .map((x) => x.body)
        .join("\n")
        .trim()
    if (docs.filter((x) => x.kind === "简历").length > 1) return note("请每次只保留一位候选人的简历")
    const resume = get("简历")
    const records = docs
      .filter((d) => ["面试转录", "AI 摘要", "会议笔记"].includes(d.kind) && d.body.trim())
      .map((d) => importRecord(d.name === "粘贴文本" ? d.kind : d.name, d.body.trim(), d.kind))
    if (direct && !records.length) return note("请添加转录、AI 摘要或面试笔记")
    const template = data.jobs.find((x) => x.title === form.template)
    const jd = get("岗位") || template?.jd || ""
    const profile = extract(resume)
    const title =
      form.title.trim() ||
      docs.map((d) => d.job).find(Boolean) ||
      titleFrom(jd) ||
      profile.title ||
      "未指定岗位"
    if (!direct && !resume && !jd && title === "未指定岗位") return note("请提供简历或岗位信息")
    if (
      jd.length > 10000 ||
      resume.length > 60000 ||
      records.some((r) => r.body.length > 65000) ||
      get("历史评价").length > 20000
    )
      return note("请精简材料，岗位限 1 万字、简历 6 万字、单份记录 6.5 万字、历史评价 2 万字")
    if (selectedSkills(skillJob).length > 5 || (skillJob.criteria?.[0]?.length || 0) > 500)
      return note("专业能力最多 5 项，请精简后继续")
    const name = displayName.trim() || anonymous()
    setToast("")
    start(direct ? "整理面试材料" : "生成速览与提纲")
    const created = await send("create", {
      task: true,
      invitationId: invite?.id,
      templateStandards: templateRules,
      profile: { ...profile, name },
      resume,
      job: {
        ...interviewJob(skillJob),
        title,
        jd,
      },
      interviewer: form.role,
      focus: form.focus,
      direct,
      records,
      useAI,
      contextText: get("历史评价"),
    })
    if (created) {
      if (invite) {
        void mail.refresh("remove", { id: invite.id })
      }
      fill(clean)
      onCreated(created.extra)
    }
    start("")
  }
  return (
    <div className="intake">
      <button className="crumb" onClick={() => go(0)}>
        <ArrowLeft />
        工作台
      </button>
      <h1>{invite ? "确认面试邀请" : view === 4 ? "开始新面试" : "分析已有面试"}</h1>
      {invite && (
        <div className="mailSource">
          <div>
            <strong>{invite.subject}</strong>
            <small>{[invite.from, invite.when, invite.round].filter(Boolean).join(" · ")}</small>
            {invite.issue && <small>{invite.issue}</small>}
            <small>
              请核对简历与岗位。
              {useAI ? "确认后将简历和岗位资料发给 DeepSeek。" : "确认后使用本地规则生成提纲。"}
              邮件正文和链接不参与出题。
            </small>
          </div>
          {invite.link && (
            <button
              onClick={() =>
                navigator.clipboard.writeText(invite.link).then(
                  () => note("已复制会议链接"),
                  () => note("复制失败，请从原邮件获取"),
                )
              }
            >
              复制会议链接
            </button>
          )}
        </div>
      )}
      <p>
        {view === 4
          ? "导入简历或岗位。已有面试反馈也可以一起放入。"
          : "可导入多份转录、AI 摘要或笔记，确认后选择一份分析。"}
      </p>
      <fieldset disabled={blocked}>
        <section className="card pad">
          <div className="entryPair">
            <div
              className="intakeDrop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                files(Array.from(e.dataTransfer.files))
              }}
            >
              <CloudUpload />
              <h2>拖入多份材料</h2>
              <p>文本、字幕、JSON、PDF、DOCX、图片 · 每份最大 12 MB</p>
              <Button onClick={() => picker.current?.click()}>选择多个文件</Button>
              <input
                ref={picker}
                hidden
                type="file"
                multiple
                accept=".txt,.srt,.vtt,.md,.csv,.tsv,.json,.pdf,.docx,.png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  files(Array.from(e.target.files || []))
                  e.target.value = ""
                }}
              />
            </div>
            <textarea
              aria-label="粘贴材料"
              value={form.paste}
              onChange={(e) => {
                const paste = e.target.value,
                  next = jsonMaterial(paste)?.title || "",
                  prev = jsonMaterial(form.paste)?.title || ""
                update({
                  paste,
                  nameCleared: false,
                  ...(next && (!form.title || form.title === prev)
                    ? { title: next, template: "", skillDraft: undefined }
                    : {}),
                })
              }}
              placeholder={
                view === 4
                  ? "粘贴简历或 JSON，自动识别姓名和岗位。多份材料请分次添加。"
                  : "或粘贴一份材料（文本或 JSON），多份请分次添加。"
              }
            />
          </div>
          {form.paste.trim() && (
            <>
              <Button onClick={() => append([pasted], true)}>
                {view === 5 ? "添加材料" : "添加为" + pasted.kind} ＋
              </Button>
            </>
          )}
          {form.docs.map((doc, n) => (
            <div className="docItem" key={n}>
              <div>
                <FileText />
                <strong>{doc.name}</strong>
                {view === 5 ? (
                  <span data-kind={doc.kind}>{doc.kind}</span>
                ) : (
                  <select
                    data-kind={doc.kind}
                    aria-label="材料类型"
                    value={doc.kind}
                    onChange={(e) =>
                      update({
                        docs: form.docs.map((d, i) => (i === n ? { ...d, kind: e.target.value as Kind } : d)),
                      })
                    }
                  >
                    {kinds
                      .filter((x) => x !== "本地标准")
                      .map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                  </select>
                )}
                <button
                  aria-label={"移除材料 " + doc.name}
                  title={"移除 " + doc.name}
                  onClick={() => update({ docs: form.docs.filter((_, i) => i !== n) })}
                >
                  <X />
                </button>
              </div>
              <details>
                <summary>检查原文 · {doc.body.length} 字</summary>
                <textarea
                  aria-label={doc.name + " 原文 " + (n + 1)}
                  value={doc.body}
                  onChange={(e) =>
                    update({ docs: form.docs.map((d, i) => (n === i ? { ...d, body: e.target.value } : d)) })
                  }
                />
              </details>
            </div>
          ))}
          <div className="fields">
            <label>
              姓名或编号
              <input
                value={displayName}
                maxLength={150}
                placeholder={
                  form.paste.trim() || form.docs.length ? "留空使用" + anonymous() : "自动识别或匿名"
                }
                onChange={(e) => update({ name: e.target.value, nameCleared: !e.target.value })}
              />
            </label>
            <label>
              岗位名称
              <input
                maxLength={150}
                value={form.title}
                onChange={(e) =>
                  update({
                    title: e.target.value,
                    template: "",
                    ...(form.template ? { skillDraft: undefined } : {}),
                  })
                }
                placeholder="自动识别或输入"
              />
            </label>
            {data.jobs.length > 0 && (
              <label>
                常用岗位
                <select
                  value={form.template}
                  onChange={(e) =>
                    update({ template: e.target.value, title: e.target.value, skillDraft: undefined })
                  }
                >
                  <option value="">不使用模板</option>
                  {data.jobs.map((j) => (
                    <option key={j.title}>{j.title}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <JobSkills
            job={skillJob}
            update={(skillDraft) => update({ skillDraft })}
            recommend={useAI ? recommend : undefined}
            disabled={blocked}
          />
          {!!skillJob.required?.length && (
            <details className="focusSetup">
              <summary>固定必问 · {skillJob.required.length} 道</summary>
              {skillJob.required.map((q, i) => (
                <p key={i}>
                  {i + 1}. {q.ask}
                </p>
              ))}
            </details>
          )}
          {view === 4 && (
            <details className="focusSetup">
              <summary>
                面试设置　
                <span>
                  {form.role}
                  {form.focus ? " · " + form.focus : ""}
                </span>
              </summary>
              <div className="fields">
                <label>
                  面试视角
                  <select value={form.role} onChange={(e) => update({ role: e.target.value })}>
                    {["综合面试", ...roles].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label>
                  本次补充重点
                  <input
                    placeholder="可选，例如项目独立性"
                    value={form.focus}
                    maxLength={400}
                    onChange={(e) => update({ focus: e.target.value })}
                  />
                </label>
              </div>
            </details>
          )}
          <div className="buttons">
            <Button
              onClick={async () => {
                if (
                  await promptUser({
                    title: "清空本次输入？",
                    message: "将移除本次添加的材料和填写的内容。",
                    action: "清空输入",
                    destructive: true,
                  })
                )
                  fill(clean)
              }}
            >
              清空
            </Button>
            <Button variant="primary" onClick={submit}>
              {invite ? "确认并生成面试提纲" : view === 4 ? "生成速览与提纲" : "确认面试记录"}
              <ArrowRight />
            </Button>
          </div>
        </section>
      </fieldset>
    </div>
  )
}
