import { Button } from "../../shared/Button"

import StandardsEditor from "../settings/standardsEditor"
import { type Standards } from "../../../lib/preparation/standards"
import { KeyStatus, RemoveKey } from "../settings/keyStatus"
import { motionModes, useMotion } from "../../shared/motion"
import { useMailbox, MailSettings } from "../mailbox/mail"
import SpeechSettings from "../settings/speechSettings"
import { Transfer } from "../settings/desktop"
import { Data } from "../../../lib/domain"
import type { Workspace } from "../../useWorkspace"

type Props = {
  workspace: Pick<Workspace, "useAI" | "keySettings" | "send">
  motion: ReturnType<typeof useMotion>
  mail: ReturnType<typeof useMailbox>
  prefTab: number
  choosePref: (tab: number) => void
  go: (tab: number) => void
  data: Data
  labelsLocal: string[]
  rules: Standards
  aiReady: boolean
  blocked: boolean
  standards: string
  local: (s: string) => void
  setRules: (v: Standards) => void
  setCommon: (v: string[]) => void
  serverAI: boolean
}
export function Preferences({
  workspace,
  motion,
  mail,
  prefTab,
  choosePref,
  go,
  data,
  labelsLocal,
  rules,
  aiReady,
  blocked,
  standards,
  local,
  setRules,
  setCommon,
  serverAI,
}: Props) {
  const { useAI, send, keySettings } = workspace
  const {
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
  } = keySettings
  return (
    <div className="prefs">
      <h1>工作偏好</h1>
      <div className="segBar">
        {["常规设置", "考察标准", "模型与密钥", "邮箱同步"].map((d, i) => (
          <button key={d} aria-pressed={prefTab === i} onClick={() => choosePref(i)}>
            {d}
          </button>
        ))}
      </div>
      {prefTab === 3 && <MailSettings mail={mail} />}
      {prefTab === 1 && (
        <StandardsEditor
          value={rules}
          labels={labelsLocal}
          ai={useAI}
          jobs={() => go(2)}
          save={(v) => {
            localStorage.setItem("lens-standards-v1", JSON.stringify(v))
            setRules(v)
            const common = [v[0].map((x) => x.name).join("，")]
            setCommon(common)
            localStorage.setItem("lens-common-v1", JSON.stringify(common))
          }}
        />
      )}
      {prefTab === 2 && (
        <section className="card pad keyConfig">
          <KeyStatus
            title="提问与分析 · DeepSeek"
            token={personal ? sessionStorage.getItem(keyStorage) || "" : ""}
            enabled={useAI}
            server={serverAI}
            stored={stored}
            last={last}
          />
          {prefTab === 2 && aiReady && (
            <label className="inline">
              <input
                type="checkbox"
                checked={useAI}
                onChange={(e) => {
                  localStorage.setItem("lens-local-only", e.target.checked ? "0" : "1")
                  setUseAI(e.target.checked)
                }}
              />
              使用 DeepSeek 出题、智能追问、Chat 和深度分析
            </label>
          )}

          {aiReady && !changing ? (
            <div className="configActions">
              <Button disabled={verifying || blocked} onClick={() => verifyKey(true)}>
                {verifying ? "验证中…" : "测试连接"}
              </Button>
              <Button
                disabled={verifying || blocked}
                onClick={() => {
                  remember(stored)
                  changeKey(true)
                  setKeyMessage("")
                }}
              >
                {personal ? "更换密钥" : "使用个人密钥"}
              </Button>
              {personal && <RemoveKey name=" DeepSeek " disabled={verifying || blocked} clear={clearKey} />}
            </div>
          ) : (
            <div className="configInset">
              <div className="keyFields">
                <input
                  ref={keyInput}
                  type="password"
                  autoComplete="off"
                  disabled={verifying || blocked}
                  aria-label="DeepSeek API Key"
                  placeholder="粘贴 DeepSeek API Key"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void verifyKey()
                  }}
                />
                <Button variant="primary" disabled={verifying || blocked} onClick={() => verifyKey()}>
                  {verifying ? "验证中…" : "验证并启用"}
                </Button>
                {aiReady && (
                  <Button
                    disabled={verifying}
                    onClick={() => {
                      changeKey(false)
                      setKeyMessage("")
                    }}
                  >
                    取消
                  </Button>
                )}
              </div>
              {window.lensDesktop && (
                <label className="inline">
                  <input
                    type="checkbox"
                    disabled={verifying}
                    checked={rememberKey}
                    onChange={(e) => remember(e.target.checked)}
                  />
                  验证成功后在本机加密保存
                </label>
              )}
            </div>
          )}
          {keyMessage && <p role="status">{keyMessage}</p>}
          <p>启用后会按需发送简历、岗位、考点简称和面试内容。内部标准原文仅在本机查看。</p>
        </section>
      )}
      {prefTab === 0 && <Transfer />}
      {prefTab === 2 && <SpeechSettings />}
      <section hidden={prefTab !== 0} className="card pad">
        <h2>我的工作方式</h2>
        <div className="motionSettings">
          <b>界面动效</b>
          <div className="segBar" role="group" aria-label="界面动效">
            {(Object.keys(motionModes) as Array<keyof typeof motionModes>).map((m) => (
              <button key={m} aria-pressed={motion.mode === m} onClick={() => motion.choose(m)}>
                {motionModes[m]}
              </button>
            ))}
          </div>
          <p>
            {motion.reduce
              ? "系统已开启减少动态效果，当前暂停动效。"
              : motion.mode === "standard"
                ? "水晶精灵、导航滑动、切题过渡和录音音量指示。"
                : motion.mode === "light"
                  ? "仅保留短暂淡入和颜色变化。"
                  : "关闭界面动画，保留文字和状态提示。"}
          </p>
        </div>
        <label>
          反馈长度
          <select
            value={data.style || "简洁"}
            onChange={(e) => send("preference", { style: e.target.value })}
          >
            <option>简洁</option>
            <option>详实</option>
          </select>
        </label>
        <label className="standardPicker">
          本地评价标准 · 仅本页会话<span className="btn">{standards ? "更换标准" : "选择 TXT"}</span>
          <input
            className="sr-only"
            type="file"
            accept=".txt"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file) local(await file.text())
              e.target.value = ""
            }}
          />
        </label>
        {standards && <Button onClick={() => local("")}>移除已载入标准</Button>}
        <p>在评分区匹配标准条目。标准原文不上传，不自动换算分数。</p>
      </section>
    </div>
  )
}
