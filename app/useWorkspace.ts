import { useReceipt } from "./features/settings/keyStatus"
import { recoverAccess } from "../lib/live/cloudSpeech"
import { useState, useEffect, useRef } from "react"
import { Data } from "../lib/domain"
import { classify } from "../lib/providers/assistant"
type Box = { localAxes?: string[]; data: Data; rev: number; ai: boolean; extra: string; msg: string }

// Serialize workspace writes so each request sees the previous response revision.
export function useWorkspace() {
  const [box, setBox] = useState<Box>(),
    ref = useRef<Box | undefined>(undefined)
  const [task, start] = useState(""),
    [toast, setToast] = useState(""),
    [error, setError] = useState(""),
    [useAI, setUseAI] = useState(false)
  const [personal, setPersonal] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [keyMessage, setKeyMessage] = useState("")
  const keyInput = useRef<HTMLInputElement>(null)
  const [rememberKey, remember] = useState(false)
  const keyStorage = "lens-deepseek-session"
  const [changing, changeKey] = useState(false),
    [stored, storeKey] = useState(false)
  const { last, record } = useReceipt("deepseek", stored || !personal)
  async function verifyKey(test = false) {
    const field = keyInput.current
    const value = test ? sessionStorage.getItem(keyStorage) || "" : field?.value.trim() || ""
    if (!test && (!field || !value || !/^[!-~]{12,256}$/.test(value))) {
      setKeyMessage("请粘贴完整的 DeepSeek API Key。")
      return
    }
    setVerifying(true)
    setKeyMessage("")
    try {
      const response = await fetch("/api", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-lens": "1",
          ...(value ? { "x-lens-key": value } : {}),
        },
        body: JSON.stringify({ op: "verifyKey", rev: ref.current?.rev }),
      })
      const result = await response.json()
      if (!response.ok || !result.ok) {
        if (test) record(false)
        setKeyMessage(result.error || "验证失败，请重试。")
        return
      }
      if (test) {
        record(true)
        setKeyMessage("当前密钥验证成功。")
        return
      }
      if (window.lensDesktop && !(await window.lensDesktop.saveKey(rememberKey ? value : ""))) {
        setKeyMessage("Windows 加密存储不可用，请取消记住密钥后重试。")
        return
      }
      sessionStorage.setItem(keyStorage, value)
      if (field) field.value = ""
      record(true, rememberKey && !!window.lensDesktop)
      storeKey(rememberKey && !!window.lensDesktop)
      changeKey(false)
      setPersonal(true)
      localStorage.removeItem("lens-local-only")
      setUseAI(true)
      setKeyMessage("验证成功，已启用个人密钥。")
    } catch {
      if (test) record(false)
      setKeyMessage("无法验证或保存密钥，请检查连接和本机设置。")
    } finally {
      setVerifying(false)
    }
  }
  async function clearKey() {
    if (window.lensDesktop && !(await window.lensDesktop.saveKey("").catch(() => false)))
      return setKeyMessage("清除失败，请重试。")
    remember(false)
    storeKey(false)
    record()
    changeKey(false)
    sessionStorage.removeItem(keyStorage)
    if (keyInput.current) keyInput.current.value = ""
    setPersonal(false)
    setUseAI(!!ref.current?.ai && localStorage.getItem("lens-local-only") !== "1")
    setKeyMessage(ref.current?.ai ? "已恢复服务端密钥。" : "已清除个人密钥，当前使用本地模式。")
  }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  function note(s: string) {
    setToast(s)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(""), 4800)
  }
  useEffect(() => {
    let live = true
    Promise.all([
      Promise.resolve(window.lensDesktop?.restoreKey()).catch(() => ""),
      recoverAccess().catch(() => {}),
    ])
      .then(([key]) => {
        if (key && live) {
          sessionStorage.setItem(keyStorage, key)
          remember(true)
          storeKey(true)
        }
        return fetch("/api")
      })
      .then((r) => r.json())
      .then((b) => {
        if (!live) return
        if (b.error) throw Error(b.error)
        ref.current = b
        setBox(b)
        const activeKey = !!sessionStorage.getItem(keyStorage)
        setPersonal(activeKey)
        setUseAI((b.ai || activeKey) && localStorage.getItem("lens-local-only") !== "1")
      })
      .catch((e) => setError(e.message))
    return () => {
      live = false
    }
  }, [])
  const queue = useRef(Promise.resolve())
  function send(op: string, args: object = {}): Promise<Box | undefined> {
    if (classify("", JSON.stringify(args)) === "本地标准") {
      note("检测到内部标准，已阻止提交。请在「工作偏好」中单独载入标准。")
      return Promise.resolve(undefined)
    }
    const post = async () => {
      try {
        const token = ["describe", "extractSkills", "create", "analyze"].includes(op)
          ? sessionStorage.getItem(keyStorage)
          : null
        const res = await fetch("/api", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-lens": "1",
            ...(token ? { "x-lens-key": token } : {}),
          },
          body: JSON.stringify({ op, rev: ref.current?.rev, ...args }),
        })
        const b = await res.json()
        if (!res.ok) throw Error(b.error)
        ref.current = b
        setBox(b)
        if (b.msg) note(b.msg)
        return b as Box
      } catch (err) {
        note(err instanceof Error ? err.message : "连接失败")
        return undefined
      }
    }
    const task = queue.current.then(post)
    queue.current = task.then(() => {})
    return task
  }
  return {
    task,
    start,
    toast,
    setToast,
    error,
    useAI,
    personal,
    box,
    note,
    send,
    keySettings: {
      personal,
      verifying,
      keyMessage,
      setKeyMessage,
      keyInput,
      rememberKey,
      remember,
      keyStorage,
      changing,
      changeKey,
      stored,
      last,
      verifyKey,
      clearKey,
      setUseAI,
    },
  }
}
export type Workspace = ReturnType<typeof useWorkspace>
