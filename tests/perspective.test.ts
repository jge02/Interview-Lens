import assert from "node:assert/strict"
import test from "node:test"
import {secondView,historyGaps,factsFor} from "../lib/review/perspective"
import {verifyFindings} from "../lib/review/verify"
import {split} from "../lib/materials/transcript"
import type {Review} from "../lib/review/evidence"
const points=["个人职责","指标口径","项目贡献"].map(name=>({name,group:"专业能力",ask:name,tip:"",source:""}))
const text=["候选人：我独立开发了系统，准确率百分之九十五。","候选人：框架同事搭好了，我负责接入。","候选人：评测是我自己看的。","候选人：我发现用词不同，我加了别名映射。"].join("\n")
const items=[2,3,2].map((line,p)=>({p,line,quote:text.split("\n")[line-1],reason:"核实",level:p===1?1:3,otherLine:1}))
const review:Review={items,text,mode:"本地",feedback:"",confirmed:false}
test("同一份证据针对不同理由给出不同提示，不改动分数",()=>{
 const a={...review,scores:[5,4,4],rationale:["独立完成系统，准确率95%，表达清晰。"]}
 assert.deepEqual(secondView(points,a,0).map(h=>h.line),[2,3])
 assert.deepEqual(a.scores,[5,4,4])
 assert.equal(secondView(points,{...review,scores:[2],rationale:["技术深度不足"]},0)[0].line,4)
 assert.deepEqual(secondView(points,{...a,rationale:["独立开发范围仍待核实，95%来自自评。"]},0),[])
})
test("相同考察主题聚合，重复行只计一次，额外行为归入潜力",()=>{
 const groups=factsFor(points,review,0)
 assert.equal(groups.length,2)
 assert.deepEqual(groups[0].lines,[2,1])
 assert.deepEqual(factsFor(points,review,1)[0].lines,[4])
})
test("历史规模和印象缺少行为依据时提醒，明确分工后消除",()=>{
 assert.equal(historyGaps("做过用户量百万的产品。沟通顺畅，气质很合。").length,2)
 assert.deepEqual(historyGaps("用户量百万，负责支付模块。沟通顺畅，主动提出修复。"),[])
 assert.match(secondView(points,{...review,rationale:["做过百万用户产品"]},0)[0].title,/贡献/)
 assert.match(secondView(points,{...review,rationale:["","","和团队气质很合"]},2)[0].title,/价值观/)
})
test("不同数字不串用评测依据，没有理由时不会虚构关注点",()=>{
 assert.equal(secondView(points,{...review,rationale:["准确率5%"]},0)[0].line,undefined)
 assert.deepEqual(secondView(points,review,0),[])
 assert.deepEqual(secondView(points,{...review,scores:[3]},0),[])
 assert.equal(secondView(points,{...review,scores:[3,4]},1).length,0)
})
test("不把面试官提问当反证，未核验的模型补充不能进入提醒",()=>{
 const text="面试官：框架是同事搭好的？\n候选人：框架不是同事搭好的。"
 assert.deepEqual(secondView(points,{...review,text,items:[],rationale:["独立完成"]},0),[])
 const out=verifyFindings(items,split(text),[{p:0,level:1,anchor:"我自己设计的",line:2,reason:"判断",check:"模型提示"}])
 assert.equal(out.items[0].check,undefined)
})
test("模型提示只能用于引用检查通过的条目，不能代替选择评分",()=>{
 const out=verifyFindings(items,split(text),[{p:0,level:1,anchor:"我负责接入。",line:2,reason:"记录",check:"尚未说明独立设计范围"}])
 assert.equal(secondView(points,{...review,items:out.items.slice(0,1),scores:[4]},0)[0]?.message,"尚未说明独立设计范围")
})

import {audit} from "../lib/providers/assistant"
test("待核实栏不应掩盖综合评价的无条件数字断言",()=>{
 const feedback="独立完成客服系统，准确率95%，整体不错。\n待核实事项：样本数量和对照条件。"
 const hint=audit(points,{...review,feedback}).find(x=>x.label==="数据来源")
 assert(hint?.replace&&hint.with)
 assert(!audit(points,{...review,feedback:feedback.replace(hint.replace,hint.with)}).some(x=>x.label==="数据来源"))
})

import {reasonGroups} from "../lib/review/perspective"
test("已说明与未说明分组保留否定和数字",()=>{
 const groups=reasonGroups("提到失败走重试和补偿任务，另称重试超次进补偿队列；未说明对账补偿任务个人分工与重试边界。")
 assert.equal(groups.shown.length,1)
 assert.equal(groups.missing.length,1)
 assert.deepEqual(reasonGroups("已说明：没有独立部署；未说明：回滚策略；有出入：95% 与 90% 不一致"),{shown:["没有独立部署"],missing:["回滚策略"],conflict:["95% 与 90% 不一致"],note:[]})
 assert.equal(reasonGroups("尚无可定位的相关记录。").shown.length,0)
})

import {dimension} from "../lib/preparation/planning"
test("技术主题不填补价值观，保留明确的责任行为和自定义必问",()=>{
 const p={...points[0],group:"价值观",name:"接口文档与测试",ask:"如何编写接口文档，如何测试？"}
 assert.equal(dimension(p),"专业能力")
 assert.equal(factsFor([p],{...review,items:[items[0]]},2).length,0)
 assert.equal(factsFor([p],{...review,items:[items[0]]},0).length,1)
 assert.equal(dimension({...p,ask:"测试失败后你如何如实告知风险？"}),"价值观")
 assert.equal(dimension({...p,fixed:true}),"价值观")
 assert.equal(dimension({...p,name:"P99优化方法",ask:"怎么做的？"}),"专业能力")
})
test("旧版 P99 理由把工作与缺口分开",()=>{
 const a="说明拆分订单创建、库存预占、支付回调、履约状态机，履约侧走Kafka异步"
 const b="未提压测对比和P99口径。"
 assert.deepEqual(reasonGroups(a+"；"+b),{shown:[a],missing:[b],conflict:[],note:[]})
 assert.deepEqual(reasonGroups("已说明：使用缓存，未提压测对比").missing,["未提压测对比"])
})
