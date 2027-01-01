import { framework, targets } from "../lib/preparation/axes"
import { test } from "node:test"
import assert from "node:assert/strict"
import { parseExtraction, prompts, extractionError } from "../lib/providers/jobExtraction"
import { interviewJob, savedTemplate } from "../lib/preparation/jobSkills"
import { ModelFormatError, ModelHttpError } from "../lib/providers/model"

const jd = "岗位职责：负责系统集成与接口设计。"
const skill = { name: "接口设计", detail: "说明接口边界和错误处理。", quote: "负责系统集成与接口设计" }
const data = {
  title: "工程师",
  jd,
  skills: [skill],
  hard: "甲".repeat(299),
  soft: "协作",
  values: "责任",
  evidence: "乙".repeat(151),
}
test("岗位提取只生成岗位信息与考察点，忽略旧评估字段", () => {
  assert.doesNotMatch(prompts.describe, /hard|soft|values|evidence|评估建议/)
  const { job, message } = parseExtraction("describe", jd, data)
  assert.equal(message, "")
  assert.equal("standard" in job, false)
  assert.deepEqual(job.skillNotes, [skill])
  assert.equal(parseExtraction("describe", jd, { jd, title: "测试", skills: [skill] }).message, "")
})
test("旧标准留在岗位库，后续场次只采用工作偏好的潜力素质和价值观", () => {
  const old = { title: "测试", jd, criteria: ["接口设计", "旧潜力", "旧价值"], standard: "旧评估内容" }
  const saved = savedTemplate({ ...old, jd: "调整岗位要求" }, old)
  assert.equal(saved.standard, old.standard)
  const fresh = interviewJob(old)
  assert.equal("standard" in fresh, false)
  assert.deepEqual(fresh.criteria, ["接口设计"])
  const custom = [[], ["复盘改进"], ["承诺兑现"]]
  assert.deepEqual(targets(fresh, custom), ["接口设计", "复盘改进", "承诺兑现"])
  assert.deepEqual(
    framework(fresh, [], [], "", custom).map((p) => p.name),
    ["接口设计", "复盘改进", "承诺兑现"],
  )
  assert.equal(old.criteria.length, 3)
})
test("缺少岗位要求或部分摘录无效，保留原文及有效项", () => {
  const { job, message } = parseExtraction("describe", jd, {
    ...data,
    jd: undefined,
    skills: [skill, null, { ...skill, quote: "原文没有这个内容" }],
  })
  assert.match(message, /沿用原文/)
  assert.equal("jd" in job && job.jd, jd)
  assert.deepEqual(job.topics, ["接口设计"])
})
test("只提取考察点的提示和返回结果不依赖岗位名称与评估标准", () => {
  assert.doesNotMatch(prompts.extractSkills, /hard|soft|values|evidence|岗位名称/)
  const { job, message } = parseExtraction("extractSkills", jd, { skills: [skill] })
  assert.equal(message, "")
  assert.deepEqual(job.topics, [skill.name])
  assert.equal("standard" in job, false)
  assert.equal("title" in job, false)
  assert.match(parseExtraction("extractSkills", jd, { skills: [] }).message, /已保留现有标签/)
})
test("失败提示区分状态、格式和网络，不透传请求内容", () => {
  for (const [code, text] of [
    [401, "密钥"],
    [402, "余额"],
    [429, "频繁"],
    [503, "暂时不可用"],
  ] as const)
    assert.ok(extractionError(new ModelHttpError(code)).includes(text))
  assert.match(extractionError(new ModelFormatError()), /JSON/)
  assert.match(extractionError(new Error("请求中断", { cause: { code: "ETIMEDOUT" } })), /超时/)
  assert.doesNotMatch(extractionError(new Error("private-input")), /private-input/)
})
