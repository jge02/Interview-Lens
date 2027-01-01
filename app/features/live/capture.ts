import { audioGate } from "../../../lib/live/audioGate"
import { streamSpeech,type Access } from "../../../lib/live/cloudSpeech"
import type { Turn } from "../../../lib/live/live"
async function recognize(data:Float32Array){
 const res=await fetch("/api/voice",{method:"POST",headers:{"x-lens":"1"},body:data.buffer as ArrayBuffer})
 if(!res.ok)throw Error("本机转写不可用，请检查 Python 与 .local/asr 模型。")
 return (await res.json()).text as string
}
export async function capture(mode:string,save:boolean,add:(t:Turn)=>void,warn:(s:string)=>void,ended:()=>void,auth?:Access,preview:(role:string,text:string)=>void=()=>{},channel:(role:string,text:string)=>void=()=>{},level?:(role:string,rms:number)=>void){
 const streams:MediaStream[]=[]
 const ctx=new AudioContext({sampleRate:16000})
 const flushers:(()=>void)[]=[]
 const finishers:(()=>Promise<void>)[]=[]
 const jobs=new Set<Promise<void>>()
 const chunks:Blob[]=[]
 let recorder:MediaRecorder|undefined,closed=false
 function close(){closed=true;streams.forEach(s=>s.getTracks().forEach(t=>t.stop()));void ctx.close()}
 try{
  if(mode==="线上"){
   const share=await navigator.mediaDevices.getDisplayMedia({audio:true,video:true})
   streams.push(share)
   share.getVideoTracks().forEach(t=>t.stop())
   if(!share.getAudioTracks().length)throw Error("没有共享声音，请选择会议标签页或整个屏幕并勾选共享音频。")
  }
  streams.push(await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}}))
  await ctx.resume()
  await ctx.audioWorklet.addModule("/pcm-worklet.js")
  if(!auth)await recognize(new Float32Array())
  const mix=ctx.createMediaStreamDestination()
  const start=Date.now()
  streams.forEach((stream,i)=>{
   const role=mode==="线下"?"待核对":i===0?"候选人":"面试官"
   const track=stream.getAudioTracks()[0]
   if(track.readyState==="ended")throw Error("音频已断开，请重新开始。")
   track.onended=()=>{if(!closed)ended()}
   const source=ctx.createMediaStreamSource(new MediaStream([track]))
   if(save)source.connect(mix)
   const node=new AudioWorkletNode(ctx,"pcm-worklet")
   source.connect(node)
   const mic=role==="面试官"
   const speechFrame=audioGate(mic,rms=>level?.(role,rms))
   const minFrames=mic?3:2
   let frames:Float32Array[]=[],quiet=0,spoken=0,sent=0
   if(auth)channel(role,"等待发言")
   const cloud=auth?streamSpeech(auth,text=>preview(role,text),()=>channel(role,"本地转写"),undefined,text=>channel(role,text)):undefined
   if(cloud)finishers.push(cloud.stop)
   function flush(){
    const part=frames,valid=spoken>=minFrames,tail=quiet
    const offset=sent;sent=0
    frames=[];quiet=spoken=0
    if(!valid)return
    const time=Math.max(0,Date.now()-start-part.length*100)
    const end=time+(part.length-tail)*100
    const samples=new Float32Array(part.length*1600)
    part.forEach((v,n)=>samples.set(v,n*1600))
    const result=cloud?cloud.push(part.slice(offset),true).then(text=>text?.trim()?text:recognize(samples)):recognize(samples)
    const job=result.then(text=>{if(text.trim())add({role,time,end,text})})
      .catch(()=>{warn("部分音频识别失败，请检查缺失处并补录。");add({role:"待核对",time,text:"[转写失败，请补录或清空此段文字]"})})
      .finally(()=>jobs.delete(job))
    jobs.add(job)
   }
   flushers.push(()=>{node.port.onmessage=null;flush()})
   node.port.onmessage=({data})=>{
    const v=new Float32Array(data)
    const voice=speechFrame(v)
    frames.push(v)
    if(voice){spoken++;quiet=0}else if(!spoken){if(frames.length>3)frames.shift()}else quiet++
    if(quiet>=7||frames.length>=105)flush()
    else if(cloud&&spoken>=minFrames&&frames.length-sent>=4){
     void cloud.push(frames.slice(sent));sent=frames.length
    }
   }
  })
  if(save){
   recorder=new MediaRecorder(mix.stream,{audioBitsPerSecond:32000})
   recorder.ondataavailable=e=>chunks.push(e.data)
   recorder.start(1000)
  }
  return async ()=>{
   flushers.forEach(f=>f())
   const r=recorder
   const done=r&&r.state!=="inactive"?new Promise<void>(resolve=>{r.onstop=()=>resolve();r.stop()}):Promise.resolve()
   close()
   await Promise.all([done,...jobs,...finishers.map(f=>f())])
   if(r&&chunks.length){
    const link=document.createElement("a")
    link.href=URL.createObjectURL(new Blob(chunks,{type:r.mimeType}))
    link.download="Interview-Lens-"+start+(r.mimeType.includes("mp4")?".m4a":".webm")
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
   }
  }
 }catch(e){close();throw e}
}
