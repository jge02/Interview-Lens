import { Button } from "../../shared/Button"

import { RefreshCoverage } from "./refreshCoverage"
import { dimensions } from "../../../lib/preparation/planning"
import { Mic, Square } from "lucide-react"
import { stamp } from "../../../lib/live/live"
import { ProgressCount, Wave } from "../../shared/motion"
import Floating from "./floating"

import { useLive } from "./useLive"
import { TranscriptPanel } from "./TranscriptPanel"
import { AssistantPanel } from "./AssistantPanel"
export default function Live(props: Parameters<typeof useLive>[0]) {
  const state = useLive(props)
  const {
    pending,
    order,
    meter,
    reverse,
    incoming,
    cursor,
    question,
    typeChat,
    reply,
    basis,
    assistantError,
    points,
    core,
    prevIndex,
    nextIndex,
    rows,
    blocks,
    selectedRow,
    focusRow,
    refresh,
    progress,
    speech,
    channels,
    preview,
    mode,
    choose,
    cloud,
    status,
    msg,
    loading,
    elapsed,
    saved,
    running,
    busy,
    generate,
    start,
    primary,
    chooseQuestion,
    extra,
    notice,
    summary,
    complete,
    end,
  } = state.shell
  if (saved)
    return (
      <section className="card liveLens" data-capturing="false">
        <h2>面试已结束</h2>
        <p>转录已保存，请确认面试记录。</p>
      </section>
    )
  return (
    <>
      <section className="liveLens card" aria-label="实时面试" data-capturing={busy}>
        <header>
          <div>
            <h2>实时面试</h2>
            {running && <small className="autoDraft">转录自动暂存于本机</small>}
          </div>
          <strong className="captureState">
            {running && (
              <>
                <i className="recordDot" />
                <Wave meter={meter.main} />
              </>
            )}
            {status}　{stamp(elapsed)}
          </strong>
          <Floating
            reverse={reverse}
            incoming={blocks.find((b) => b.parts[0] === incoming)}
            meter={meter.popup}
            progress={progress}
            target={extra}
            refresh={refresh}
            prevIndex={prevIndex}
            nextIndex={nextIndex}
            rows={blocks}
            basis={basis}
            preview={running ? preview : {}}
            selected={selectedRow}
            select={focusRow}
            questions={order.map((i) => points[i].ask)}
            count={core.length}
            cursor={cursor}
            choose={chooseQuestion}
            elapsed={elapsed}
            status={status}
            loading={loading}
            message={assistantError || msg}
            tip={primary}
            reply={reply}
            draft={question}
            typeChat={typeChat}
            cloud={cloud}
            generate={(chat) => void generate(chat)}
          />
          {running && (
            <>
              <Button onClick={() => void end(true)}>暂停</Button>
              <Button variant="primary" onClick={() => void end()} disabled={pending}>
                <Square size={14} />
                结束面试
              </Button>
            </>
          )}
        </header>
        {!busy && (
          <>
            <div className="liveSettings">
              <select aria-label="面试方式" value={mode} onChange={(e) => choose(e.target.value)}>
                <option>线上</option>
                <option>线下</option>
              </select>
              <Button variant="primary" disabled={pending} onClick={start}>
                <Mic size={16} />
                {rows.length ? "继续录制" : "开始面试"}
              </Button>
            </div>
            <p>
              {mode === "线上"
                ? window.lensDesktop
                  ? "请戴耳机。开始后将采集麦克风和全部系统声音，不保存屏幕画面。"
                  : "请戴耳机并共享会议声音。麦克风记为面试官，共享音频记为候选人。"
                : "共用麦克风，结束后可核对发言人。"}
              {speech
                ? "已选千问，语音片段会发往百炼" +
                  (speech.region === "cn-beijing" ? "北京" : "新加坡") +
                  "，按量计费。"
                : "语音仅在本机转写。"}
            </p>
          </>
        )}
        {running && speech && (
          <small>
            {Object.entries(channels)
              .map(([r, t]) => (r === "待核对" ? "共用麦克风" : r) + " · " + t)
              .join("　｜　")}
          </small>
        )}

        {msg && <p role="alert">{msg}</p>}
        <div className="interviewSplit">
          <TranscriptPanel {...state.transcript} />
          <AssistantPanel {...state.assistant} />
        </div>
        {summary && (
          <details className="liveMore">
            <summary>阶段回顾</summary>
            <p>{summary}</p>
          </details>
        )}
        {!busy && rows.length > 0 && (
          <footer>
            <small>结束后可核对转录、选择分析材料</small>
            <Button variant="primary" disabled={pending} onClick={() => void complete()}>
              结束面试
            </Button>
          </footer>
        )}
      </section>
      {notice && (
        <div className="coverageNotice" role="status">
          {notice}
        </div>
      )}
      <details className="card coverage">
        <summary>
          <b>考察进度</b>
          {dimensions.map((d) => {
            const items = progress.filter((x) => x.group === d)
            return (
              <small key={d}>
                {d} <ProgressCount value={items.filter((x) => x.level === 2).length} total={items.length} />
              </small>
            )
          })}
          <span>查看详情</span>
          <RefreshCoverage state={refresh} />
        </summary>

        <p>仅统计已有候选人回答证据的考察点。点击考察点切换主问题，展开状态可看原话，进度不代表评分。</p>
        {dimensions.map((d) => {
          const group = progress.filter((x) => x.group === d)
          return group.length ? (
            <section key={d}>
              <h3>
                {d}
                <small>
                  {group.filter((x) => x.level === 2).length} / {group.length}
                </small>
              </h3>
              {group.map((x) => (
                <div className="pointRow" key={x.i}>
                  <button
                    className="switchPoint"
                    aria-pressed={x.i === order[cursor]}
                    title={x.pt.ask}
                    onClick={() => {
                      extra(x)
                      document.querySelector(".questionNav")?.scrollIntoView({ block: "nearest" })
                    }}
                  >
                    {x.pt.name}
                  </button>
                  <details>
                    <summary title="查看依据">
                      <small className={"coverage" + x.level}>
                        {["未涉及", "建议深挖", "已有证据"][x.level]} ▾
                      </small>
                    </summary>
                    <p>
                      {x.row
                        ? stamp(x.row.time) + "　" + x.row.text
                        : x.asked
                          ? "已问到，尚无明确回答。"
                          : "尚未找到相关原话。"}
                    </p>
                    {x.row && <p>{x.reason}</p>}
                    <p>{x.pt.ask}</p>
                  </details>
                </div>
              ))}
            </section>
          ) : null
        })}
        {rows.some((r) => r.role === "待核对") && <p>共用麦克风的发言可在面试结束后核对。</p>}
      </details>
    </>
  )
}
