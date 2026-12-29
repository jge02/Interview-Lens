import {test} from "node:test"
import assert from "node:assert/strict"
import {mergeCitations} from "../lib/live/coverage"
import type {Turn} from "../lib/live/live"
const rows:Turn[]=[{role:"面试官",time:0,text:"你怎么处理的呢"},{role:"候选人",time:1000,text:"我自己负责验收，完成了检查。"},{role:"候选人",time:2000,text:"如果重新做一次，我会复查。"}]
test("刷新仅接受可核对的候选人原话，忽略错误编号和无依据引用",()=>{
 const anchors=["你怎么处理的呢","我自己负责验收","如果重新做一次","转录里没有的话","我自己负责验收"]
 const result=mergeCitations([],anchors.map((anchor,i)=>({i,level:2,anchor})),rows,4)
 assert.deepEqual(result.map(x=>[x.i,x.level]),[[1,2],[2,1]])
})
test("并发追问和刷新保留充分证据，重复原话不能定位时不新增",()=>{
 const hit={i:1,level:2,anchor:"我自己负责验收"}
 assert.deepEqual(mergeCitations([hit],[{...hit,level:1}],rows,2),[hit])
 assert.deepEqual(mergeCitations([],[hit],[...rows,...rows],2),[])
})
