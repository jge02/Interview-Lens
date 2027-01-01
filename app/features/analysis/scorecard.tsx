import { Button } from "../../shared/Button"
import { useIndicator } from "../../shared/motion"
import { Evidence } from "./Evidence"
import { factsFor, secondView, evidenceStates } from "../../../lib/review/perspective"
import { split } from "../../../lib/materials/transcript"
import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  BriefcaseBusiness,
  Sprout,
  Compass,
  ArrowRight,
  CircleHelp,
  Check,
  ScanEye,
  ChevronDown,
  ChevronRight,
  X,
  CircleMinus,
  CircleDashed,
  FileCheck2,
  AlertTriangle,
} from "lucide-react"
import type { Point } from "../../../lib/domain"
import type { Review, Finding } from "../../../lib/review/evidence"
import { dimensions, dimension } from "../../../lib/preparation/planning"

const descriptions = [
  [
    "在明确指导下仍无法完成基础任务，实际结果出现关键错误。",
    "能完成部分步骤，关键环节仍依赖他人判断或纠正。",
    "能独立完成常规任务，说明个人贡献、方法和验收结果。",
    "能解决复杂问题，比较方案取舍，并用可靠数据验证改进。",
    "在多个复杂场景验证方法，形成他人可复用的方案并持续产生效果。",
  ],
  [
    "面对明确反馈仍重复同一错误，未调整做法。",
    "在具体提示下能修正做法，换到新情境仍需指导。",
    "能主动发现问题、学习所需方法，并在当前任务中验证效果。",
    "能在模糊场景识别根因，将经验迁移到新问题并验证改进。",
    "多次在陌生场景形成有效方法，并帮助团队独立解决同类问题。",
  ],
  [
    "已知重大风险仍隐瞒，造成可核实的负面影响。",
    "发现风险后需要提醒才告知相关方，补救行动不完整。",
    "能如实说明责任边界，主动同步问题并完成补救。",
    "面对进度或利益冲突仍能透明沟通、承担代价并防止问题重演。",
    "在多个高压情境持续履责，并推动团队建立有效的风险预防机制。",
  ],
]
const bands = ["明显未达", "部分达到", "达到要求", "超出要求", "显著超出"]

const groups = [BriefcaseBusiness, Sprout, Compass]

function Tag({ level }: { level: number }) {
  const Icon = [CircleMinus, CircleDashed, FileCheck2, AlertTriangle][level]
  return (
    <span className={"evidenceTag level" + level}>
      <Icon aria-hidden />
      {evidenceStates[level]}
    </span>
  )
}
function Popup({
  title,
  level,
  close,
  children,
  line,
}: {
  title: string
  level?: number
  close: () => void
  children: ReactNode
  line?: number
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    const quote = el.querySelector<HTMLDetailsElement>('details[data-line~="' + line + '"]')
    if (quote) {
      quote.open = true
      quote.scrollIntoView({ block: "nearest" })
    }
    return () => el.close()
  }, [line])
  return (
    <dialog
      ref={ref}
      className="lensDialog factDialog"
      aria-labelledby="factTitle"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>
        <div className="factHeading">
          <h2 id="factTitle">{title}</h2>
          {level !== undefined && <Tag level={level} />}
          <button aria-label="关闭详情" title="关闭详情" onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="factContent">{children}</div>
      </div>
    </dialog>
  )
}
type Props = {
  initialTab?: number
  standards?: string
  review: Review
  points: Point[]
  grade: (v: Partial<Review>) => void
  disabled: boolean
  renderDetails: (f: Finding) => ReactNode
  trace: ReactNode
  actions: ReactNode
}
export default function Scorecard({
  initialTab,
  review,
  points,
  grade,
  disabled,
  standards,
  renderDetails,
  trace,
  actions,
}: Props) {
  const scores = review.scores || [0, 0, 0],
    reasons = review.rationale || ["", "", ""]
  const rows = split(review.text, review.notes, review.candidateLabel, review.inferred)
  const buckets = dimensions.map((_, i) => factsFor(points, review, i, rows))
  const [tab, select] = useState(() => {
    if (initialTab !== undefined) return initialTab
    const flagged = buckets.findIndex((list, i) => !scores[i] && list.some((f) => f.level === 3))
    return flagged >= 0
      ? flagged
      : Math.max(
          0,
          scores.findIndex((s) => !s),
        )
  })

  const dimRef = useIndicator(tab)
  const [preview, peek] = useState(0)
  const list = buckets[tab],
    score = scores[tab]
  const seen = preview || score
  const next = [1, 2].map((n) => (tab + n) % 3).find((i) => !scores[i] && !review.insufficient?.[i])
  const choose = (i: number) => {
    select(i)
    peek(0)
  }
  const skipped = review.insufficient || [false, false, false]
  const setScore = (value: number, skip = false) =>
    grade({
      insufficient: skipped.map((v, i) => (i === tab ? skip : v)),
      scores: scores.map((n, i) => (i === tab ? value : n)),
    })
  const sections = standards?.split(/\n(?=\s*\d+[.、])/).filter((s) => /^\s*\d+[.、]/.test(s)) || []
  const refs = sections.filter((section) => {
    const title = section.split("\n")[0]
    const group = dimensions[tab]
    if (title.includes(" · ")) return title.endsWith(" · " + group)
    return points.some((point) => point.group === group && point.name && title.includes(point.name))
  })

  const hints = secondView(points, review, tab, rows)
  const [opened, open] = useState<{ id: string; line?: number; hint?: (typeof hints)[number] }>()
  const entries = list.flatMap((f) =>
    f.extra
      ? [
          {
            id: "extra" + f.lines[0],
            title: f.title,
            level: f.level,
            reason: f.reason,
            item: undefined as Finding | undefined,
            line: f.lines[0],
          },
        ]
      : f.items.map((item) => ({
          id: "p" + item.p,
          title: points[item.p].name,
          level: item.level,
          reason: item.reason,
          item,
          line: item.line,
        })),
  )
  const active = entries.find((e) => e.id === opened?.id)
  const row = active ? rows[active.line - 1] : undefined
  const evidence = row && active ? "据" + row.source + "，" + active.reason : ""
  const hint = opened?.hint
  const hintRow = hint?.line ? rows[hint.line - 1] : undefined
  return (
    <section id="rating" className="reviewBoard">
      <div ref={dimRef} className="dimTabs" role="group" aria-label="选择评分维度">
        {dimensions.map((d, i) => {
          const Icon = groups[i]
          const criteria = review.items.filter((f) => points[f.p]?.criterion && dimension(points[f.p]) === d)

          return (
            <button key={d} aria-pressed={tab === i} onClick={() => choose(i)}>
              <Icon aria-hidden />
              <span className="dimensionLabel">
                <strong>{d}</strong>
                {!!criteria.length && (
                  <small title="仅统计所选材料中已有充分依据的考察点，覆盖数不代表评分">
                    覆盖 {criteria.filter((f) => f.level === 2).length}/{criteria.length}
                  </small>
                )}
              </span>

              <b className={scores[i] ? "rated" : ""}>
                {scores[i] ? (
                  <>
                    <Check aria-hidden />
                    {scores[i]} 分
                  </>
                ) : skipped[i] ? (
                  "证据不足"
                ) : (
                  "待评"
                )}
              </b>
            </button>
          )
        })}
      </div>
      <div className="card reviewSplit">
        <section className="proofPane" aria-label={dimensions[tab] + "证据"}>
          <div className="line paneTop">
            <h2>评价依据</h2>
            {!!entries.length && <small>点击考察点查看详情</small>}
          </div>
          <div className="proofRows" key={tab}>
            {!entries.length && <p className="zero">本维度暂无评价依据</p>}
            {entries.map((e) => {
              const excerpt = rows[e.line - 1]
              return (
                <button
                  className="factRow"
                  title={"查看评价依据 · " + e.title}
                  aria-haspopup="dialog"
                  key={e.id}
                  onClick={() => open({ id: e.id })}
                >
                  <span className="evidenceBrief">
                    <strong>{e.title}</strong>
                    {excerpt?.quote && (
                      <small>
                        <span>
                          {excerpt.source || "面试记录"} · 第 {excerpt.line} 行
                        </span>
                        {e.item?.proofs?.find((p) => p.line === excerpt.line)?.excerpt || excerpt.quote}
                      </small>
                    )}
                  </span>
                  <Tag level={e.level} />
                  <ChevronRight size={16} aria-hidden />
                </button>
              )
            })}
          </div>
          {opened && (
            <Popup
              title={active?.title || hint?.title || "第二视角"}
              level={active?.level}
              line={opened.line}
              close={() => open(undefined)}
            >
              {hint && active && (
                <div className="factLimit">
                  <b>{hint.title}</b>
                  {hint.message}
                </div>
              )}
              {active ? (
                <>
                  <Evidence
                    item={
                      active.item ?? {
                        p: -1,
                        line: active.line,
                        reason: active.reason,
                        level: active.level,
                        quote: row?.quote || "",
                      }
                    }
                    lines={rows}
                  />
                  {active.item
                    ? renderDetails(active.item)
                    : row && (
                        <div className="expanded">
                          <Button
                            disabled={
                              disabled ||
                              reasons[tab].includes(evidence) ||
                              reasons[tab].length + evidence.length >= 500
                            }
                            onClick={() =>
                              grade({
                                rationale: reasons.map((r, i) =>
                                  i === tab ? [r, evidence].filter(Boolean).join(" ") : r,
                                ),
                              })
                            }
                          >
                            {reasons[tab].includes(evidence) ? "已加入理由" : "加入评分理由"}
                          </Button>
                        </div>
                      )}
                </>
              ) : (
                hint && (
                  <>
                    <p>{hint.message}</p>
                    {hintRow && (
                      <details className="quote" data-line={hintRow.line}>
                        <summary>查看原文</summary>
                        <p className="highlight">
                          {hintRow.source} · 第 {hintRow.line} 行　{hintRow.quote}
                        </p>
                      </details>
                    )}
                  </>
                )
              )}
            </Popup>
          )}
          {!list.length && <p className="missingProof">本次记录未覆盖{dimensions[tab]}，可以暂不评分。</p>}
        </section>
        <section className="markPane" key={tab} aria-label={dimensions[tab] + "评分"}>
          <div className="line paneTop">
            <h2>{dimensions[tab]}评分</h2>
            {score > 0 && (
              <button
                className="clearScore"
                disabled={disabled}
                onClick={() => {
                  peek(0)
                  setScore(0)
                }}
              >
                清除评分
              </button>
            )}
          </div>
          {tab > 0 && (
            <small>
              {tab === 1
                ? "根据本场行为证据综合判断，不自动换算等级。"
                : "仅记录本场观察，供了解状态，不作为考核指标。"}
            </small>
          )}
          <div className="anchors" role="group" aria-label="按表现选择分数" onMouseLeave={() => peek(0)}>
            {bands.map((b, i) => (
              <button
                key={i}
                disabled={disabled}
                aria-pressed={score === i + 1}
                aria-label={i + 1 + " 分 " + b + "，" + descriptions[tab][i]}
                onFocus={() => peek(i + 1)}
                onBlur={() => peek(0)}
                onMouseEnter={() => peek(i + 1)}
                onClick={() => {
                  setScore(i + 1)
                  peek(0)
                }}
              >
                <b>{i + 1}</b>
                <span>{b}</span>
              </button>
            ))}
          </div>
          {seen > 0 && (
            <div className="bandPreview" aria-live="polite">
              <strong>
                {seen} 分{score === seen ? " · 已选" : "参考"}
              </strong>
              {descriptions[tab][seen - 1]}
            </div>
          )}
          <details className="rubricHelp">
            <summary>
              <CircleHelp />
              查看 1–5 分参考示例
              <ChevronDown />
            </summary>
            <p>以下是行为示例，尚未经公司校准。缺少证据时可以留空。</p>
            {descriptions[tab].map((desc, i) => (
              <p key={i}>
                <b>
                  {i + 1} 分 · {bands[i]}
                </b>
                　{desc}
              </p>
            ))}
          </details>
          {standards && (
            <details>
              <summary>本地标准{refs.length ? " · " + refs.length + " 条相关条目" : ""}</summary>
              {refs.map((t, i) => (
                <details key={i}>
                  <summary>{t.trim().split("\n")[0]}</summary>
                  <p>{t}</p>
                </details>
              ))}
              <details>
                <summary>查看全部标准</summary>
                <p>{standards}</p>
              </details>
            </details>
          )}
          <Button
            disabled={disabled}
            aria-pressed={skipped[tab]}
            onClick={() => {
              peek(0)
              setScore(0, !skipped[tab])
            }}
          >
            {skipped[tab] ? "已标记证据不足 · 撤销" : "证据不足，暂不评分"}
          </Button>
          <label className="scoreNote">
            评分理由 <small>选填</small>
            <textarea
              aria-label="评分理由"
              maxLength={500}
              disabled={disabled}
              value={reasons[tab]}
              placeholder="哪件事影响了你的判断？"
              onChange={(e) => grade({ rationale: reasons.map((v, i) => (i === tab ? e.target.value : v)) })}
            />
          </label>
          {hints.length > 0 && (
            <aside className="secondView" aria-label="第二视角" aria-live="polite">
              <h3>
                <ScanEye size={17} />
                第二视角
              </h3>
              {hints.map((h) => {
                const entry = entries.find((e) =>
                  h.point !== undefined
                    ? e.item?.p === h.point
                    : !!h.line && (e.line === h.line || e.item?.otherLine === h.line),
                )
                return (
                  <div key={h.title + "-" + h.line}>
                    <button
                      aria-haspopup="dialog"
                      onClick={() => open({ id: entry?.id || "hint", hint: h, line: h.line })}
                    >
                      {h.title}
                      <ChevronRight size={15} />
                    </button>
                  </div>
                )
              })}
            </aside>
          )}
          {next !== undefined && (
            <button
              className="nextDimension"
              onClick={() => {
                choose(next)
                document.getElementById("rating")?.scrollIntoView({ block: "start" })
              }}
            >
              下一项 · {dimensions[next]}
              <ArrowRight />
            </button>
          )}
        </section>
        <div className="reviewFooter">
          <label>
            本轮结论
            <select
              aria-label="结论"
              disabled={disabled}
              value={review.decision || ""}
              onChange={(e) => grade({ decision: e.target.value })}
            >
              <option value="">请选择</option>
              {["通过", "不通过", "待定"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <div className="buttons">
            <small aria-live="polite">已核对 {scores.filter((n, i) => n || skipped[i]).length} / 3</small>
            {actions}
          </div>
        </div>
      </div>
      {trace}
    </section>
  )
}
