import assert from "node:assert/strict"
import test from "node:test"
import {jsonMaterial} from "../lib/materials/json"
import {classify,titleFrom} from "../lib/providers/assistant"
import {extract} from "../lib/materials/resume"

test("JSON 简历与岗位自动识别姓名和岗位名称",()=>{
 const raw=JSON.stringify({
  姓名:"许宁",
  应聘岗位:"后端开发工程师",
  工作经历:[{公司:"星河科技",职位:"后端工程师",时间:"2021-2023",内容:"负责订单系统开发"}],
  技能:["Java","MySQL"],
 })
 const m=jsonMaterial(raw)!
 assert.equal(m.name,"许宁")
 assert.equal(m.title,"后端开发工程师")
 assert(m.body.includes("姓名：许宁"))
 assert(m.body.includes("负责订单系统开发"))
 assert(m.body.includes("技能：Java"))
 assert(m.body.includes("技能：MySQL"))
 assert.equal(classify("",m.body),"简历")
 assert.equal(extract(m.body).name,"许宁")
})

test("嵌套英文键、岗位原文与面试对话数组",()=>{
 const job=jsonMaterial(JSON.stringify({candidate:{name:"Li Lei"},jobTitle:"Frontend Engineer"}))!
 assert.equal(job.name,"Li Lei")
 assert.equal(job.title,"Frontend Engineer")
 const jd=jsonMaterial(JSON.stringify({岗位名称:"数据分析师",岗位职责:["负责指标体系建设","输出经营分析报告"]}))!
 assert.equal(titleFrom(jd.body),"数据分析师")
 assert.equal(classify("",jd.body),"岗位")
 const talk=jsonMaterial(JSON.stringify({
  候选人:"张三",
  面试记录:[
   {speaker:"面试官",text:"你负责架构吗？"},
   {speaker:"候选人",text:"我负责接口联调。"},
  ],
 }))!
 assert.equal(talk.name,"张三")
 assert.equal(talk.title,"")
 assert.equal(classify("",talk.body),"面试转录")
 assert(talk.body.includes("面试官：你负责架构吗？"))
 assert(talk.body.includes("候选人：我负责接口联调。"))
})

test("优先采用最外层字段，冲突姓名视为不确定",()=>{
 const m=jsonMaterial(JSON.stringify({应聘岗位:"高级前端工程师",工作经历:[{职位:"前端工程师"}]}))!
 assert.equal(m.title,"高级前端工程师")
 const conflict=jsonMaterial(JSON.stringify([{姓名:"张三",岗位名称:"A"},{姓名:"李四",岗位名称:"B"}]))!
 assert.equal(conflict.name,"")
 assert.equal(conflict.title,"")
})

test("普通文本、无效 JSON 与空对象保持原样",()=>{
 assert.equal(jsonMaterial("姓名：许宁\n应聘岗位：后端"),undefined)
 assert.equal(jsonMaterial('{"姓名":'),undefined)
 assert.equal(jsonMaterial("{}"),undefined)
 assert.equal(jsonMaterial("[]"),undefined)
 assert.equal(jsonMaterial('"纯字符串"'),undefined)
 assert.equal(jsonMaterial("123"),undefined)
})
