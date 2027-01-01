import {test} from "node:test"
import assert from "node:assert/strict"
import {framework,targets} from "../lib/preparation/axes"
import {coverage,orderCore} from "../lib/live/coverage"
import {local} from "../lib/review/evidence"
import {formatTurns,type Turn} from "../lib/live/live"
import {dimensions} from "../lib/preparation/planning"
import {outline} from "../lib/preparation/outline"
import {modelInput,localLabels} from "../lib/preparation/privateAxes"
const j={title:"开发",jd:"负责 SQL 性能优化与接口设计"}
const points=framework(j,[])
test("不同简历和偏离分类的模型结果不改变考察点，默认按 3/2/1 出题",()=>{
 const other=framework(j,[{...points[0],name:"不相干的考点",group:"价值观"}],[],"我负责 SQL 的开发")
 assert.deepEqual(other.map(p=>[p.group,p.axis]),points.map(p=>[p.group,p.axis]))
 assert.deepEqual(dimensions.map(d=>coverage(points,[]).filter(x=>x.group===d).length),[4,5,4])
 assert.deepEqual(dimensions.map(d=>orderCore(points).slice(0,6).filter(i=>points[i].group===d).length),[3,2,1])
 assert.deepEqual(targets({...j,criteria:targets(j)}),targets(j))
 assert.match(other[0].ask,/简历/)
})
test("固定必问不扩大考察范围，重复考点和超额问题都保留",()=>{
 const fixed=outline({...j,required:Array.from({length:7},(_,i)=>({ask:"问题"+i,group:"专业能力",axis:"SQL"}))},[]).points
 const list=framework(j,fixed)
 assert.equal(coverage(list,[]).length,13)
 assert.deepEqual(orderCore(list).slice(0,7).map(i=>list[i].ask),fixed.map(p=>p.ask))
})
test("提问不计进度，实际行动可支持多项，现场与导入结果一致",()=>{
 const rows:Turn[]=[{time:0,role:"面试官",text:points[0].ask}]
 assert(coverage(points,rows).every(x=>x.level===0))
 rows.push({time:3000,role:"候选人",text:"我提前定位了 SQL 的瓶颈，我优化了索引，最终延迟降低了一半。"})
 const result=coverage(points,rows)
 assert.equal(result[0].level,2)
 assert.equal(result[4].level,2)
 assert.deepEqual(result.map(x=>x.level),local(points,formatTurns(rows)).map(x=>x.level))
})
test("本机显示名在外发提纲与聊天前替换，内部标准不可发出",()=>{
 for(const name of localLabels())assert(!modelInput({outline:[name],chat:name}).includes(name))
 assert.throws(()=>modelInput({notes:"0 级 示例 1 级 示例"}))
})

import {recommendations,selectedSkills,withSkills} from "../lib/preparation/jobSkills"
test("岗位保留几项就考察几项，空列表不回填，固定必问仍保留",()=>{
 const job={...j,topics:["旧主题"],criteria:["接口设计，性能优化"],required:[{group:"专业能力",axis:"性能优化",ask:"怎么复测？"}]}
 const one=withSkills(job,["接口设计","接口设计"])
 assert.deepEqual(one.topics,["接口设计"])
 assert.equal(one.required?.[0].axis,"")
 assert.equal(one.required?.[0].ask,"怎么复测？")
 for(const names of [[],["接口设计"],["SQL","接口设计"]]){
 const configured=withSkills(one,names)
 const saved={...configured,criteria:targets(configured)}
 assert.deepEqual(selectedSkills(saved),names)
 const points=framework(saved,[])
 assert.deepEqual(points.filter(p=>p.group==="专业能力").map(p=>p.axis),names)
 assert.equal(orderCore(points).length>=6,true)
 assert.equal(coverage(points,[]).filter(p=>p.group==="专业能力").length,names.length)
 }
})
test("岗位推荐只收录可定位原文，去重并丢弃不合规名称",()=>{
 const item={name:"接口设计",detail:"说明如何定义接口边界",quote:"性能优化与接口设计"}
 assert.deepEqual(recommendations(j.jd,[item,item,{...item,name:"开发，测试"},{...item,name:"业务分析",quote:"不存在的原句"}]),[item])
 assert.deepEqual(withSkills({...j,skillNotes:[item]},[]).skillNotes,[])
})
