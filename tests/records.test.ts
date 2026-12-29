import assert from "node:assert/strict"
import test from "node:test"
import {recordsFor,analysisInput,currentSource} from "../lib/materials/records"
import type {InterviewRecord,Session} from "../lib/domain"
import {split,verifiedSpeakers} from "../lib/materials/transcript"
const lone:InterviewRecord={id:"mic",name:"实时转录",kind:"实时转录",version:1,body:"[00:00:01] 面试官：说说你的项目？\n[00:00:04] 面试官：我独立设计了数据管道。\n[00:00:08] 面试官：我来介绍岗位。",manual:[2]}
test("单声道自动标签仅在副本中转为待识别，问句和已确认角色不能作答",()=>{
 const input=analysisInput(lone)
 const rows=split(input.text,input.notes)
 assert.equal(rows.filter(r=>r.speaker).length,0)
 assert.deepEqual(verifiedSpeakers(rows,[
  {line:1,anchor:"说说你的项目"},{line:2,anchor:"我独立设计了"},{line:3,anchor:"我来介绍岗位"}
 ]),[2])
 assert.equal(split(input.text,false,"",[2])[1].source,"转录（AI 识别）")
 assert.match(lone.body,/面试官：我独立设计/)
})
test("双声道保留发言人，外部总结标记为间接证据",()=>{
 const both={...lone,body:lone.body.replace("面试官：我独立","候选人：我独立")}
 assert.equal(analysisInput(both).text,both.body)
 const summary=analysisInput({...lone,kind:"AI 摘要",body:"根据总结，候选人设计管道。"})
 assert.equal(split(summary.text,summary.notes)[1].source,"AI 摘要")
})
test("旧会话原文可选，修改材料不篡改原报告",()=>{
 const old:Session={mode:"",points:[],review:{text:"候选人：我做过测试",items:[],feedback:"",confirmed:false,mode:""}}
 const records=recordsFor(old)
 assert.equal(records[0].body,old.review!.text)
 assert.equal(old.records,undefined)
 const s={...old,records:[lone],review:{...old.review!,recordId:lone.id,recordVersion:1}}
 assert(currentSource(s,lone))
 assert(!currentSource(s,{...lone,version:2}))
})
