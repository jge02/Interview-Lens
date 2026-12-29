import test from "node:test"
import assert from "node:assert/strict"
import {classify,audit,summary} from "../lib/providers/assistant"
test("混合导入与标准隔离",()=>{
 assert.equal(classify("示例简历.txt","对应面试文字记录的候选人"),"简历")
 assert.equal(classify("示例评分标准.txt",""),"本地标准")
 assert.equal(classify("","X1 等级 Y2"),"本地标准")
 assert.equal(classify("","面试官：项目？\n候选人：模块"),"面试转录")
 assert.equal(classify("","任职要求：熟悉检索"),"岗位")
 assert.equal(classify("示例独立评价.txt","面试官：甲"),"历史评价")
})
const p={name:"个人职责",ask:"你的贡献？",source:"",group:"专业能力",tip:""}
const items=[{p:0,quote:"候选人：团队完成",reason:"分工不明",level:3,line:1}]
test("反馈风险提示，不改动人工评分",()=>{
 const r={text:"",mode:"",scores:[5,0,0],feedback:"独立完成项目，准确率95%",confirmed:false,items}
 const warnings=audit([p],r)
 assert(warnings.some(w=>w.label==="责任边界"))
 assert(warnings.some(w=>w.label==="数据来源"))
 assert.equal(r.scores[0],5)
 assert(summary([p],items).includes("分工不明"))
})

import {normalizePreparation,preparationSchema} from "../lib/providers/model"
import {localOverview} from "../lib/preparation/overview"

const points=Array.from({length:6},(_,i)=>({...p,group:["专业能力","潜力素质","价值观"][i%3],priority:i===0?3:1,name:"问题"+i,why:"项目"}))
test("速览只保留简历里的工具，按优先级重排后仍指向原题",()=>{
 const brief={intro:"参与检索开发",skills:["Python","Java","Python"],fit:[
   {need:"开发",status:"有相关经历",detail:"使用 Python",question:1},
   {need:"非岗位要求",status:"待核实",detail:"不应出现",question:2},
   {need:"上线",status:"待核实",detail:"需确认",question:20}]}
 const result=normalizePreparation(preparationSchema.parse({points,overview:brief}),"使用 Python","开发及上线")
 assert.deepEqual(result.overview?.skills,["Python"])
 assert.equal(result.overview?.fit.length,1)
 assert.equal(result.overview?.fit[0].question,5)
 assert.equal(result.points[5].name,"问题0")
})
test("速览格式异常仍保留六道问题",()=>{
 const result=normalizePreparation(preparationSchema.parse({points,overview:{intro:[]}}),"","")
 assert.equal(result.points.length,6)
 assert.equal(result.overview,undefined)
})
test("离线只按词匹配，JavaScript 不视为 Java 经历",()=>{
 const result=localOverview("负责 JavaScript 前端开发","要求 Java、JavaScript",[])
 assert.deepEqual(result.fit.map(f=>f.status),["未提及","待核实"])
 assert.deepEqual(result.skills,["JavaScript"])
})

test("仅提供岗位时不推测候选人经历",()=>{
 assert.deepEqual(localOverview("","开发",[]).fit,[])
})

import {outline} from "../lib/preparation/outline"
const required=[{ask:"是否有 Java 开发经验？",group:"专业能力"}]
test("岗位必问排在前面，移除重复问法，速览仍能关联原问题",()=>{
 const pool=points.map((pt,i)=>({...pt,ask:i===0?"你会不会 Java？":"问题"+i}))
 const result=outline({title:"研发",jd:"Java",required},pool,{intro:"开发",skills:[],fit:[{need:"Java",status:"待核实",detail:"项目",question:0}]})
 assert.equal(result.points.length,6)
 assert.equal(result.points[0].ask,required[0].ask)
 assert.equal(result.overview?.fit[0].question,0)
 assert(!result.points.some(p=>p.ask==="你会不会 Java？"))
 assert(!outline({title:"其他",jd:""},pool).points.some(p=>p.fixed))
})
test("固定必问超过六道也原样保留",()=>{
 const required=Array.from({length:8},(_,i)=>({ask:"必问"+i,group:"专业能力"}))
 const result=outline({title:"研发",jd:"",required},points)
 assert.deepEqual(result.points.map(p=>p.ask),required.map(r=>r.ask))
})

import {candidateIdentity} from "../lib/materials/resume"
test("粘贴时只认候选人身份，排除面试官、普通回答和冲突姓名",()=>{
 const name=(body:string)=>candidateIdentity([{kind:"面试转录",body}])
 assert.equal(name("面试官：李宁\n候选人：陈乙\n陈乙：我负责代码。"),"陈乙")
 assert.equal(name("[00:01:22] 面试官：我叫李明。\n[00:01:58] 候选人：您好，我叫吴欣，负责支付。"),"吴欣")
 assert.equal(name("候选人姓名：陶然 岗位：算法工程师"),"陶然")
 assert.equal(name("候选人编号：A-018"),"A-018")
 assert.equal(name("面试官：张三\n候选人：说话人 B\n说话人 B：我用过。"),"")
 assert.equal(name("候选人：张三\n候选人：李四"),"")
 assert.equal(name("面试官：我叫李明。\n候选人：可以"),"")
 assert.equal(name("面试官：说话人 A\n说话人 A：我叫李明。\n说话人 B：你好。"),"")
})

import {resolveExperience} from "../lib/preparation/overview"
test("经历按时间排序，能力与问题不串公司",()=>{
 const resume="工作经历\n2020.02 - 2021.09 | 蓝山科技 | 前端开发\n负责使用 JavaScript 开发活动页面\n2022.05 - 至今 | 星辰科技 | 后端工程师\n使用 Java 和 Kafka 优化订单服务，延迟降低 30%"
 const e=resolveExperience(resume,[{...p,ask:"你会 Java 吗？"},{...p,ask:"请介绍活动页面",source:"开发活动页面"}])
 assert.deepEqual(e.map(x=>x.org),["星辰科技","蓝山科技"])
 assert.deepEqual(e.map(x=>x.questions),[[0],[1]])
 assert.equal(e[0].role,"后端工程师")
 assert.deepEqual(e[0].skills,["Java","Kafka"])
 assert.deepEqual(resolveExperience("教育背景\n某某大学 本科",[]),[])
 assert.equal(resolveExperience("项目经历\n项目名称：校园问答系统\n负责搭建向量索引",[])[0].org,"校园问答系统")
})
test("岗位必问不抢原题，经历映射经过重排、去重、裁剪",()=>{
 const pool=points.map((pt,i)=>({...pt,ask:i===0?"你会不会 Java？":i===1?"如何优化 Java 订单服务？":"其他题"+i}))
 const job={title:"研发",jd:"Java",required}
 const r=outline(job,pool,{intro:"A",skills:[],fit:[{need:"Java",status:"待核实",detail:"A",question:1}],experience:[{org:"星辰科技",role:"",work:"",dates:"",skills:[],questions:[0,1,99]}]})
 const i=r.points.findIndex(q=>q.ask===pool[1].ask)
 assert(i>0)
 assert.equal(r.overview?.fit[0].question,i)
 assert.deepEqual(r.overview?.experience?.[0].questions,[0,i])
 const brief={intro:"开发",skills:[],fit:[],experience:[{org:"星辰科技",role:"",dates:"",work:"开发支付系统",questions:[1,2]},{org:"不存在公司",work:"开发支付系统",questions:[1]}]}
 const normalized=normalizePreparation(preparationSchema.parse({points,overview:brief}),"星辰科技 开发支付系统","")
 assert.deepEqual(normalized.overview?.experience?.map(x=>x.questions),[[5,0]])
})

test("PDF 职位在公司前，月份在年前，个人项目与任职分别列出",()=>{
 const resume="工 作 经 历\nJava   软件工程 师   Cloud   Bay   5 月   2025   –   8 月 2025\n• 负责库存模块开发。\nIT   实习 生   North   Shop   1 月   2025   -   5 月   2025\n• 完成账单功能测试。\n数据分析师   Star   Fund   4 月 - 9 月   2023/2024\n• 搭建统计报表。\n个人项目\nNotebook Assistant\n技术栈：Python\n• 开发了同步插件。\n教育\n本科"
 const e=resolveExperience(resume,[])
 assert.deepEqual(e.map(x=>x.org),["Cloud Bay","North Shop","Star Fund","Notebook Assistant"])
 assert.equal(e[0].role,"Java 软件工程师")
 assert.equal(e[1].role,"IT 实习生")
 assert.equal(e[2].dates,"4月 - 9月 2023/2024")
})
test("PDF 换行不丢失原文校验，不采纳无依据的经历",()=>{
 const draft=[{org:"North Bay",dates:"",role:"",work:"搭建自动化测试系统",questions:[0]}]
 const e=resolveExperience("任职于 North   Bay。搭建自动化\n测试系统",[],draft)
 assert.equal(e.length,1)
 assert.deepEqual(resolveExperience("任职于 North Bay。开发后端接口。",[],draft),[])
})
