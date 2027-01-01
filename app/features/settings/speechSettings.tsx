import { Button } from "../../shared/Button"

import { useState, useRef, useEffect, useEffectEvent } from "react"
import { KeyStatus, RemoveKey, useReceipt } from "./keyStatus"
import { access, saveAccess, selected, requestSpeech } from "../../../lib/live/cloudSpeech"

export default function SpeechSettings() {
  const [saved, setSaved] = useState(access)
  const [enabled, enable] = useState(() => !!selected())
  const [workspace, setWorkspace] = useState(saved?.workspace || "")
  const [region, setRegion] = useState(saved?.region || "cn-beijing")
  const [remember, setRemember] = useState(false),
    [busy, wait] = useState(false),
    [msg, note] = useState("")
  const [editing, edit] = useState(false),
    [stored, store] = useState(false)
  const { last, record } = useReceipt("qwen", stored)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    void window.lensDesktop?.restoreKey("qwen").then((v) => {
      setRemember(!!v)
      store(!!v)
    })
  }, [])
  function select(cloud: boolean) {
    localStorage.setItem("lens-speech", cloud ? "qwen" : "local")
    enable(cloud)
  }
  async function verify(test = false) {
    const key = field.current?.value.trim() || saved?.key || ""
    if (!/^[!-~]{12,256}$/.test(key)) return note("请填入有效的百炼 API Key。")
    if (workspace.trim() && !/^[a-z0-9][a-z0-9-]{0,62}$/i.test(workspace.trim()))
      return note("请填写业务空间 ID，例如 ws- 开头的 ID，不是空间名称或地址。")
    wait(true)
    note("")
    try {
      const value = test && saved ? saved : { key, region, workspace: workspace.trim() }
      await requestSpeech("test", "", undefined, value)
      if (test) {
        record(true)
        note("当前密钥验证成功，未发送录音。")
        return
      }
      await saveAccess(value, remember)
      record(true, remember && !!window.lensDesktop)
      store(remember && !!window.lensDesktop)
      edit(false)
      setSaved(value)
      select(true)
      if (field.current) field.current.value = ""
      note("连接成功，已启用千问。测试没有发送录音。")
    } catch (e) {
      if (test) record(false)
      note(
        e instanceof Error && /^[一-龥]/.test(e.message)
          ? e.message
          : "连接失败，请检查网络和密钥。原设置未更改。",
      )
    } finally {
      wait(false)
    }
  }
  async function clear() {
    wait(true)
    try {
      await saveAccess(undefined, false)
      setSaved(undefined)
      record()
      store(false)
      edit(false)
      setRemember(false)
      select(false)
      setWorkspace("")
      if (field.current) field.current.value = ""
      note("百炼密钥已清除，已使用本地转写。")
    } catch {
      note("清除失败，请重试。")
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <section className="card pad keyConfig">
        <KeyStatus
          title="语音转写 · 千问"
          token={saved?.key}
          enabled={enabled}
          stored={stored}
          last={last}
          region={
            saved
              ? (saved.region === "cn-beijing" ? "北京" : "新加坡") + " · " + (saved.workspace || "公共入口")
              : ""
          }
        />
        <p>
          本地模式无需密钥。千问会将说话片段发送到所选地域的阿里云百炼，按音频时长计费。连接失败自动切回本地。
        </p>
        <div className="segBar">
          <button
            disabled={busy}
            aria-pressed={!enabled}
            onClick={() => {
              select(false)
              note("已切换为本地转写。")
            }}
          >
            本地 SenseVoice
          </button>
          <button
            disabled={busy || !saved}
            aria-pressed={enabled}
            onClick={() => {
              select(true)
              note("已启用验证过的千问配置。")
            }}
          >
            千问实时识别
          </button>
        </div>
        <p>阿里云百炼 · Qwen3-ASR-Flash-Realtime</p>
        {saved && !editing ? (
          <div className="configActions">
            <Button disabled={busy} onClick={() => verify(true)}>
              {busy ? "验证中…" : "测试连接"}
            </Button>
            <Button
              disabled={busy}
              onClick={() => {
                edit(true)
                setRemember(stored)
                note("")
              }}
            >
              更换密钥
            </Button>
            <RemoveKey name="百炼" disabled={busy} clear={clear} />
          </div>
        ) : (
          <div className="configInset">
            <div className="keyFields">
              <select
                aria-label="百炼地域"
                disabled={busy}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              >
                <option value="cn-beijing">北京（中国内地）</option>
                <option value="ap-southeast-1">新加坡（国际）</option>
              </select>
              <input
                disabled={busy}
                aria-label="百炼业务空间 ID"
                placeholder="业务空间 ID（选填）"
                autoComplete="off"
                value={workspace}
                onChange={(e) => setWorkspace(e.target.value)}
              />
            </div>
            {window.lensDesktop && (
              <label className="inline">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                验证后在此电脑加密记住百炼密钥
              </label>
            )}
            <div className="keyFields">
              <input
                ref={field}
                disabled={busy}
                type="password"
                autoComplete="off"
                aria-label="百炼 API Key"
                placeholder={saved ? "留空复测原密钥，输入新密钥可更换" : "粘贴百炼 API Key"}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void verify()
                }}
              />
              <Button variant="primary" disabled={busy} onClick={() => verify()}>
                {busy ? "连接中…" : "验证并启用千问"}
              </Button>
              {saved && (
                <Button
                  disabled={busy}
                  onClick={() => {
                    setRegion(saved.region)
                    setWorkspace(saved.workspace)
                    edit(false)
                    note("")
                  }}
                >
                  取消
                </Button>
              )}
            </div>
          </div>
        )}
        {msg && <p role="status">{msg}</p>}
      </section>
      <NetworkSettings region={region} />
    </>
  )
}

function NetworkSettings({ region }: { region: string }) {
  const [mode, setMode] = useState(""),
    [busy, wait] = useState(false),
    [msg, note] = useState("")
  const [results, show] = useState<{ deepseek: string; qwen: string }>()
  async function network(change?: string, test = false) {
    wait(true)
    note("")
    show(undefined)
    try {
      const response = await fetch("/api", {
        method: "POST",
        headers: { "content-type": "application/json", "x-lens": "1" },
        body: JSON.stringify({ op: "network", rev: 0, mode: change, test, region }),
      })
      const data = await response.json()
      if (!response.ok || !data.mode) throw Error()
      setMode(data.mode)
      if (test) show(data)
      if (change) note("已保存，新连接生效。")
    } catch {
      note("连接设置暂不可用，请重试。")
    } finally {
      wait(false)
    }
  }
  const loadNetwork = useEffectEvent(() => network())
  useEffect(() => {
    void loadNetwork()
  }, [])
  useEffect(() => show(undefined), [region])
  return (
    <section className="card pad keyConfig">
      <h2>网络连接</h2>
      <div className="keyFields">
        <select
          aria-label="网络连接方式"
          disabled={busy || !mode}
          value={mode}
          onChange={(e) => void network(e.target.value)}
        >
          <option value="auto">智能连接（推荐）</option>
          <option value="direct">始终直连</option>
          <option value="system">跟随系统代理</option>
        </select>
        <Button disabled={busy} onClick={() => void network(undefined, true)}>
          {busy ? "处理中…" : "测试网络"}
        </Button>
      </div>
      <p>
        {mode === "direct"
          ? "只尝试直连。"
          : mode === "system"
            ? "优先使用 Windows 本机代理，未开启时直连。"
            : "DeepSeek 和千问分别优先直连，连接失败再尝试 Windows 本机代理。"}{" "}
        不更改系统设置。
      </p>
      {results && (
        <p role="status">
          DeepSeek · {results.deepseek}　千问（{region === "cn-beijing" ? "北京" : "新加坡"}） ·{" "}
          {results.qwen}
          <br />
          仅检查网络，未验证密钥或业务空间。
        </p>
      )}
      {msg && <p role="status">{msg}</p>}
    </section>
  )
}
