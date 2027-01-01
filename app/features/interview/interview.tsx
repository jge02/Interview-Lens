import { Button } from "../../shared/Button"

import { combine } from "../../../lib/materials/transcript"
import { currentSource } from "../../../lib/materials/records"
import RecordPanel from "../interview/recordPanel"
import Live from "../live/live"

import { useInterview } from "./useInterview"
import { CandidateBrief } from "../preparation/CandidateBrief"
import { QuestionList } from "../preparation/QuestionList"
import { ReviewPanel } from "../analysis/ReviewPanel"
import { FeedbackPanel } from "../feedback/FeedbackPanel"
export default function Interview(props: Parameters<typeof useInterview>[0]) {
  const state = useInterview(props)
  const {
    app,
    locked,
    prepareMs,
    memo,
    review,
    answers,
    sync,
    useAI,
    busy,
    msg,
    dirty,
    recording,
    setRecording,
    session,
    list,
    source,
    showRecord,
    viewRecord,
    stage,
    stageRef,
    store,
    finishLive,
    noteCount,
    go,
    ready,
    lines,
    run,
    wording,
    sequence,
  } = state.shell
  return (
    <div className="lens">
      <div className="line toolbar">
        <div ref={stageRef} className="switches workTabs">
          <button disabled={recording || busy} className={stage === 2 ? "active" : ""} onClick={() => go(2)}>
            1　面试准备
          </button>
          <button disabled={busy || recording} className={stage === 3 ? "active" : ""} onClick={() => go(3)}>
            2　面试记录
          </button>
          <button disabled={recording || busy} className={stage === 4 ? "active" : ""} onClick={() => go(4)}>
            3　分析与评分
          </button>
          <button
            disabled={busy || recording || !ready}
            className={stage === 5 ? "active" : ""}
            onClick={() => go(5)}
          >
            4　反馈确认
          </button>
        </div>
        <small>
          {stage === 2
            ? sync ||
              app.mode +
                (prepareMs && app.mode === "DeepSeek" ? " · " + (prepareMs / 1000).toFixed(1) + " 秒" : "")
            : dirty
              ? "已暂存于当前窗口"
              : stage === 5
                ? review.mode
                : ""}
        </small>
      </div>

      {msg && (
        <p role="status" className="success">
          {msg}
        </p>
      )}
      {stage === 3 && !recording && (
        <div className="segBar recordTabs">
          <button disabled={busy} aria-pressed={!showRecord} onClick={() => viewRecord(false)}>
            实时面试
          </button>
          <button disabled={busy} aria-pressed={showRecord} onClick={() => viewRecord(true)}>
            面试材料{list.length ? " · " + list.length : ""}
          </button>
        </div>
      )}
      <div data-stage={stage} className={stage === 3 && !showRecord ? "jointDesk" : undefined}>
        {stage === 3 && !showRecord && (
          <Live
            app={{ ...app, job: { ...app.job, points: wording } }}
            order={sequence.map((s) => s.i)}
            ai={useAI}
            pending={busy || locked}
            onBusy={setRecording}
            finish={finishLive}
          />
        )}
        <div className={stage === 2 ? "prepOnly" : stage === 3 && !showRecord ? "hiddenReview" : ""}>
          {stage === 4 && <h2 className="jointTitle">分析与评分</h2>}
          {stage === 3 && showRecord && (
            <>
              <RecordPanel
                session={session}
                list={list}
                selected={session.selectedRecord || ""}
                busy={busy || locked}
                ai={useAI}
                store={store}
                analyze={(record) => void run("analyze", false, record)}
              />
              {noteCount > 0 && (
                <Button
                  disabled={busy || locked}
                  onClick={() => {
                    const id = crypto.randomUUID()
                    void store(
                      [
                        {
                          id,
                          name: "提纲笔记",
                          kind: "会议笔记",
                          body: combine("", answers, memo),
                          version: 1,
                        },
                      ],
                      id,
                    )
                  }}
                >
                  将 {noteCount} 条提纲笔记另存为一份材料
                </Button>
              )}
            </>
          )}
          {stage === 4 && !ready && (
            <section className="card analysisWait">
              <h2>暂无分析结果</h2>
              <p>请先选择一份面试记录进行分析。</p>
              <Button
                variant="primary"
                onClick={() => {
                  viewRecord(true)
                  go(3)
                }}
              >
                前往面试记录 →
              </Button>
            </section>
          )}
          {stage === 4 && ready && source && (
            <p className="jointHint">
              分析依据 · {source.name}
              {currentSource(session, source) ? "" : "（修改前）"}
              {review.reanalyzed ? "　已更新依据，人工填写内容已保留，请重新核对。" : ""}
            </p>
          )}
          {stage === 4 && ready && !lines.some((x) => x.speaker) && (
            <p className="speakerCheck">未找到可确认的候选人回答，证据不足。请核对发言人或更换材料。</p>
          )}

          <CandidateBrief {...state.briefing} />
          <div className="questions">
            <QuestionList {...state.questions} />
            <ReviewPanel {...state.scoring} />
            <FeedbackPanel {...state.feedback} />
          </div>
        </div>
      </div>
    </div>
  )
}
