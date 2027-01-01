import { ArrowUpRight, ContactRound, ChevronDown } from "lucide-react"
import type { InterviewState } from "../interview/useInterview"
export function CandidateBrief({
  app,
  points,
  priorGaps,
  sequence,
  brief,
  history,
  moreHistory,
  showHistory,
  questionNo,
  showQuestion,
  meta,
}: InterviewState["briefing"]) {
  return (
    <>
      {brief && (
        <aside className="candidateBrief card">
          <h2>
            <ContactRound size={19} />
            候选人速览
          </h2>
          {meta.length > 0 && <div className="profileMeta">{meta.join(" · ")}</div>}
          {(!history.length || app.mode === "DeepSeek") && <p className="briefIntro">{brief.intro}</p>}
          {brief.skills.length > 0 && (
            <div className="skillList" aria-label="简历提及的技能与工具">
              {brief.skills
                .filter((skill) => !history.slice(0, 2).some((e) => e.skills.includes(skill)))
                .slice(0, 5)
                .map((skill) => (
                  <span key={skill}>{skill}</span>
                ))}
            </div>
          )}
          {app.resume.trim() && !history.length && (
            <small>未识别到独立的工作、实习或项目经历，可在完整简历中查看原文。</small>
          )}
          {history.length > 0 && (
            <section className="experienceList">
              <h3>经历速览</h3>
              {history.slice(0, moreHistory ? history.length : 2).map((e, k) => {
                const linked = sequence.filter(({ i }) => e.questions.includes(i))
                return (
                  <article key={k} className="careerStop">
                    <div className="careerTop">
                      <strong>{e.org}</strong>
                      {e.dates && <time>{e.dates}</time>}
                    </div>
                    {e.role && <div className="careerRole">{e.role}</div>}
                    {e.work && <p>{e.work}</p>}
                    {!!e.skills.length && (
                      <div className="careerSkills">
                        {e.skills.map((t) => (
                          <span key={t}>{t}</span>
                        ))}
                      </div>
                    )}
                    {!!linked.length && (
                      <div className="careerLinks">
                        <span>相关问题</span>
                        {linked.map(({ i, pt }) => (
                          <button
                            key={i}
                            title={pt.ask}
                            aria-label={e.org + " · " + questionNo(i) + " " + pt.name}
                            onClick={() => showQuestion(i)}
                          >
                            {questionNo(i)}
                            <ArrowUpRight size={12} />
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                )
              })}
              {history.length > 2 && (
                <button
                  className="moreHistory"
                  aria-expanded={moreHistory}
                  onClick={() => showHistory(!moreHistory)}
                >
                  {moreHistory ? "收起经历" : "再看 " + (history.length - 2) + " 段经历"}
                  <ChevronDown size={14} />
                </button>
              )}
            </section>
          )}
          {!!priorGaps.length && (
            <div className="historyGap">
              <strong>历史反馈待核实</strong>
              {priorGaps.map((g) => (
                <div key={g}>{g}</div>
              ))}
            </div>
          )}
          {brief.fit.length > 0 ? (
            <>
              <h3>岗位对照</h3>
              {brief.fit.map(({ need, status, detail, question }, k) => {
                const target = question !== undefined && points[question] ? question : undefined
                const content = (
                  <span className="fitHead">
                    <strong>{need}</strong>
                    <span data-state={status}>{status}</span>
                    {target !== undefined && (
                      <span className="fitLink">
                        {questionNo(target)}
                        <ArrowUpRight size={13} />
                      </span>
                    )}
                  </span>
                )
                return target === undefined ? (
                  <div key={k} title={detail} className="fitItem">
                    {content}
                  </div>
                ) : (
                  <button
                    key={k}
                    className="fitItem"
                    title={detail + " · " + points[target].ask}
                    onClick={() => showQuestion(target)}
                  >
                    {content}
                  </button>
                )
              })}
            </>
          ) : null}
          {app.resume.trim() && (
            <button
              className="openResume"
              onClick={() => {
                const d = document.querySelector<HTMLDetailsElement>(".taskInfo")
                if (!d) return
                d.open = true
                const r = d.querySelector("details")
                if (r) r.open = true
                d.scrollIntoView({ block: "start", behavior: "smooth" })
              }}
            >
              查看完整简历 <ArrowUpRight size={14} />
            </button>
          )}
        </aside>
      )}
    </>
  )
}
