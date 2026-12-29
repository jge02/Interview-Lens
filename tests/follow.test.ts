import test from "node:test"
import assert from "node:assert/strict"
import {blocksOf,followFocus,formatTurns,type Turn} from "../lib/live/live"
const row=(time:number,text:string,role:Turn["role"]="候选人",end=time):Turn=>({time,text,role,end})
test("按发言结束时间合并，保留原始发言和时间戳",()=>{
 const rows=[row(0,"我负责",undefined,8000),row(12000,"测试。"),row(16001,"还做了验收。")]
 const raw=formatTurns(rows)
 const blocks=blocksOf(rows)
 assert.deepEqual(blocks.map(b=>b.text),["我负责测试。","还做了验收。"])
 assert.equal(blocks[0].parts[1],rows[1])
 assert.equal(formatTurns(rows),raw)
})
test("换人、超过600字符另起一块，英文单词保留空格",()=>{
 const blocks=blocksOf([row(0,"a".repeat(600)),row(1,"Hello"),row(2,"world"),row(3,"好","面试官")])
 assert.equal(blocks.length,3)
 assert.equal(blocks[1].text,"Hello world")
})
test("选中历史回答锁定当时的问题，默认包含跨停顿的完整回答，排除之后的问题",()=>{
 const blocks=blocksOf([row(0,"谁做的？","面试官"),row(1,"我"),row(2,"怎么做？","面试官"),row(3,"先设计。"),row(6000,"再测试。"),row(8000,"结果呢？","面试官")])
 assert.equal(followFocus(blocks)?.answer,"先设计。 再测试。")
 assert.equal(followFocus(blocks)?.question,"怎么做？")
 assert.equal(followFocus(blocks,blocks[1])?.question,"谁做的？")
 assert.equal(followFocus(blocks,blocks[1])?.answer,"我")
 assert.equal(followFocus(blocks,blocks[4])?.answer,"再测试。")
})
test("未识别到问题时不虚构提问，保持待核对归属",()=>{
 assert.equal(followFocus(blocksOf([row(0,"在哪","面试官")])),undefined)
 const focus=followFocus(blocksOf([row(0,"项目","待核对")]))
 assert.equal(focus?.question,"")
 assert.equal(focus?.speaker,"待核对")
})
