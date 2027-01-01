import { promptUser } from "../../shared/prompt"
import { Button } from "../../shared/Button"

import { validate } from "../../../lib/preparation/standards"
import { useEffect, useState } from "react"
declare global {
  interface Window {
    lensDesktop?: {
      mail: (op: string, arg?: unknown) => Promise<unknown>
      onMail: (fn: () => void) => () => void
      analyses: (count: number) => void
      analysisDone: (id: string, n: number, failed: boolean) => void
      onAnalysis: (fn: (id: string, n: number) => void) => () => void
      capture: (value: boolean) => void
      active: (value: boolean) => void
      windowAction: (action: "focus" | "minimize") => void
      opacity: (value: number) => void
      onKey: (handler: (cmd: string) => void) => () => void
      saveKey: (value: string, kind?: "qwen") => Promise<boolean>
      restoreKey: (kind?: "qwen") => Promise<string>
    }
  }
}
export function Transfer() {
  const [desktop, change] = useState(false)
  useEffect(() => change(!!window.lensDesktop), [])
  const select = (k: string) =>
    /^lens-(common-v1|standards-v1|motion|local-only|live-[a-f0-9-]{36}-[0-2])$/.test(k)
  const scratch = (k: string) => /^lens-(intake|task-[a-f0-9-]{36}-[0-2](-answers)?)$/.test(k)
  function download() {
    const values: Record<string, string> = {}
    for (const k of Object.keys(localStorage)) if (select(k)) values[k] = localStorage.getItem(k)!
    for (const k of Object.keys(sessionStorage)) if (scratch(k)) values[k] = sessionStorage.getItem(k)!
    const a = document.createElement("a")
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ format: "Lens-profile-1", values })], { type: "application/json" }),
    )
    a.download = "Interview-Lens-Preferences.json"
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  async function restore(file: File) {
    try {
      const b = JSON.parse(await file.text())
      if (b.format !== "Lens-profile-1" || !b.values) throw Error()
      const entries = Object.entries(b.values)
      for (const [k, v] of entries) {
        if (!(select(k) || scratch(k)) || typeof v !== "string") throw Error()
        if (k === "lens-motion") {
          if (!["standard", "light", "off"].includes(v)) throw Error()
          continue
        }
        const parsed = JSON.parse(v)
        if (k === "lens-standards-v1" && validate(parsed)) throw Error()
        if (k === "lens-common-v1" && (!Array.isArray(parsed) || parsed.some((x) => typeof x !== "string")))
          throw Error()
        if (
          k.startsWith("lens-live-") &&
          (!Array.isArray(parsed) ||
            parsed.some(
              (x) =>
                typeof x.text !== "string" ||
                !Number.isFinite(x.time) ||
                !["面试官", "候选人", "待核对"].includes(x.role),
            ))
        )
          throw Error()
      }
      if (
        !(await promptUser({
          title: "导入偏好与草稿？",
          message:
            "请仅导入自己导出的文件。导入会替换通用考察点和 AI 偏好，保留本机已有草稿，完成后刷新页面。",
          action: "导入并刷新",
        }))
      )
        return
      for (const [k, v] of entries) {
        const store = scratch(k) ? sessionStorage : localStorage
        if (
          !store.getItem(k) ||
          k === "lens-motion" ||
          k === "lens-standards-v1" ||
          k === "lens-common-v1" ||
          k === "lens-local-only"
        )
          store.setItem(k, v as string)
      }
      location.reload()
    } catch {
      await promptUser({ title: "导入失败", message: "请检查文件格式及本地存储空间。" })
    }
  }
  return (
    <details className="card pad">
      <summary>导入和导出偏好与草稿</summary>
      <p>
        包含本机考察标准、AI
        开关与本机未提交草稿，可能含内部标准和候选人资料。请妥善保管，导入后清理文件。不会导出密钥或数据库。
      </p>
      {desktop && (
        <p>
          数据库备份和恢复请使用顶部「工作台」菜单。快捷键仅在实时面试页面启用，Alt + Q 打开或隐藏悬浮窗，Alt
          + Shift + Q 智能追问，Alt + Shift + N 下一题。
        </p>
      )}
      <Button onClick={download}>导出偏好和草稿</Button>
      <label className="btn">
        导入文件
        <input
          type="file"
          hidden
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void restore(f)
            e.target.value = ""
          }}
        />
      </label>
    </details>
  )
}
