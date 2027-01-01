import { Button } from "../../shared/Button"
import { useState, useEffect } from "react"
type Receipt = { time: number; ok: boolean }
export function useReceipt(provider: string, persistent: boolean) {
  const id = "lens-test-" + provider
  const [last, show] = useState<Receipt | undefined>()
  useEffect(() => {
    try {
      show(JSON.parse((persistent ? localStorage : sessionStorage).getItem(id) || "null") || undefined)
    } catch {
      show(undefined)
    }
  }, [id, persistent])
  function record(ok?: boolean, keep = persistent) {
    const value = ok === undefined ? undefined : { ok, time: Date.now() }
    show(value)
    try {
      for (const storage of [sessionStorage, localStorage]) storage.removeItem(id)
      if (value) (keep ? localStorage : sessionStorage).setItem(id, JSON.stringify(value))
    } catch {}
  }
  return { last, record }
}
export function KeyStatus({
  title,
  enabled,
  token,
  server,
  stored,
  last,
  region,
}: {
  title: string
  enabled: boolean
  token?: string
  server?: boolean
  stored: boolean
  last?: Receipt
  region?: string
}) {
  const ready = token || server
  return (
    <>
      <div className="configHead">
        <h2>{title}</h2>
        <span className="keyBadge" data-enabled={!!ready && enabled}>
          {!ready ? "未配置" : enabled ? "已配置 · 已启用" : "已配置 · 已停用"}
        </span>
      </div>
      {ready && (
        <dl className="keyFacts">
          <dt>API Key</dt>
          <dd>{token ? "••••••••" + token.slice(-4) : "使用服务端密钥"}</dd>
          <dt>保存方式</dt>
          <dd>{!token ? "服务端管理" : stored ? "已在本机加密保存" : "仅本次会话"}</dd>
          {region && (
            <>
              <dt>服务地域</dt>
              <dd>{region}</dd>
            </>
          )}
          <dt>最近验证</dt>
          <dd data-check={last?.ok}>
            {last
              ? (last.ok ? "验证成功" : "验证失败") +
                " · " +
                new Date(last.time).toLocaleString("zh-CN", { hour12: false })
              : "待验证 · 暂无验证记录"}
          </dd>
        </dl>
      )}
    </>
  )
}

export function RemoveKey({
  name,
  disabled,
  clear,
}: {
  name: string
  disabled: boolean
  clear: () => Promise<void>
}) {
  const [confirming, ask] = useState(false)
  return confirming ? (
    <div className="configActions">
      <span>确认清除此设备上的{name}密钥？</span>
      <Button disabled={disabled} onClick={() => ask(false)}>
        取消
      </Button>
      <Button
        disabled={disabled}
        onClick={() => {
          ask(false)
          void clear()
        }}
      >
        确认清除
      </Button>
    </div>
  ) : (
    <button className="textLink" disabled={disabled} onClick={() => ask(true)}>
      清除{name}密钥
    </button>
  )
}
