import { promptUser } from "../../shared/prompt"
import { Button } from "../../shared/Button"

import { useEffect, useRef, useState } from "react"
import { extract } from "../../../lib/materials/resume"
import type { Job } from "../../../lib/domain"
import { Mail, RefreshCw } from "lucide-react"
import "./mail.css"

export type Invitation = {
  id: string
  from: string
  subject: string
  name: string
  title: string
  when: string
  round: string
  link: string
  file?: string
  resume?: string
  issue: string
}
type Status = {
  user: string
  senders: string
  mode: string
  busy: boolean
  last: number
  error: string
  items: Invitation[]
}
const empty: Status = { user: "", senders: "", mode: "未连接", busy: false, last: 0, error: "", items: [] }
export function useMailbox() {
  const [status, set] = useState(empty)
  const parsing = useRef(false)
  async function refresh(op = "status", arg?: unknown) {
    const api = window.lensDesktop
    if (!api?.mail) return
    try {
      const next = (await api.mail(op, arg)) as Status
      if (next) set(next)
    } catch {
      set((old) => ({ ...old, busy: false, error: "邮箱同步暂不可用，请重试。" }))
    }
  }
  useEffect(() => {
    const api = window.lensDesktop
    if (!api?.onMail) return
    const update = () => void refresh()
    const off = api.onMail(update)
    const online = () => void refresh("online")
    window.addEventListener("online", online)
    update()
    return () => {
      window.removeEventListener("online", online)
      off()
    }
  }, [])
  // Process one file at a time. Only text is retained after local extraction.
  useEffect(() => {
    const item = status.items.find((x) => x.file && x.resume === undefined)
    if (!item?.file || parsing.current || status.error === "邮箱同步暂不可用，请重试。") return
    const file = item.file
    parsing.current = true
    void (async () => {
      let text = ""
      try {
        const base64 = await window.lensDesktop?.mail("file", { id: item.id })
        if (typeof base64 === "string" && base64) {
          const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0))
          const { readResume } = await import("../../../lib/materials/readers")
          text = (await readResume(new File([bytes], file), () => {})).trim()
        }
      } catch {
        /* retain the invitation for manual completion */
      }
      parsing.current = false
      await refresh("parsed", { id: item.id, text: text.length <= 60000 ? text : "" })
    })()
  }, [status])
  return { status, refresh }
}
type Mailbox = ReturnType<typeof useMailbox>
export function MailSettings({ mail }: { mail: Mailbox }) {
  const s = mail.status
  const pass = useRef<HTMLInputElement>(null)
  const [waiting, setWaiting] = useState(false)
  const [editing, edit] = useState(false)
  const [user, change] = useState(s.user)
  const [senders, filter] = useState(s.senders)
  const online = s.mode === "已连接"
  return (
    <section className="card pad mailSetup">
      <div className="line">
        <h2>QQ 邮箱</h2>
        <strong className={online ? "mailOnline" : ""}>{s.busy ? "同步中…" : s.mode}</strong>
      </div>
      {s.user && !editing ? (
        <>
          <h3>{s.user.replace(/^(.{2}).*?(..@)/, "$1****$2")}</h3>
          <p>
            {s.mode === "授权失败" ? "同步已暂停" : "每 3 分钟自动同步"} ·{" "}
            {s.last ? "上次同步 " + new Date(s.last).toLocaleString("zh-CN") : "尚未同步"}
          </p>
          <div className="buttons">
            <Button variant="primary" disabled={s.busy} onClick={() => void mail.refresh("sync")}>
              <RefreshCw size={16} />
              立即同步
            </Button>
            <Button
              disabled={s.busy}
              onClick={() => {
                change(s.user)
                filter(s.senders)
                edit(true)
              }}
            >
              修改设置
            </Button>
            <Button
              onClick={async () => {
                if (
                  await promptUser({
                    title: "断开 QQ 邮箱？",
                    message: "将清除本机 QQ 邮箱授权码，保留已导入的面试和同步位置。",
                    action: "断开连接",
                    destructive: true,
                  })
                )
                  void mail.refresh("disconnect")
              }}
            >
              断开连接
            </Button>
          </div>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (waiting || !pass.current) return
            const code = pass.current.value
            pass.current.value = ""
            setWaiting(true)
            await mail.refresh("connect", { user, pass: code, senders })
            setWaiting(false)
            edit(false)
          }}
        >
          <p>首次连接只同步之后收到的面试邀请。简历在本机解析，确认后才生成提纲。</p>
          <div className="fields">
            <label>
              邮箱地址
              <input
                required
                type="email"
                value={user}
                placeholder="你的账号@qq.com"
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <label>
              客户端授权码
              <input
                type="password"
                autoComplete="new-password"
                ref={pass}
                required
                placeholder="请勿输入 QQ 登录密码"
              />
            </label>
          </div>
          <label>
            限定发件人（可选）
            <input
              value={senders}
              placeholder="例如 hr@example.com，多个地址用逗号分隔"
              onChange={(e) => filter(e.target.value)}
            />
          </label>
          <p>
            在 QQ 邮箱网页版设置中开启 IMAP
            服务并生成授权码。连接成功后授权码加密保存在本机。建议限定招聘系统或 HR 的发件地址。
          </p>
          <div className="buttons">
            {editing && (
              <button type="button" className="btn" onClick={() => edit(false)}>
                取消
              </button>
            )}
            <Button variant="primary" disabled={waiting || s.busy}>
              {waiting ? "正在验证…" : "验证并开启同步"}
            </Button>
          </div>
        </form>
      )}
      {s.error && <p role="alert">{s.error}</p>}
      {(!s.user || editing) && (
        <p>
          识别“面试邀请”“面试通知”“面试安排”等标题。支持单份 PDF、DOCX、TXT 简历（附件 ≤ 8 MB，整封 ≤ 12
          MB）。不自动打开链接，不修改邮件已读状态。
        </p>
      )}
    </section>
  )
}
export function matchInvitation(item: Invitation, jobs: Job[]) {
  const info = extract(item.resume || "")
  const name = item.name || info.name
  const title = item.title || info.title
  const normalize = (s: string) => s.normalize("NFKC").replace(/\s/g, "").toLowerCase()
  const options = title ? jobs.filter((j) => normalize(j.title) === normalize(title)) : []
  const template = options.length === 1 ? options[0].title : ""
  return { name, title: template || title, template }
}
export function PendingMail({
  mail,
  jobs,
  open,
  disabled,
}: {
  mail: Mailbox
  jobs: Job[]
  open: (item: Invitation) => void
  disabled: boolean
}) {
  const { items } = mail.status
  if (!items.length) return null
  return (
    <section className="mailPending">
      <h2>待确认面试 · {items.length}</h2>
      <div className="card">
        {items.map((item) => {
          const { name, title, template } = matchInvitation(item, jobs)
          const reading = item.file && item.resume === undefined
          return (
            <div className="mailRow" key={item.id}>
              <Mail size={19} />
              <div>
                <strong>
                  {name || "姓名待确认"} · {title || "岗位待确认"}
                </strong>
                <small>
                  {[
                    item.when,
                    item.round,
                    reading ? "正在解析简历…" : item.issue || "已解析简历",
                    template ? "已匹配常用岗位" : "待核对岗位",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <button disabled={disabled || !!reading} className="btn" onClick={() => open(item)}>
                核对材料
              </button>
              <button
                disabled={disabled}
                onClick={async () => {
                  if (
                    await promptUser({
                      title: "忽略这封邀请？",
                      message: "将移除本机待确认材料，原邮件不受影响。",
                      action: "忽略邀请",
                      destructive: true,
                    })
                  )
                    void mail.refresh("remove", { id: item.id })
                }}
              >
                忽略
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
