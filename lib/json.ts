export type JsonMaterial = { body: string; name: string; title: string }

const nameKeys = /^(?:姓名|候选人姓名|应聘者姓名|求职者姓名|候选人|候选人名字|应聘者|candidate|name|candidatename|fullname|realname)$/
const titleKeys = /^(?:岗位名称|岗位名|职位名称|应聘岗位|应聘职位|应聘职位名称|申请职位|投递岗位|投递职位|求职意向|意向岗位|目标岗位|期望岗位|期望职位|position|jobtitle|appliedposition|appliedjob|applyposition|applyjob|targetposition|targetjob|job)$/
const speakerKeys = /^(?:speaker|role|from|talker|author|说话人|发言人|角色|人名|name|姓名)$/
const textKeys = /^(?:text|content|quote|utterance|message|speech|sentence|内容|文本|对话|发言|回答|话术)$/
const blank = /^(?:null|undefined|none|unknown|匿名|保密|未提供|未知|暂无|无|n\/a|-+)$/i
const norm = (k: string) => k.normalize("NFKC").toLowerCase().replace(/[\s_\-·]/g, "")

function turn(record: Record<string, unknown>) {
  const entries = Object.entries(record)
  if (!entries.length || entries.some(([, v]) => v && typeof v === "object")) return
  const speaker = entries.find(([k]) => speakerKeys.test(norm(k)))
  const text = entries.find(([k]) => textKeys.test(norm(k)))
  return speaker && text
    ? { speaker: String(speaker[1] ?? "").trim(), text: String(text[1] ?? "").trim() }
    : undefined
}

function flatten(value: unknown, key: string, out: string[]) {
  if (value == null) return
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    const s = String(value).replace(/\r/g, "").trim()
    if (!s) return
    if (!key) out.push(s)
    else if (s.includes("\n")) out.push(key + "：", s)
    else out.push(key + "：" + s)
    return
  }
  if (Array.isArray(value)) {
    if (!value.length) return
    if (value.every((v) => v === null || typeof v !== "object")) {
      for (const v of value) flatten(v, key, out)
      return
    }
    if (value.every((v) => v && typeof v === "object" && !Array.isArray(v) && turn(v as Record<string, unknown>))) {
      for (const v of value) flatten(v, "", out)
      return
    }
    if (key) out.push(key + "：")
    for (const v of value) flatten(v, "", out)
    return
  }
  const record = value as Record<string, unknown>
  const t = turn(record)
  if (t) {
    if (t.text) out.push((t.speaker ? t.speaker + "：" : "") + t.text)
    return
  }
  const entries = Object.entries(record)
  if (!entries.length) return
  if (key) out.push(key + "：")
  for (const [k, v] of entries) flatten(v, k, out)
}

function fields(root: unknown) {
  const found: Record<"name" | "title", { value: string; depth: number; order: number }[]> = { name: [], title: [] }
  let order = 0
  function text(v: unknown, max: number) {
    if (typeof v !== "string" && typeof v !== "number") return ""
    const s = String(v).replace(/\r?\n/g, " ").trim()
    if (!s || s.length > max || blank.test(s)) return ""
    return s
  }
  function walk(v: unknown, depth: number) {
    if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1)
      return
    }
    if (!v || typeof v !== "object") return
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      const key = norm(k)
      if (nameKeys.test(key)) {
        const x = text(val, 40)
        if (x) found.name.push({ value: x, depth, order: order++ })
      } else if (titleKeys.test(key)) {
        const x = text(val, 60)
        if (x) found.title.push({ value: x, depth, order: order++ })
      }
      if (val && typeof val === "object") walk(val, depth + 1)
    }
  }
  walk(root, 0)
  const pick = (list: { value: string; depth: number; order: number }[]) => {
    if (!list.length) return ""
    const min = Math.min(...list.map((x) => x.depth))
    const top = list.filter((x) => x.depth === min).sort((a, b) => a.order - b.order)
    const values = [...new Set(top.map((x) => x.value))]
    return values.length === 1 ? values[0] : ""
  }
  return { name: pick(found.name), title: pick(found.title) }
}

export function jsonMaterial(raw: string): JsonMaterial | undefined {
  const s = raw.trim()
  if (s.length < 2 || (s[0] !== "{" && s[0] !== "[")) return undefined
  let root: unknown
  try {
    root = JSON.parse(s)
  } catch {
    return undefined
  }
  if (!root || typeof root !== "object") return undefined
  const out: string[] = []
  flatten(root, "", out)
  const body = out.join("\n").trim()
  if (!body) return undefined
  return { body, ...fields(root) }
}
