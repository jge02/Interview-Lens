import test from "node:test"
import assert from "node:assert/strict"
import {parseStandards,defaults,item,axisFor,validate,standardText} from "../lib/preparation/standards"
import {framework,behaviors} from "../lib/preparation/axes"
test("多维度文档保留定义、等级、问法及无编号标签",()=>{
 const data=parseStandards("说明\n专业能力：需求分析，交付、测试\n二、潜力素质\n1. 学习\n定义：独立应用\n0 级 不熟悉\n1 级 可迁移\n建议问法：举个例子\n2. 沟通\n价值观\n互信、服务",0)
 assert.deepEqual(data.map(g=>g.length),[3,2,2])
 assert.equal(validate(data),"")
 assert.equal(data[1][0].definition,"独立应用")
 assert.equal(data[1][0].method,"举个例子")
 assert.match(data[1][0].levels,/0 级 不熟悉\n1 级 可迁移/)
 assert.match(standardText(data),/1. 互信 · 价值观/)
})
test("顺序变化后按名称匹配，不继承同一位置的旧问题",()=>{
 const labels=behaviors.map((_,i)=>"本地名称"+i)
 const custom=[[],[labels[3],"新能力"],["新价值"]]
 const axes=custom.map((a,g)=>a.map(x=>axisFor(x,g,labels)))
 const points=framework({title:"交付",jd:"项目管理"},[],labels,"",axes)
 const soft=points.filter(p=>p.group!=="专业能力")
 assert.deepEqual(soft.map(p=>p.name),[labels[3],"新能力","新价值"])
 assert.equal(soft[0].ask,behaviors[3][1])
 assert.match(soft[1].ask,/新能力/)
 assert.match(soft[2].ask,/新价值/)
})
test("保留旧专业考点，阻止空组及重复考点",()=>{
 const prev=defaults([],"交付,质量")
 assert.deepEqual(prev.map(g=>g.length),[2,5,4])
 prev[1]=[item("沟通"),item("沟通")]
 assert.match(validate(prev),/重复/)
 prev[1]=[]
 assert.match(validate(prev),/保留/)
})
