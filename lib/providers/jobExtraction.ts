import { z } from "zod"
import type { Job } from "../domain"
import { recommendations, withSkills } from "../preparation/jobSkills"
import { ask, type ModelTiming, ModelHttpError, ModelFormatError } from "./model"
import { networkMessage } from "./providerNetwork"

export const skillNote = z.object({
  name: z.string().trim().min(1).max(40),
  detail: z.string().trim().min(1).max(160),
  quote: z.string().trim().min(1).max(240),
})
const responseSchema = z.record(z.string(), z.unknown())
const instructions =
  "仅依据招聘岗位原文，按重要性提取3至5个专业能力考察点。优先核心职责和必备要求，合并近义能力，不能拆分英文职位名称作为考点。名称建议4至8个汉字，最多12字，含英文时最多32字符。不要堆砌技术名词。detail用一句话说明要验证的具体行为，quote逐字复制岗位原文连续4至160字。缺少依据时可少于3项，非招聘材料返回空数组，不从候选人经历推断。"
const skillFormat = '"skills":[{"name":"能力名称","detail":"考察说明","quote":"连续原文"}]'
export const prompts = {
  extractSkills: instructions + "仅输出专业能力考察点 JSON {" + skillFormat + "}。",
  describe:
    instructions +
    "从整份招聘信息中提取岗位名称（不超过150字符），按岗位职责、任职要求、加分项分行整理jd（不超过10000字符）。保留年限、学历、技术栈、数字、必备和可选区别，不编造缺失要求，忽略广告和联系方式。缺失的信息不要推测为硬性要求。" +
    "输出 JSON {" +
    skillFormat +
    ',"title":"岗位名称","jd":"职责与要求"}。',
}
type Mode = keyof typeof prompts
export function parseExtraction(mode: Mode, jd: string, raw: Record<string, unknown>) {
  const issues: string[] = []
  const candidates = Array.isArray(raw.skills) ? raw.skills : []
  const notes = recommendations(
    jd,
    candidates.flatMap((item) => {
      const parsed = skillNote.safeParse(item)
      return parsed.success ? [parsed.data] : []
    }),
  )
  if (!notes.length)
    issues.push(
      !Array.isArray(raw.skills)
        ? "考察点格式异常"
        : candidates.length
          ? "考察点未通过名称或原文校验"
          : "未提取到专业能力考察点",
    )
  else if (notes.length < candidates.length) issues.push("已过滤重复、超限或缺少原文依据的考察点")
  const names = notes.map((n) => n.name)
  if (mode === "extractSkills") {
    return {
      job: { topics: names, criteria: [names.join("，")], skillNotes: notes },
      message: issues.join("；") + (names.length ? "" : "，已保留现有标签。"),
    }
  }
  function field(key: string, label: string, max: number) {
    const val = raw[key]
    if (typeof val !== "string" || !val.trim()) {
      issues.push(label + "缺失或格式异常")
      return ""
    }
    const text = val.trim()
    if (text.length > max) {
      issues.push(label + "共" + text.length + "字，超过" + max + "字")
      return ""
    }
    return text
  }
  const title = field("title", "岗位名称", 150)
  const description = field("jd", "岗位要求", 10000)
  const job: Job = withSkills({ title, jd: description || (jd.length <= 10000 ? jd : "") }, names, notes)
  const useful = !!(title || description || notes.length)
  if (!description && job.jd) issues.push("岗位要求已沿用原文")
  return {
    job,
    message: issues.length
      ? (useful ? "已保留有效内容。" : "未提取到有效内容。") + issues.join("；") + "。请核对后再保存。"
      : "",
  }
}
export async function extractJob(mode: Mode, jd: string, title: string, timing: ModelTiming, key: string) {
  const result = await ask(responseSchema, prompts[mode], { title, jd }, timing, key)
  return parseExtraction(mode, jd, result)
}
export function extractionError(error: unknown) {
  if (error instanceof ModelHttpError) {
    const code = error.status
    const msg =
      code === 401 || code === 403
        ? "请在「模型与密钥」检查密钥和模型权限"
        : code === 402
          ? "请检查账户余额"
          : code === 429
            ? "请求过于频繁，请稍后重试"
            : code >= 500
              ? "服务暂时不可用，请稍后重试"
              : "请检查模型配置和请求参数"
    return "DeepSeek 返回 " + code + "，" + msg + "。"
  }
  if (error instanceof ModelFormatError) return "DeepSeek 连续两次未返回有效的 JSON 对象，请重试或手动填写。"
  if (error instanceof Error && error.message.includes("移除内部标准"))
    return "请移除内部标准，仅在工作偏好中载入。"
  if (error instanceof Error && /TimeoutError|AbortError/.test(error.name))
    return "DeepSeek 请求超时，请检查网络并重试。"
  if (error instanceof Error && ("code" in error || error.cause)) return networkMessage("DeepSeek", error)
  return "未能处理岗位信息，请重试或手动填写。"
}
