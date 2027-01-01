import test from "node:test"
import assert from "node:assert/strict"
import { split } from "../lib/materials/transcript"
import { verifyFindings } from "../lib/review/verify"
import { complete, refresh } from "../lib/review/feedback"
import type { Review } from "../lib/review/evidence"
const points = [{ group: "专业能力", name: "检索", tip: "", ask: "如何设计？", source: "" }]
const text =
  "面试官：如何设计检索？\n候选人：我没有独立搭建系统，只负责检索。\n候选人：我独立搭建系统并交付。"
const rows = split(text)
const claim = "候选人对自己的分工有两种说法"
const first = { line: 2, claim, excerpt: "我没有独立搭建系统" }
const other = { line: 3, claim, excerpt: "我独立搭建系统并交付" }
const base = [{ p: 0, level: 0, reason: "无", line: 0, quote: "" }]
const raw = {
  p: 0,
  line: 2,
  otherLine: 3,
  anchor: first.excerpt,
  reason: "有出入：" + claim + "；未说明：没有提供上线时间",
  level: 3,
}
test("对照摘录保留否定词，排除错行、未说明和改写过的引文", () => {
  const { items } = verifyFindings(base, rows, [
    {
      ...raw,
      proofs: [
        first,
        other,
        { ...first, line: 1 },
        { ...first, claim: "没有提供上线时间" },
        { ...other, excerpt: "全部由我独立交付" },
      ],
    },
  ])
  assert.deepEqual(items[0].proofs, [first, other])
  assert.equal(items[0].quote, rows[1].quote)
})
test("旧引文可继续查看，原文不匹配时不猜测高亮", () => {
  const { items } = verifyFindings(base, rows, [
    { ...raw, proofs: [{ ...first, excerpt: "我设计了整个系统" }] },
  ])
  assert.equal(items[0].proofs, undefined)
  assert.equal(items[0].line, 2)
})
test("反馈跟随人工评分和理由，手写部分不被覆盖，未评分不推断结论", () => {
  const r: Review = {
    text,
    items: [{ ...raw, quote: rows[1].quote }],
    scores: [4, 0, 0],
    insufficient: [false, true, false],
    rationale: ["能准确描述检索流程"],
    confirmed: false,
    mode: "",
    feedback: "",
  }
  const draft = refresh(points, r)
  assert.match(draft.feedback, /专业能力超过/)
  assert.match(draft.feedback, /能准确描述检索流程/)
  assert.match(draft.feedback, /分工有两种说法/)
  assert.match(complete("模拟", draft), /结论：未填/)
  const changed = refresh(points, {
    ...draft,
    custom: [false, true, false, false, false],
    scores: [2, 0, 0],
    rationale: ["不覆盖"],
  })
  assert.match(changed.feedback, /尚未达到/)
  assert.equal(changed.sections?.[1], draft.sections?.[1])
  assert.match(changed.sections![2], /暂不评分/)
})
