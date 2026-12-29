import test from "node:test"
import assert from "node:assert/strict"
import {adapt} from "../lib/preparation/methods"
import {combine,split} from "../lib/materials/transcript"
import {refresh,complete} from "../lib/review/feedback"
import {local} from "../lib/review/evidence"
import {discoveries} from "../lib/review/verify"
const metric={group:"专业能力",name:"指标口径",tip:"核实样本。",source:"",ask:"效果如何？"}
test("三个项目触发三种不同问法，指标方法保持一致",()=>{
 const questions=["智能客服准确率95%","推荐系统点击率20%","图像识别率98%"].map(x=>adapt([metric],x,true)[0])
 for(const [i,word] of ["评测问题","流量","样本"].entries())assert(questions[i].ask.includes(word))
 assert(questions.every(x=>x.tip.includes("对照基准")))
})
test("保留逐题笔记与转录、AI 摘要和笔记各自来源",()=>{
 const raw=combine("面试官：职责？\n候选人：我做了集成。\n【AI 摘要】\n独立完成。\n【会议笔记】\n待确认。",["30%"])
 const rows=split(raw)
 assert.deepEqual(rows.filter(x=>x.speaker).map(r=>r.source),["面试转录","AI 摘要","会议笔记","逐题笔记 1"])
 assert.equal(rows.at(-1)?.question,0)
 const extra=rows.map(x=>({group:"潜力素质",line:x.line,reason:"待查",quote:x.quote}))
 assert.deepEqual(discoveries(rows,extra,[]).map(x=>x.line),[2,4,6])
})
test("固定栏目可人工覆盖，正文没有总分和结论，完整报告带上两者",()=>{
 const text=combine("",["用独立数据集复测"])
 const items=local([metric],text,true)
 const r=refresh([metric],{items,text,notes:true,mode:"",feedback:"",confirmed:false,decision:"待定",scores:[3,4,3]})
 assert.match(r.feedback,/据面试笔记/)
 assert(!r.feedback.includes("待定"))
 assert.match(complete("小李",r),/结论：待定/)
 r.sections![0]="手工评价"
 const updated=refresh([metric],{...r,custom:[true,false,false,false,false],rationale:["新增理由"]})
 assert.match(updated.feedback,/手工评价/)
 assert.match(updated.feedback,/新增理由/)
 assert.match(updated.feedback,/三、待核实事项/)
})

import {audit} from "../lib/providers/assistant"
test("已说明独立完成的说法有分歧时不把提醒再标为夸大",()=>{
 const p={...metric,name:"个人职责"}
 const r={text:"",items:[{p:0,level:3,reason:"需核实分工",line:1,quote:"我负责排序"}],mode:"",feedback:"独立完成的表述与团队分工需要对照。",confirmed:false}
 assert(!audit([p],r).some(x=>x.label==="责任边界"))
})

import {verifyFindings} from "../lib/review/verify"
test("只有随手记也能分析，旧笔记行号和标记保持兼容",()=>{
 const text=combine("",[],"负责接口设计")
 assert.equal(split(text,true).find(x=>x.speaker)?.source,"随手记")
 const old="【提纲笔记 1】\n负责订单接口"
 assert.equal(combine("",["负责订单接口"],"",old),old)
})
test("逐题笔记不能被其他题引用",()=>{
 const text=combine("",["Java 半年",""])
 const rows=split(text,true)
 const base=local([metric,metric],text,true)
 const result=verifyFindings(base,rows,[{p:1,line:2,anchor:"Java 半年",level:1,reason:"经历"}])
 assert.equal(result.items[1].level,0)
 assert.equal(result.items[1].fallback,"笔记属于其他问题")
})
