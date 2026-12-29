import {test} from "node:test"
import assert from "node:assert/strict"
import {criteriaPoints,coverage,orderCore} from "../lib/live/coverage"
import type {Turn} from "../lib/live/live"
const points=criteriaPoints({title:"销售",jd:"",criteria:["市场开拓，渠道管理，市场开拓","学习能力","责任担当"]})
const r:Turn={role:"候选人",time:200,text:"我开发了德国市场的客户，最终签约了12家经销商。"}
test("模板按维度合并去重，优先包含不同维度",()=>{
 assert.equal(points.length,4)
 assert.deepEqual(orderCore(points),[0,2,3,1])
})
test("签约经销商不等于管理经销商",()=>{
 assert.deepEqual(coverage(points,[r]).map(x=>x.level),[2,0,0,0])
})
test("仅提问、待核对和假设情景不会被认作充分证据",()=>{
 assert.equal(coverage(points,[{...r,role:"面试官",text:points[0].ask}])[0].level,1)
 assert.equal(coverage(points,[{...r,role:"待核对"}])[0].level,0)
 assert.equal(coverage(points,[{...r,text:"如果"+r.text}])[0].level,1)
})
test("核对云端引用，忽略不存在的原话和不唯一的片段",()=>{
 const t={...r,text:"我请同事示范了两次，自己动手做出成品。"}
 const c={i:2,anchor:"我请同事示范了两次",level:2}
 assert.equal(coverage(points,[r],[c])[2].level,0)
 assert.equal(coverage(points,[t],[c])[2].level,2)
 assert.equal(coverage(points,[t,t],[c])[2].level,0)
})
