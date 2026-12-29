import {connectProvider,NoRetry,providerAgent,networkMessage} from "./providerNetwork"
// Keep the provider connection on the local server. One stream per speaker.
import {randomUUID} from "node:crypto"
import {EventEmitter} from "node:events"
type Socket=EventEmitter & {send:(v:string)=>void;close:()=>void}
type Connect=(url:string,options:object)=>Socket
const connect:Connect=(url,options)=>{
 const WS=require("next/dist/compiled/ws").WebSocket
 return new WS(url,options)
}
export function endpoint(region:string,workspace:string){
 if(!["cn-beijing","ap-southeast-1"].includes(region)||workspace&&!(/^[a-z0-9][a-z0-9-]{0,62}$/i.test(workspace)))throw Error("请检查百炼业务空间 ID 和地域。")
 const host=workspace?workspace+"."+region+".maas.aliyuncs.com":region==="cn-beijing"?"dashscope.aliyuncs.com":"dashscope-intl.aliyuncs.com"
 return "wss://"+host+"/api-ws/v1/realtime?model=qwen3-asr-flash-realtime"
}
export class Qwen {
 partial=""
 private socket:Socket
 private count=0
 private pending?:{resolve:(s:string)=>void,reject:(e:Error)=>void}
 private timer?:ReturnType<typeof setTimeout>
 private reason=""
 private expired=false
 private sending=false
 private fail(reason:string,permanent=false){
  if(this.expired)return
  this.reason=reason
  this.pending?.reject(permanent?new NoRetry(reason):Error(reason))
  this.pending=undefined
  this.close()
 }
 close(){
  if(this.expired)return
  this.expired=true
  clearTimeout(this.timer)
  this.socket.close()
 }
 private send(type:string,data:object={}){
  this.socket.send(JSON.stringify({event_id:"event_"+randomUUID(),type,...data}))
 }
 private wait(){
  return new Promise<string>((resolve,reject)=>{
   this.pending={resolve,reject}
   this.timer=setTimeout(()=>this.fail("千问连接超时，请检查网络和地域。"),10000)
  })
 }
 constructor(url:string,key:string,dial:Connect=connect,route:{proxy?:string;timeout:number}={timeout:8000}){
  this.socket=dial(url,{headers:{Authorization:"Bearer "+key,"OpenAI-Beta":"realtime=v1"},agent:providerAgent(route),handshakeTimeout:route.timeout,followRedirects:false,maxPayload:1048576,family:4})
  this.socket.on("error",e=>this.fail(/timed out/i.test(e.message)?"百炼连接超时。":networkMessage("百炼",e)))
  this.socket.on("unexpected-response",(_:unknown,res:import("node:http").IncomingMessage)=>{
   if(res.statusCode===400){
    let body=""
    res.on("data",chunk=>{if(body.length<4096)body+=chunk.toString()})
    res.on("error",()=>this.fail("百炼响应中断，请重试。"))
    res.on("end",()=>this.fail(body.includes("BadRequest.IllegalEndpoint")?"业务空间地址无效。请清空 ID 使用本地域公共入口，或核对地域与业务空间 ID。":"百炼请求参数有误，请核对地域和模型。",true))
    return
   }
   res.resume()
   this.fail([401,403].includes(res.statusCode??0)?"鉴权失败，请检查 Key、地域和模型权限。":"百炼连接失败（"+res.statusCode+"），请检查业务空间和额度。",true)
  })
  this.socket.on("close",()=>this.fail("千问连接已断开。"))
  this.socket.on("open",()=>this.send("session.update",{session:{input_audio_format:"pcm",sample_rate:16000,turn_detection:null}}))
  this.socket.on("message",(data:Buffer)=>{
   if(this.expired)return
   try{
    const e=JSON.parse(data.toString())
    if(e.type==="error"||e.type?.endsWith(".failed"))return this.fail("千问请求失败，请核对密钥、模型权限和账户额度。")
    if(e.type==="conversation.item.input_audio_transcription.text")this.partial=(e.text||"")+(e.stash||"")
    if(e.type==="session.updated"||e.type==="conversation.item.input_audio_transcription.completed"){
     clearTimeout(this.timer)
     this.pending?.resolve(e.type==="session.updated"?"":String(e.transcript||""))
     this.pending=undefined;this.partial=""
    }
   }catch{this.fail("千问返回格式异常。")}
  })
 }
 ready(){return this.wait()}
 async push(pcm:Buffer,final:boolean){
  if(this.expired)throw Error(this.reason||"千问连接已断开。")
  if(this.sending||this.count+pcm.length>16000*2*55)throw Error("语音会话已过期。")
  this.sending=true
  try{
   this.count+=pcm.length
   for(let i=0;i<pcm.length;i+=3200)this.send("input_audio_buffer.append",{audio:pcm.subarray(i,i+3200).toString("base64")})
   if(!final)return this.partial
   this.send("input_audio_buffer.commit")
   return await this.wait()
  }finally{this.sending=false}
 }
 finish(){
  if(!this.expired)this.send("session.finish")
  this.close()
 }
}


export async function openQwen(url:string,key:string){
 return connectProvider(async route=>{
  const socket=new Qwen(url,key,connect,route)
  try{await socket.ready();return socket}
  catch(e){socket.close();throw e}
 })
}
export async function checkQwen(region:string){
 const url=endpoint(region,"")
 const check=await connectProvider(async route=>{
  const ws=connect(url,{agent:providerAgent(route),handshakeTimeout:route.timeout,followRedirects:false,family:4})
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>{reject(Error("连接超时"));ws.close()},route.timeout+500)
   const done=()=>{clearTimeout(timer);resolve();ws.close()}
   ws.on("open",done)
   ws.on("unexpected-response",(_,res:import("node:http").IncomingMessage)=>{
    res.resume()
    if([401,403].includes(res.statusCode||0))done()
    else {clearTimeout(timer);reject(new NoRetry("接口异常"));ws.close()}
   })
   ws.on("error",e=>{clearTimeout(timer);reject(e)})
  })
 })
 return check.line
}
