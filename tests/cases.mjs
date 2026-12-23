import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
const url=(process.env.BASE_URL||'http://127.0.0.1:3211')+'/api'
const res=await fetch(url)
let box=await res.json()
const cookie=res.headers.get('set-cookie').split(';')[0]
async function post(op,values,ok=true){
 const res=await fetch(url,{method:'POST',headers:{cookie,'x-lens':'1','content-type':'application/json'},body:JSON.stringify({op,rev:box.rev,round:1,scores:[3,3,3],decision:"待定",...values})})
 const json=await res.json()
 if(!ok){assert(!res.ok);return}
 assert(res.ok,json.error);box=json
}
const profile={name:'虚构测试',title:'AI 应用工程师',phone:'',email:'',school:'',education:'',company:'',years:''}
const samples=[
 ['A','面试官：请介绍系统。\n候选人：我把问题做向量检索，对召回结果重排并传给模型生成回答。\n候选人：我主导项目并制定里程碑，负责整体方案选型和排期。\n候选人：使用固定测试集的 500 条查询，前五命中率从 50% 到 65%，相对提升 30%。',[2,2,2]],
 ['B','面试官：你主导了全部技术架构设计并将指标提升30%吗？\n候选人：我参与了项目，团队配合得很出色，业务方很满意。',[0,1,0]],
 ['C','面试官：说说架构和个人职责。\n候选人：我只负责检索模块。\n候选人：印象中准确率提升30%。\n候选人：更正，可能是提升10%，录音听不清。\n纪要：他独立建设整个系统。',[1,1,3]]
]
for(const [name,text,expected] of samples){
 await post('create',{job:{title:profile.title,jd:'设计并验证检索系统',standard:'分别核对技术路径、决策权和指标口径'},round:1,profile,resume:'主导 RAG 系统建设，检索准确率提升 30%。',useAI:false})
 const id=box.extra,start=performance.now()
 await post('analyze',{id,text,useAI:process.env.LIVE_AI==='1'})
 const {items,feedback,mode}=box.data.apps[0].review
 const time=Math.round(performance.now()-start)
 console.log(name,mode,time+'ms',items.map(x=>x.level),items.map(x=>x.line))
 for(const f of items)if(f.quote)assert(f.quote.startsWith('候选人：')&&text.split('\n')[f.line-1]===f.quote)
 if(process.env.LIVE_AI!=='1')assert.deepEqual(items.slice(0,3).map(x=>x.level),expected)
 await post('save',{id,text,items,feedback,confirmed:true})
 assert(box.data.apps[0].review.confirmed)
 await post('save',{id,text:text+'变更',items,feedback,confirmed:true},false)
 await post('save',{id,text:text+'变更',items:[],feedback:'',confirmed:false})
 assert(!box.data.apps[0].review.items.length)
}
