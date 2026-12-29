import {test} from "node:test"
import assert from "node:assert/strict"
import {audioGate} from "../lib/live/audioGate"
import {blocksOf,followFocus,usefulSpeech,inView,type Turn} from "../lib/live/live"
import {analysisInput,visibleRecord} from "../lib/materials/records"

test("两个声道分别学习持续底噪，安静后能恢复",()=>{
 const mic=audioGate(true),other=audioGate(false)
 const frame=(r:number)=>new Float32Array(1600).fill(r)
 for(let i=0;i<20;i++)mic(frame(.006))
 assert(!mic(frame(.008)))
 assert(other(frame(.008)))
 assert(mic(frame(.04)))
 for(let i=0;i<24;i++)mic(frame(0))
 assert(mic(frame(.005)))
})
test("过滤纯标点和异常套话，保留短问句、否定与正常句子",()=>{
 for(const s of [".","，。…","谢谢观看。","Thanks for watching!","嗯，嗯。","哦哦","好的。"])assert(!usefulSpeech("面试官",s))
 for(const s of ["No.","不是","然后呢？","为什么","嗯？","好的，我们继续。","谢谢观看我们的视频"])assert(usefulSpeech("面试官",s))
 for(const s of ["没有","嗯","不","No."])assert(usefulSpeech("候选人",s))
 assert(inView("待核对",true))
})
test("跨语气词合并，真实插话即便隐藏也能分块并作为追问依据",()=>{
 const row=(role:Turn["role"],text:string,time:number)=>({role,text,time})
 const rows=[row("面试官","什么结果？",0),row("候选人","我把",500),row("面试官","嗯。",1000),row("候选人","延时降低了。",2000)]
 const first=blocksOf(rows)
 assert.equal(first.length,2)
 assert.equal(followFocus(first)?.answer,"我把延时降低了。")
 assert.equal(followFocus(first)?.question,"什么结果？")
 const next=blocksOf([...rows,row("面试官","怎么做的？",2500),row("候选人","用缓存。",3000)])
 assert.equal(next.filter(b=>inView(b.role,true)).length,2)
 assert.equal(followFocus(next)?.question,"怎么做的？")
})
test("实时记录保存原文，分析副本跳过噪音且手动发言人行号不漂移",()=>{
 const record={id:"test",kind:"实时转录" as const,name:"test",version:1,manual:[1],body:"[00:00:01] 面试官：嗯嗯。\n[00:00:02] 面试官：为什么？\n[00:00:03] 候选人：..."}
 assert.equal(analysisInput(record).text,"[00:00:02] 面试官：为什么？")
 assert(record.body.includes("嗯嗯"))
 assert.equal(visibleRecord({...record,kind:"面试转录"}),record.body)
})
