import test from "node:test"
import assert from "node:assert/strict"
import {formatTurns,hints,type Turn} from "../lib/live/live"
import {split,materialType} from "../lib/materials/transcript"
const rows:Turn[]=[
 {time:5000,role:"面试官",text:"当时你负责哪些工作？"},
 {time:10000,role:"候选人",text:"我们团队提升了30%。"},
 {time:23000,role:"面试官",text:"怎么衡量的？"},
 {time:30000,role:"候选人",text:"只统计了一个月。"}
]
test("实际问答与追问提示隔离",()=>{
 const raw=formatTurns(rows)
 assert.equal(materialType(raw),"面试转录")
 assert.equal(hints(rows).length,3)
 assert(hints(rows).every(q=>!raw.includes(q)))
 assert.match(raw,/\[00:00:23\] 面试官：怎么衡量的？/)
 assert.deepEqual(split("【面试转录】\n"+raw).filter(r=>r.speaker).map(r=>r.body),[rows[1].text,rows[3].text])
})
test("追加转录后保留摘要来源",()=>{
 const lines=split("【AI 摘要】\n团队业绩增长。\n【面试转录】\n"+formatTurns(rows))
 assert.equal(lines[1].source,"AI 摘要")
 assert.equal(lines.at(-1)?.source,"面试转录")
})
