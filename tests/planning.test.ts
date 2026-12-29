import test from "node:test"
import assert from "node:assert/strict"
import {blankSession,context,plan,history,revision,outdated} from "../lib/preparation/planning"
import {extract} from "../lib/materials/resume"
import {empty,upgrade,seed} from "../lib/domain"
const resume="主导RAG知识库建设，独立实现检索系统，准确率95%"
const job={title:"算法工程师",jd:"负责检索系统的设计与验证"}
const profile=extract(resume)
test("前轮反馈仅作为线索，不向出题模型提供分数与结论",()=>{
 const sessions=[blankSession(),blankSession(),blankSession()]
 sessions[0].imported="专业能力 5 结论：通过 反馈：独立开发，指标口径不清"
 const ctx=context(sessions,1,"")
 assert(ctx.history.every(h=>h.level===-1))
 assert(!JSON.stringify(ctx).includes("通过"))
 assert(plan(job,resume,profile,sessions,1,"").some(p=>p.why?.includes("仅提及")))
 sessions[1].basedOn=revision(sessions,1)
 sessions[0].revision=1
 assert(outdated(sessions,1))
})
test("各轮侧重不同，无前轮记录可直接终面",()=>{
 const sessions=[blankSession(),blankSession(),blankSession()]
 const sets=[0,1,2].map(i=>plan(job,resume,profile,sessions,i,""))
 assert.deepEqual(sets.map(a=>a[0].name),["求职动机","技术架构","业务结果"])
 for(const items of sets)assert.equal(new Set(items.map(p=>p.group)).size,3)
 assert.equal(history(sessions,2).length,0)
})
test("将单场旧版报告放入初面，其他轮次保持独立",()=>{
 const review={items:[],text:"旧记录",mode:"",feedback:"",confirmed:false}
 const a=upgrade({...seed(),apps:[{id:"old",job:{...job,points:[]},resume,name:"001",profile,review,mode:"",rounds:[empty(),empty(),empty()]}]}).apps[0]
 assert.equal(a.sessions![0].review?.text,"旧记录")
 assert(!a.sessions![1].review)
})
