import test from "node:test"
import assert from "node:assert/strict"
import {EventEmitter} from "node:events"
import {Qwen,endpoint} from "../lib/providers/qwen"
import {pcm16,streamSpeech} from "../lib/live/cloudSpeech"

const auth={workspace:"ws-test",region:"cn-beijing",key:"test-only-no-credential"}
class Fake extends EventEmitter{
 sent:any[]=[]
 send(raw:string){this.sent.push(JSON.parse(raw))}
 close(){this.emit("close")}
 message(type:string,data={}){this.emit("message",Buffer.from(JSON.stringify({type,...data})))}
}
test("百炼只接收限定地域与单个工作区",()=>{
 assert.match(endpoint(auth.region,auth.workspace),/^wss:\/\/ws-test\.cn-beijing\.maas\.aliyuncs\.com\//)
 assert.throws(()=>endpoint("cn-beijing","invalid.id"))
 assert.throws(()=>endpoint("unknown",auth.workspace))
})
test("千问使用有符号小端 16 位音频",()=>{
 assert.deepEqual(Array.from(new Uint8Array(pcm16([new Float32Array([-1,0,1])]))),[0,128,0,0,255,127])
})
test("验证不发音频，流式预览与句末定稿分开",async()=>{
 const w=new Fake()
 const speech=new Qwen(endpoint(auth.region,auth.workspace),auth.key,()=>w)
 const ready=speech.ready()
 w.emit("open");w.message("session.updated");await ready
 assert.deepEqual(w.sent.map(e=>e.type),["session.update"])
 assert.equal(w.sent[0].session.turn_detection,null)
 await speech.push(Buffer.alloc(6400),false)
 assert.equal(w.sent.length,3)
 w.message("conversation.item.input_audio_transcription.text",{text:"项目",stash:"复盘"})
 assert.equal(speech.partial,"项目复盘")
 const result=speech.push(Buffer.alloc(0),true)
 assert.equal(w.sent.at(-1).type,"input_audio_buffer.commit")
 w.message("conversation.item.input_audio_transcription.completed",{transcript:"项目复盘。"})
 assert.equal(await result,"项目复盘。")
 speech.finish()
 assert.equal(w.sent.at(-1).type,"session.finish")
})
test("网络断开后不继续发送，回退由原始片段处理",async()=>{
 const calls:string[]=[]
 let failed=0
 const s=streamSpeech(auth,()=>{},()=>failed++,async op=>{
   calls.push(op)
   if(op==="open")return {sid:"test"}
   if(op==="push")throw Error("network")
   return {}
 })
 const a=s.push([new Float32Array(1600)])
 const b=s.push([],true)
 await a;assert.equal(await b,undefined)
 assert.equal(await s.push([],true),undefined)
 await s.stop()
 assert.equal(failed,1)
 assert.deepEqual(calls,["open","push","close"])
})
test("两声道不共享会话，定稿顺序保持一致",async()=>{
 let n=0
 const request=async(op:string,sid="")=>op==="open"?{sid:String(++n)}:{text:sid}
 const channels=[0,1].map(()=>streamSpeech(auth,()=>{},()=>{},request))
 const out=await Promise.all(channels.map(c=>c.push([new Float32Array(1600)],true)))
 assert.equal(new Set(out).size,2)
 await Promise.all(channels.map(c=>c.stop()))
})

import {localProxy} from "../lib/providers/providerNetwork"
test("公共入口按地域隔离，拒绝未知地域",()=>{
 assert.match(endpoint("cn-beijing",""),/^wss:\/\/dashscope\.aliyuncs\.com\//)
 assert.match(endpoint("ap-southeast-1",""),/^wss:\/\/dashscope-intl\.aliyuncs\.com\//)
 assert.throws(()=>endpoint("unknown",""))
})
test("只使用 Windows 已开启的回环代理，支持按协议设置",()=>{
 const settings=(s:string,on=1)=>"ProxyEnable REG_DWORD 0x"+on+"\n ProxyServer REG_SZ "+s+"\n"
 assert.equal(localProxy(settings("127.0.0.1:8888")),"http://127.0.0.1:8888")
 assert.equal(localProxy(settings("http=localhost:123;https=localhost:234")),"http://localhost:234")
 assert.equal(localProxy(settings("localhost:123",0)),undefined)
 for(const v of ["remote:80","localhost:99999","127.0.0.1:81@host","localhost:0"])assert.equal(localProxy(settings(v)),undefined)
})

import {connectProvider,NoRetry,routes} from "../lib/providers/providerNetwork"
test("智能连接按服务独立回退；固定模式不跨线路，非网络错误不重试",async()=>{
 const proxy="http://localhost:1234"
 const calls:string[]=[]
 const dial=async(r:{proxy?:string})=>{
  calls.push(r.proxy||"direct")
  if(!r.proxy)throw Error("timeout")
  return "ok"
 }
 assert.equal((await connectProvider(dial,"auto",proxy)).line,"系统代理")
 assert.deepEqual(calls,["direct",proxy])
 assert.equal((await connectProvider(async r=>!!r.proxy,"auto",proxy)).value,false)
 assert.deepEqual(routes("direct",proxy).map(r=>r.proxy),[undefined])
 assert.deepEqual(routes("system",proxy).map(r=>r.proxy),[proxy])
 assert.deepEqual(routes("system").map(r=>r.proxy),[undefined])
 let n=0
 await assert.rejects(connectProvider(async()=>{n++;throw new NoRetry("auth")},"auto",proxy))
 assert.equal(n,1)
})
const pause=(ms:number)=>new Promise(done=>setTimeout(done,ms))
test("断线的整句走本地，恢复后从下一句开始，另一路不中断",async()=>{
 let count=0
 const sent:string[]=[]
 const dial=async(op:string,id="")=>{
  if(op==="open")return {sid:String(++count),line:"直连"}
  sent.push(id+op)
  if(id==="1"&&op==="push")throw Error("连接断开")
  return {text:id}
 }
 const states:string[]=[]
 const a=streamSpeech(auth,()=>{},()=>{},dial,s=>states.push(s),[5,10,20])
 const b=streamSpeech(auth,()=>{},()=>{},dial)
 const part=[new Float32Array(1600)]
 await a.push(part)
 assert.equal(await b.push(part,true),"2")
 assert.equal(await a.push(part,true),undefined)
 await a.push(part)
 await pause(40)
 assert.equal(await a.push(part,true),undefined)
 assert.equal(await a.push(part,true),"3")
 assert.equal(await b.push(part,true),"2")
 assert.deepEqual(sent.filter(s=>s.endsWith("commit")),["2commit","3commit","2commit"])
 assert.match(states.at(-1)!,/直连/)
 await Promise.all([a.stop(),b.stop()])
})
test("连续失败只自动重连三次，停止时清理重连定时器",async()=>{
 let opens=0
 const fail=async()=>{opens++;throw Error("超时")}
 const make=()=>streamSpeech(auth,()=>{},()=>{},fail,()=>{},[2,2,2])
 const a=make()
 await a.push([],true)
 await pause(80)
 assert.equal(opens,4)
 await a.stop()
 const b=make()
 await b.push([],true)
 await b.stop()
 await pause(20)
 assert.equal(opens,5)
})
test("鉴权错误不反复提交密钥",async()=>{
 let opens=0
 const a=streamSpeech(auth,()=>{},()=>{},async()=>{opens++;throw Error("鉴权失败。")},()=>{},[1])
 await a.push([],true)
 await pause(20)
 assert.equal(opens,1)
 await a.stop()
})
