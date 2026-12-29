// Run with the desktop Node runtime --experimental-sqlite --require tsx/cjs.
const assert=require("node:assert/strict")
const fs=require("node:fs"),path=require("node:path"),{randomUUID}=require("node:crypto")
const id=randomUUID()
process.env.LENS_LOCAL_DIR=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"LensAnalysis-"))
process.env.LENS_WORKSPACE_ID=id
process.env.LENS_APP_TOKEN="local-test"
process.env.DEEPSEEK_API_KEY="test-no-credentials"
process.env.DEEPSEEK_DEEP_MODEL="test-reasoning"
const net=require("../lib/providers/providerNetwork")
const waiting=[]
const mock=async(_,opts)=>{
 const body=JSON.parse(opts.body)
 return new Promise(resolve=>waiting.push({body,done:result=>resolve(Response.json({choices:[{message:{content:JSON.stringify(result||{
   items:[{p:0,line:1,level:2,anchor:"我独立开发了",reason:"可验证的实践。"}]
 })}}]}))}))
}
require.cache[require.resolve("../lib/providers/providerNetwork")].exports={...net,deepseek:mock}
const {POST}=require("../app/api/route")
const {NextRequest}=require("next/server")
const {load}=require("../lib/db")
const call=async(op,args={})=>{
 const {rev}=await load(id)
 const res=await POST(new NextRequest("http://127.0.0.1:3214/api",{method:"POST",headers:{"x-lens-app":"local-test","x-lens":"1","content-type":"application/json"},body:JSON.stringify({op,rev,...args})}))
 return res.json()
}
const text="候选人：我独立开发了测试模块。"
async function create(name){
 const profile={name,phone:"",email:"",school:"",education:"",years:"",company:"",title:""}
 const b=await call("create",{task:true,profile,resume:"",job:{title:"研发",jd:"测试"},direct:true,initial:text})
 assert(b.extra,b.error)
 return b.extra
}
;(async()=>{
 const first=await create("甲")
 const args={id:first,text,material:text,useAI:true,background:true}
 const a=await call("analyze",args)
 assert(a.extra,a.error)
 assert.equal((await call("analysisStatus",{token:a.extra})).done,false)
 assert.equal((await call("analyze",args)).extra,a.extra)
 assert.equal(waiting.length,1)
 assert.equal(waiting[0].body.thinking.type,"enabled")
 assert.equal(waiting[0].body.model,"test-reasoning")
 const second=await create("乙")
 const b=await call("analyze",{...args,id:second})
 assert.equal(waiting.length,2)
 await call("preference",{style:"详实"})
 for(const [i,token] of [[1,b.extra],[0,a.extra]]){
  waiting[i].done()
  await new Promise(r=>setImmediate(r))
  const status=await call("analysisStatus",{token})
  assert(status.done,status.error)
  const saved=await call("commitAnalysis",{token})
  assert(saved.data,saved.error)
 }
 const {data}=await load(id)
 assert.equal(data.apps.length,2)
 assert.equal(data.style,"详实")
 assert.equal(data.calls,2)
 for(const entry of data.apps)assert.equal(entry.review.analysis.accepted,1)
 const bad=await call("analyze",{...args,text:"",material:"",useAI:false})
 assert((await call("analysisStatus",{token:bad.extra})).error)
 const retry=await call("analyze",{...args,useAI:false})
 assert((await call("commitAnalysis",{token:retry.extra})).data)
 const mic={id:"mic",kind:"实时转录",name:"实时面试",version:1,body:"[00:00:00] 面试官：你做了什么？\n[00:00:03] 面试官：我独立开发了测试模块。"}
 const ext={id:"ext",kind:"AI 摘要",name:"会议总结",version:1,body:"额外材料只允许手动选用。"}
 const history=await call("records",{id:first,records:[mic,ext],selectedRecord:"mic"})
 assert.equal(history.data.apps.find(a=>a.id===first).sessions[0].records.length,3)
 const saved=await call("analyze",{id:first,background:true,recordId:"mic",recordVersion:1,useAI:true,keepManual:true,
  scores:[4,0,0],rationale:["人工理由","",""],decision:"待定",custom:[true,false,false,false,false],sections:["人工评价","","","",""]})
 const request=waiting.at(-1)
 assert.equal(request.body.thinking.type,"enabled")
 assert(!JSON.stringify(request.body).includes(ext.body))
 assert(JSON.stringify(request.body).includes("发言人1"))
 request.done({inferred:[{line:2,anchor:"我独立开发了"}],items:[{p:0,line:2,anchor:"我独立开发了",level:2,reason:"负责独立开发"}]})
 await new Promise(r=>setImmediate(r))
 const result=await call("commitAnalysis",{token:saved.extra})
 const report=result.data.apps.find(a=>a.id===first).review
 assert.deepEqual(report.inferred,[2])
 assert.equal(report.scores[0],4)
 assert.equal(report.rationale[0],"人工理由")
 assert.equal(report.sections[0],"人工评价")
 assert.equal(report.decision,"待定")
 assert.equal(report.confirmed,false)
 assert.equal(report.recordId,"mic")
 const empty=await call("analyze",{id:first,recordId:"mic",recordVersion:1,useAI:false})
 const missing=empty.data.apps.find(a=>a.id===first).review
 assert(missing.items.every(x=>!x.level&&!x.quote))
 assert.match(missing.analysis.message,/证据不足/)
 const ix=waiting.length
 const progress=call("live",{id:first,round:0,refreshCoverage:true,dialogue:text,previous:[],summary:""})
 for(let n=0;n<50&&!waiting[ix];n++)await new Promise(r=>setTimeout(r,10))
 assert(waiting[ix],"refresh should request evidence only")
 const requestBody=JSON.stringify(waiting[ix].body)
 assert(requestBody.includes("只核对面试考察进度")&&!requestBody.includes("questions"))
 const evidence=[{i:0,level:2,anchor:"我独立开发了"}]
 waiting[ix].done({evidence})
 assert.deepEqual(await progress,{evidence})
 const {item}=require("../lib/preparation/standards")
 const templateStandards=[[],[item("学习迁移"),{...item("用户研究"),definition:"私有描述甲"}],[item("协同")]]
 const built=await call("create",{task:true,profile:{...data.apps[0].profile,name:"标准测试"},resume:"",job:{title:"测试",jd:"业务"},direct:true,initial:text,templateStandards})
 assert(built.extra,built.error)
 const snapshot=built.data.apps.find(app=>app.id===built.extra).sessions[0]
 assert.deepEqual(snapshot.points.filter(p=>p.group==="潜力素质").map(p=>p.name),["学习迁移","用户研究"])
 assert.match(snapshot.localStandards,/私有描述甲/)
 assert(!JSON.stringify(snapshot.points).includes("私有描述甲"))
 assert.equal(built.data.apps.find(app=>app.id===first).sessions[0].localStandards,undefined)
 console.log("custom standards isolated per interview, definitions excluded from prompts")
 console.log("manual coverage endpoint returns only evidence")
 console.log("single-source selection, speaker inference, no fabricated evidence, manual feedback retention pass")
 console.log("Mocked Reasoning, deduplication, reverse completion, concurrent create and edits, failure/retry passed")
})().catch(e=>{console.error(e);process.exitCode=1})
