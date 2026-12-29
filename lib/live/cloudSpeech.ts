export type Access={key:string;region:string;workspace:string}
const name="lens-qwen-session"
export function access():Access|undefined{
 try{return JSON.parse(sessionStorage.getItem(name)||"null")||undefined}catch{return undefined}
}
export function selected(){
 return localStorage.getItem("lens-speech")==="qwen"?access():undefined
}
export async function saveAccess(value:Access|undefined,remember:boolean){
 const raw=value?JSON.stringify(value):""
 if(window.lensDesktop&&!(await window.lensDesktop.saveKey(remember?raw:"","qwen")))throw Error("无法更新 Windows 加密存储，请重试。")
 if(raw)sessionStorage.setItem(name,raw)
 else sessionStorage.removeItem(name)
}
export async function recoverAccess(){
 if(!window.lensDesktop)return
 const raw=await window.lensDesktop.restoreKey("qwen")
 if(raw)sessionStorage.setItem(name,raw)
}
export async function requestSpeech(op:string,sid="",body?:ArrayBuffer,auth?:Access){
 const headers:Record<string,string>={"x-lens":"1","x-op":op,"x-session":sid}
 if(auth)Object.assign(headers,{"x-bailian-key":auth.key,"x-region":auth.region,"x-workspace":auth.workspace})
 const res=await fetch("/api/qwen",{method:"POST",headers,body,signal:AbortSignal.timeout(op==="open"||op==="test"?21000:13000),redirect:"error"})
 if(res.status===403)throw Error("请在本机版 Interview Lens 中连接千问。")
 const data=await res.json()
 if(!res.ok)throw Error(data.error||"千问请求失败。")
 return data
}
export function pcm16(frames:Float32Array[]){
 const out=new ArrayBuffer(frames.reduce((n,f)=>n+f.length*2,0))
 const view=new DataView(out)
 let i=0
 for(const frame of frames)for(const sample of frame){
  view.setInt16(i,Math.round(Math.max(-1,Math.min(1,sample))*(sample<0?32768:32767)),true);i+=2
 }
 return out
}

// Serialize each audio source. Only committed sentences become evidence.
export function streamSpeech(auth:Access,preview:(s:string)=>void,failed:(reason:string)=>void,request=requestSpeech,
 status:(message:string)=>void=()=>{},delays=[1000,2500,5000]){
 let chain=Promise.resolve(),sid="",seconds=0,last=0
 let recovering=false,localSentence=false,attempts=0,stopping=false
 let timer:ReturnType<typeof setTimeout>|undefined
 let reconnect:Promise<void>|undefined
 async function close(){
  if(!sid)return
  const prev=sid;sid="";seconds=0
  try{await request("close",prev)}catch{}
 }
 async function open(){
  const session=await request("open","",undefined,auth)
  if(!session.sid)throw Error("未取得千问会话。")
  sid=session.sid;last=Date.now()
  status("千问 · "+(session.line||"已连接"))
 }
 function recover(e:unknown){
  recovering=true
  const reason=e instanceof Error&&/^[一-龥]/.test(e.message)?e.message:"网络连接中断。"
  if(stopping)return
  if(attempts>=delays.length||/鉴权失败|业务空间地址无效|参数有误/.test(reason)){
   status("本地转写 · "+reason+" 暂停后继续可重试。")
   return
  }
  const ms=delays[attempts++]
  status("本地转写 · "+reason+" 重连 "+attempts+"/"+delays.length)
  timer=setTimeout(()=>{
   if(stopping)return
   reconnect=open().then(()=>{recovering=false}).catch(recover)
  },ms)
 }
 function append(frames:Float32Array[],final:boolean){
  const pcm=pcm16(frames)
  const next=chain.then(async()=>{
   // Once a sentence loses any frame, let capture.ts recognize its entire buffer locally.
   if(recovering||localSentence){localSentence=!final;return undefined}
   try{
    if(sid&&Date.now()-last>18000)await close()
    if(!sid)await open()
    const result=await request(final?"commit":"push",sid,pcm)
    seconds+=pcm.byteLength/32000
    last=Date.now()
    preview(final?"":result.text)
    if(final){
     attempts=0
     if(seconds>=40)await close()
    }
    return result.text as string
   }catch(e){
    localSentence=!final;preview("");void close()
    failed(e instanceof Error?e.message:"连接中断")
    recover(e)
    return undefined
   }
  })
  chain=next.then(()=>{})
  return next
 }
 return {
  push(frames:Float32Array[],final=false){return append(frames,final)},
  async stop(){stopping=true;clearTimeout(timer);await chain;await reconnect;await close();preview("")}
 }
}
