import assert from "node:assert/strict"
import test from "node:test"
import {transcript,split} from "../lib/materials/transcript"
import {local,safe} from "../lib/review/evidence"
import {verifyFindings,discoveries} from "../lib/review/verify"
import {classify} from "../lib/providers/assistant"
const text="面试官：李四\n候选人：张三\n\n[00:01:01] 李四：你负责架构吗？\n[00:01:02.101] 张三：我没有负责架构。\n张三 00:03:44 我做了接口联调。"
const p=[{name:"个人职责",source:"",group:"专业能力",ask:"职责",tip:""}]
test("姓名表、双侧时间戳及空行保留物理行号",()=>{
 const info=transcript(text)
 assert.equal(info.automatic,"张三")
 assert.deepEqual(info.choices,["张三"])
 assert.deepEqual(info.rows.filter(r=>r.speaker).map(r=>r.line),[5,6])
 assert(safe(text,local(p,text)[0]))
 assert.equal(transcript(text,false,"李四").count,0)
})
test("匿名标签不猜角色，支持明确指定及带角色表的中英文标识",()=>{
 const raw="说话人 A：你负责哪个模块？\n说话人 B：我负责接口。"
 assert.equal(classify("",raw),"面试转录")
 assert.equal(transcript(raw).count,0)
 assert.equal(transcript(raw,false,"说话人 B").count,1)
 const f=local(p,raw,false,"说话人 B")[0]
 assert.equal(f.line,2)
 assert(safe(raw,f,false,"说话人 B"))
 assert(!safe(raw,f,false,"说话人 A"))
 assert.equal(transcript("候选人：说话人 B\n"+raw).count,1)
 assert.equal(transcript("Candidate: Speaker 2\n[01:10] Speaker 2: I developed the app.").count,1)
})
const input={p:0,level:2,line:5,reason:"候选人明确了分工范围。",quote:"我没有负责架构。"}
test("逐字核验允许完整回答正文，保存时回填原始行，无关键词也可采用模型判断",()=>{
 const result=verifyFindings(local(p,text),split(text),[input])
 assert.equal(result.accepted,1)
 assert.equal(result.items[0].quote,text.split("\n")[4])
 assert.equal(result.items[0].level,2)
 assert(safe(text,result.items[0]))
})
test("删否定词、引用提问者、对照行不实以及畸形项只回退本项",()=>{
 for(const wrong of [{quote:"我负责架构。"},{line:4,quote:"你负责架构吗？"},{otherLine:4},{level:9}]){
 const result=verifyFindings(local([...p,...p],text),split(text),[{...input,...wrong},{...input,p:1}])
 assert.equal(result.accepted,1)
 assert(result.items[0].fallback)
 assert(!result.items[1].fallback)
 }
})
test("模型未覆盖是有效判断，不用弱关键词自动补齐",()=>{
 const result=verifyFindings(local(p,text),split(text),[{p:0,level:0,line:0,quote:"",reason:"未提及"}])
 assert.equal(result.accepted,1)
 assert.equal(result.items[0].line,0)
})

test("短摘录只定位本行，展示完整原话，保留否定和时间戳",()=>{
 const rows=split(text)
 const ref={p:0,level:3,line:5,anchor:"我没有负责架构",reason:"分工需核实"}
 const check=(data:unknown)=>verifyFindings(local(p,text),rows,[data])
 assert.equal(check(ref).accepted,1)
 assert.equal(check(ref).items[0].quote,"[00:01:02.101] 张三：我没有负责架构。")
 for(const wrong of [{line:4},{line:6},{level:0},{anchor:"架构"},{anchor:"我独立负责架构"},{quote:"我负责架构。"}]){
   assert.equal(check({...ref,...wrong}).accepted,0)
 }
 const extra={...ref,group:"专业能力"}
 assert.equal(discoveries(rows,[extra],[]).length,1)
 assert.equal(discoveries(rows,[{...extra,line:6}],[]).length,0)
})

import {verifiedSpeakers,materialType} from "../lib/materials/transcript"
test("匿名转录保留原文，校验行号、片段、角色和笔记边界",()=>{
 const raw="面试官：我负责这次面试。\n说话人 A：你负责什么？\n说话人 B：我负责订单接口的维护。\n【AI 摘要】\n我负责订单接口的维护。"
 const rows=split(raw)
 const proposals=[{line:1,anchor:"我负责这次面试"},{line:2,anchor:"你负责什么？"},{line:3,anchor:"我负责订单接口"},{line:5,anchor:"我负责订单接口"},{line:99,anchor:"我负责订单接口"}]
 assert.deepEqual(verifiedSpeakers(rows,proposals),[3])
 assert.deepEqual(verifiedSpeakers(rows,[{line:3,anchor:"我负责订单设计"}]),[])
 assert.deepEqual(verifiedSpeakers(split(raw,false,"说话人 A"),proposals),[])
 const inferred=split(raw,false,"",[1,2,3,5])
 assert.equal(inferred[2].source,"转录（AI 识别）")
 assert.equal(inferred[4].source,"AI 摘要")
 assert(!inferred[0].speaker&&!inferred[1].speaker)
 const f=local(p,raw,false,"",[3])[0]
 assert.equal(f.line,3)
 assert(safe(raw,f,false,"",[3]))
 assert(!safe(raw,f,false,""))
})
test("字幕与分行角色，面试官及时间码不作为回答",()=>{
 const raw="WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n面试官：\n请谈谈你的项目。\n候选人：\n我负责接口设计。"
 assert.equal(materialType(raw),"面试转录")
 const rows=split(raw)
 assert.equal(rows[6].speaker,true)
 assert(!rows[4].inferable&&!rows[2].inferable)
 assert.equal(materialType("说话人 1 | 你好\\n说话人 2 | 我负责接口"),"面试转录")
 assert.equal(classify("会议.vtt",raw),"面试转录")
})
