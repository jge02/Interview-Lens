"use client"
import {selected} from "../../lib/live/cloudSpeech"
import {RefreshCoverage} from "./refreshCoverage"
import {coverage,mergeCitations,type Citation} from "../../lib/live/coverage"
import {dimension,dimensions} from "../../lib/preparation/planning"
import {useMemo,useEffect,useRef,useState} from "react"
import {Mic,Square,Plus,Send,Sparkles} from "lucide-react"
import {validTurn,usefulSpeech,inView,blocksOf,followFocus,formatTurns,hints,stamp,type Turn} from "../../lib/live/live"
import type {Entry} from "../../lib/domain"
import {ProgressCount,Wave,useMeter} from "../shared/motion"
import Floating from "./floating"
import {capture} from "./capture"

export default function Live({app,ai,pending,onBusy,finish,order}:{order:number[];app:Entry;ai:boolean;pending:boolean;onBusy:(value:boolean)=>void;finish:(text:string,duration:number,manual:number[])=>Promise<boolean>}){
 const key="lens-live-"+app.id+"-"+(app.current||0)
 useEffect(()=>{window.lensDesktop?.active(true);return ()=>window.lensDesktop?.active(false)},[])
 useEffect(()=>window.lensDesktop?.onKey(cmd=>{if(cmd==="follow")void generate();else if(cmd==="next")chooseQuestion(nextIndex)}))
 const meter=useMeter()
 const [reverse,backwards]=useState(false)
 const [incoming,setIncoming]=useState<Turn>()
 useEffect(()=>{
  if(!incoming)return
  const timer=setTimeout(()=>setIncoming(undefined),300)
  return ()=>clearTimeout(timer)
 },[incoming])
 const [cursor,move]=useState(0),[resumeAt,setResumeAt]=useState(0)
 const [question,typeChat]=useState(""),[reply,answer]=useState("")
 const [reference,showReference]=useState("")
 const session=app.sessions?.[app.current||0]
 const [anchor,pin]=useState<Turn>()
 const [editing,setEditing]=useState(false)
 const [basis,setBasis]=useState('')
 const [assistantError,setAssistantError]=useState("")
 const [asked,setAsked]=useState("")

 const points=app.job.points
 const core=order.slice(0,Math.max(6,points.filter(p=>p.fixed).length))
 const prevIndex=cursor>=core.length?resumeAt:(cursor+core.length-1)%core.length
 const nextIndex=((cursor>=core.length?resumeAt:cursor)+1)%core.length
 const active=points[order[cursor]??core[0]]
 const [rows,setRows]=useState<Turn[]>([])
 const [only,setOnly]=useState(false)
 const effective=useMemo(()=>rows.filter(validTurn),[rows])
 const blocks=useMemo(()=>blocksOf(rows),[rows])
 const shown=blocks.filter(b=>inView(b.role,only))
 const selectedRow=anchor?blocks.find(b=>b.parts.includes(anchor)):undefined
 function focusRow(block?:Turn){
  pin(blocks.find(b=>b===block)?.parts[0])
  setBasis("")
  if(block||anchor){suggest([]);answer("");setAssistantError("")}
 }
 const [citations,cite]=useState<Citation[]>([])
 const checking=useRef<AbortController|null>(null),checked=useRef("")
 const [refreshing,setRefreshing]=useState(false),[notice,notify]=useState("")
 const noticeTimer=useRef<ReturnType<typeof setTimeout>>(undefined)
 function flash(text:string){
  clearTimeout(noticeTimer.current);notify(text)
  noticeTimer.current=setTimeout(()=>notify(""),4000)
 }
 function invalidate(){
  checking.current?.abort();checking.current=null;checked.current="";setRefreshing(false)
  clearTimeout(noticeTimer.current);notify("")
 }
 useEffect(()=>()=>{checking.current?.abort();clearTimeout(noticeTimer.current)},[])
 async function refreshProgress(){
  if(checking.current)return
  if(!cloud)return flash("当前仅本地匹配，请在模型与密钥中启用 DeepSeek")
  const snapshot=current.current.filter(validTurn)
  if(!snapshot.some(r=>r.role==="候选人"&&r.text.trim()&&!r.text.includes("转写失败")))return flash("暂无候选人原话，请等待转录或核对发言人")
  const dialogue=formatTurns(snapshot)
  if(checked.current===dialogue)return flash("转录无变化，未重复请求")
  const request=new AbortController()
  checking.current=request;setRefreshing(true);notify("")
  try{
   const token=sessionStorage.getItem("lens-deepseek-session")
   const res=await fetch("/api",{method:"POST",signal:request.signal,headers:{"content-type":"application/json","x-lens":"1",...(token?{"x-lens-key":token}:{})},
    body:JSON.stringify({op:"live",refreshCoverage:true,id:app.id,rev:0,round:app.current||0,dialogue,summary:"",previous:[]})})
   if(!res.ok)throw Error()
   const result=await res.json()
   if(request.signal.aborted)return
   if(!Array.isArray(result.evidence))throw Error()
   const before=coverage(points,current.current.filter(validTurn),latestCitations.current)
   const merged=mergeCitations(latestCitations.current,result.evidence,current.current.filter(validTurn),points.length)
   const added=coverage(points,current.current.filter(validTurn),merged).filter((x,i)=>x.level===2&&before[i].level!==2).length
   cite(old=>mergeCitations(old,result.evidence,current.current.filter(validTurn),points.length))
   checked.current=dialogue
   flash(added?"已更新，新增 "+added+" 个考察点的证据":"已更新，暂无新增充分证据")
  }catch{if(!request.signal.aborted)flash("更新失败，已保留原进度。请检查 DeepSeek 后重试")}
  finally{if(checking.current===request){checking.current=null;setRefreshing(false)}}
 }
 const latestCitations=useRef(citations);latestCitations.current=citations
 const refresh={busy:refreshing,message:notice,run:refreshProgress}
 const progress=useMemo(()=>coverage(points,effective,citations),[points,effective,citations])
 const gaps=progress.filter(x=>x.level!==2)
 const current=useRef<Turn[]>([])
 const speech=typeof window==="undefined"?undefined:selected()
 const [channels,setChannels]=useState<Record<string,string>>({})
 const [preview,setPreview]=useState<Record<string,string>>({})
 const [mode,choose]=useState("线上")
 const cloud=ai
 const [status,state]=useState("准备"),[msg,warn]=useState("")
 const [summary,summarize]=useState(""),[tips,suggest]=useState<string[]>([]),[loading,wait]=useState(false)
 const [elapsed,tick]=useState(0)
 const stop=useRef<()=>Promise<void>>(undefined),started=useRef(0),base=useRef(0)
 const seq=useRef(0),history=useRef<string[]>([]),controller=useRef<AbortController>(undefined)
 const list=useRef<HTMLDivElement>(null)
 const recent=useRef(""),covered=useRef(0)
 const canAsk=effective.some(r=>r.role!=="面试官"&&r.text.trim())
 const saved=status==="已保存"
 const running=status==="转写中",busy=running||status==="连接中"||status==="收尾中"||(status==="保存中"&&!saved)
 useEffect(()=>{
  onBusy(busy);window.lensDesktop?.capture(busy)
  return ()=>{onBusy(false);window.lensDesktop?.capture(false)}
 },[busy,onBusy])
 function update(next:Turn[]){
  current.current=next;setRows(next)
  try{if(next.length)localStorage.setItem(key,JSON.stringify(next));else localStorage.removeItem(key)}
  catch{warn("本机草稿保存失败，请及时导出文字。")}
 }
 useEffect(()=>{

  try{
   const draft=localStorage.getItem(key)||sessionStorage.getItem(key)
   if(draft){update(JSON.parse(draft));tick(current.current.at(-1)?.time||0);state("已恢复");sessionStorage.removeItem(key)}
  }catch{warn("草稿读取失败，请检查本机存储。")}
  const protect=(e:BeforeUnloadEvent)=>{if(stop.current||current.current.length)e.preventDefault()}
  window.addEventListener("beforeunload",protect)
  return ()=>{window.removeEventListener("beforeunload",protect);controller.current?.abort();void stop.current?.()}
 },[])
 async function generate(chat=""){
  if(loading||status==="收尾中"||status==="保存中")return
  if(chat&&!cloud)return
  if(!chat&&!canAsk){setAssistantError("等候选人回答转为文字后再追问。");return}
  const all=current.current.filter(validTurn)
  const turns=selectedRow?all.slice(0,all.indexOf(selectedRow.parts.at(-1)!)+1):all
  const focus=chat?undefined:followFocus(blocks,selectedRow)
  if(!chat)setBasis(focus?(selectedRow?"选中":"最近")+" · "+focus.time+" · "+focus.answer.slice(0,18)+(focus.answer.length>18?"…":""):"")
  setAssistantError("")
  const id=++seq.current
  controller.current?.abort()
  const last=focus?.answer.slice(0,32)
  const deep=!!last&&!!primary&&!selectedRow
  const fallback=deep&&last?["你提到“"+last+"”，能还原当时最关键的一次决策吗？","这一步你亲自做了什么，有什么可以核对的例子？","如果不做这个调整，你预计结果会有什么差别，依据是什么？"]:hints(focus?[...turns.filter(r=>r.role==="面试官"),{time:0,role:"候选人",text:focus.answer}]:turns.map(r=>r.role==="待核对"?{...r,role:"候选人"}:r),0)
  const gap=gaps.find(x=>x.pt===active)||gaps.find(x=>x.level===1)||gaps[0]
  const local=()=>{
   answer("");setAsked("")
   suggest(gap?[fallback[0],fallback[1],gap.prompt]:fallback);summarize(turns.filter(r=>r.role==="候选人").slice(-5).map(r=>r.text.slice(0,150)).join(" / "))}
  if(!cloud){local();wait(false);return}
  const fresh=selectedRow?0:Math.max(0,Math.min(covered.current,turns.length)-12)
  const dialogue=formatTurns(turns.slice(fresh)).slice(-65000)
  wait(true)
  const c=controller.current=new AbortController()
  try{
   const token=sessionStorage.getItem("lens-deepseek-session")
   const res=await fetch("/api",{method:"POST",signal:c.signal,headers:{"content-type":"application/json","x-lens":"1",...(token?{"x-lens-key":token}:{})},
    body:JSON.stringify({op:"live",gaps:gaps.map(x=>x.pt.axis||x.pt.name),id:app.id,rev:0,round:app.current||0,summary:selectedRow?"":recent.current,dialogue,previous:history.current.slice(-9),
      followFocus:focus,active:(focus?.question||active.ask).slice(0,1500),chat:chat||undefined,lastReply:chat?(reply||primary):undefined})})
   if(!res.ok)throw Error()
   const b=await res.json()
   if(id!==seq.current)return
   if(chat){
    answer(b.answer);setAsked(chat);typeChat("");return
   }
   answer("");setAsked("");
   if(b.evidence?.length)cite(old=>mergeCitations(old,b.evidence,current.current.filter(validTurn),points.length))
   if(!selectedRow){recent.current=b.summary;covered.current=turns.length;summarize(b.summary)}
   suggest(b.questions);history.current.push(...b.questions)
  }catch{if(id===seq.current&&!c.signal.aborted){if(chat)setAssistantError("Chat 暂不可用，请检查 DeepSeek 配置后重试。");else{local();setAssistantError("DeepSeek 暂不可用，已使用本地提示。")}}}
  finally{if(id===seq.current)wait(false)}
 }
 useEffect(()=>{
  if(!running)return
  const clock=setInterval(()=>tick(base.current+Date.now()-started.current),1000)
  return ()=>clearInterval(clock)
 },[running])
 useEffect(()=>{
  if(window.lensDesktop)return
  const handler=(e:KeyboardEvent)=>{
   if(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&["KeyQ","KeyN"].includes(e.code)){
    e.preventDefault()
    if(!e.repeat){if(e.code==="KeyQ")void generate();else chooseQuestion(nextIndex)}
   }
  }
  window.addEventListener("keydown",handler)
  return ()=>window.removeEventListener("keydown",handler)
 })
 async function start(){
  setEditing(false);state("连接中");warn("");setChannels({})
  base.current=Math.max(elapsed,(current.current.at(-1)?.time??-1000)+1000)
  try{
   meter.reset()
   stop.current=await capture(mode,false,r=>{
    const next={...r,end:r.end===undefined?undefined:r.end+base.current,time:r.time+base.current}
    setIncoming(next)
    update([...current.current,next].sort((a,b)=>a.time-b.time))
    requestAnimationFrame(()=>list.current?.scrollTo(0,list.current.scrollHeight))
   },warn,()=>{warn("音频来源已断开，已停止采集。");void end(true)},speech,(role,text)=>setPreview(v=>({...v,[role]:usefulSpeech(role,text)?text:""})),(role,text)=>setChannels(v=>({...v,[role]:text})),meter.sample)
   started.current=Date.now();state("转写中")
  }catch(e){state("准备");warn(e instanceof Error?e.message:"请检查音频权限")}
 }
 async function complete(){
  invalidate()
  const data=current.current.filter(r=>r.text.trim())
  controller.current?.abort();seq.current++;wait(false)
  state("保存中")
  try{
   const duration=Math.max(elapsed,data.at(-1)?.time||0,started.current?base.current+Date.now()-started.current:0)
   if(await finish(formatTurns(data),duration,data.flatMap((r,i)=>r.manual?[i]:[]))){
    current.current=[];state("已保存");try{localStorage.removeItem(key);sessionStorage.removeItem(key)}catch{};return
   }
  }catch{}
  state("待核对");warn("保存失败，转录草稿已保留，请重试。")
 }
 const latest=useRef(complete);latest.current=complete
 async function end(pause=false){
  const drain=stop.current;if(!drain)return
  state("收尾中");stop.current=undefined
  tick(base.current+Date.now()-started.current);started.current=0
  await drain()
  if(pause){state("已暂停");return}
  await latest.current()
 }
 function edit(next:Turn[]){
  invalidate()
  answer("");setAsked("");focusRow(undefined);history.current=[];covered.current=0;setAssistantError("");cite([]);recent.current="";seq.current++;controller.current?.abort();wait(false);summarize("");suggest([]);update(next)
 }
 const primary=tips[0]||""
 function chooseQuestion(n:number){
  backwards(n===prevIndex)
  if(n>=core.length&&cursor<core.length)setResumeAt(cursor)
  showReference("");move(n);focusRow(undefined);answer("");setAsked("");setAssistantError("");suggest([]);seq.current++;controller.current?.abort();wait(false)
 }
 function extra(x:typeof progress[number]){
  const n=order.indexOf(x.i)
  if(n>=0)chooseQuestion(n)
 }

 if(saved)return <section className="card liveLens" data-capturing="false">
  <h2>面试已结束</h2><p>转录已保存，请确认面试记录。</p>

 </section>
 return <><section className="liveLens card" aria-label="实时面试" data-capturing={busy}>
  <header><div><h2>实时面试</h2></div><strong className="captureState">{running&&<><i className="recordDot"/><Wave meter={meter.main}/></>}{status}　{stamp(elapsed)}</strong>
  <Floating reverse={reverse} incoming={blocks.find(b=>b.parts[0]===incoming)} meter={meter.popup} progress={progress} target={extra} refresh={refresh} prevIndex={prevIndex} nextIndex={nextIndex} rows={blocks} basis={basis} preview={running?preview:{}} selected={selectedRow} select={focusRow}
   questions={order.map(i=>points[i].ask)} count={core.length} cursor={cursor} choose={chooseQuestion}
   elapsed={elapsed} status={status} loading={loading} message={assistantError||msg}
   tip={primary} reply={reply} draft={question} typeChat={typeChat}
   cloud={cloud}
   generate={chat=>void generate(chat)}/></header>
  {!busy&&<><div className="liveSettings">
   <select aria-label="面试方式" value={mode} onChange={e=>choose(e.target.value)}><option>线上</option><option>线下</option></select>
   <button className="btn primary" disabled={pending} onClick={start}><Mic size={16}/>{rows.length?"继续录制":"开始面试"}</button>
  </div><p>{mode==="线上"?(window.lensDesktop?"请戴耳机。开始后将采集麦克风和全部系统声音，不保存屏幕画面。":"请戴耳机并共享会议声音。麦克风记为面试官，共享音频记为候选人。"):"共用麦克风，结束后可核对发言人。"}{speech?"已选千问，语音片段会发往百炼"+(speech.region==="cn-beijing"?"北京":"新加坡")+"，按量计费。":"语音仅在本机转写。"}</p></>}
  {running&&speech&&<small>{Object.entries(channels).map(([r,t])=>(r==="待核对"?"共用麦克风":r)+" · "+t).join("　｜　")}</small>}

  {msg&&<p role="alert">{msg}</p>}
  <div className="interviewSplit">
  <section className="transcriptSide">
   <div className="sideTitle"><h2>实时转录</h2><select className="speechView" aria-label="转录显示范围" value={only?"candidate":"all"} disabled={editing} onChange={e=>setOnly(e.target.value==="candidate")}>
   <option value="all">全部对话</option><option value="candidate">仅候选人</option></select></div>
  <div className="liveGrid"><section ref={list}>
   {!editing&&!shown.length&&<p className="transcriptEmpty">{only?"等待候选人发言，面试官提问仍会记录。":running?"正在聆听，发言后会显示转录…":rows.length?"暂无有效发言，可校对原始片段。":"开始面试后，这里会显示双方发言。"}</p>}
   {!busy&&editing?<><button className="btn" onClick={()=>setEditing(false)}>完成校对</button>
   {rows.map((r,i)=><article key={i}><small>{stamp(r.time)}　{r.text&&!validTurn(r)?"已过滤":""}</small>
    <select aria-label="发言人" value={r.role} onChange={e=>edit(rows.map((x,n)=>n===i?{...x,manual:true,role:e.target.value as Turn["role"]}:x))}>{["待核对","面试官","候选人"].map(s=><option key={s}>{s}</option>)}</select>
    <textarea aria-label="发言内容" placeholder="空白内容不会计入分析" value={r.text} onChange={e=>edit(rows.map((x,n)=>n===i?{...x,text:e.target.value}:x))}/>
   </article>)}</>:shown.map((r,i)=><article key={i} data-incoming={r.parts[0]===incoming} data-selected={selectedRow===r}>
    {r.role!=="面试官"&&<button className="useTurn" disabled={loading} aria-pressed={selectedRow===r} onClick={()=>focusRow(selectedRow===r?undefined:r)}>{selectedRow===r?"取消选中":"选中此段"}</button>}
    <small>{stamp(r.time)}　</small><b>{r.role}</b>
    {busy?<p>{r.text}</p>:<button className="editSpeech" title="点击校对原始片段" onClick={()=>{
      setEditing(true)
      requestAnimationFrame(()=>list.current?.querySelectorAll("textarea")[rows.indexOf(r.parts[0])]?.focus())
    }}>{r.text}</button>}
   </article>)}
   {running&&Object.entries(preview).map(([r,t])=>t&&inView(r,only)?<p key={r}>{r} · 识别中　{t}</p>:null)}
   {!busy&&!editing&&rows.length>effective.length&&<button className="btn" onClick={()=>setEditing(true)}>校对原始片段</button>}
   {!busy&&<button className="btn" onClick={()=>{setEditing(true);edit([...rows,{time:Math.max(elapsed,rows.at(-1)?.time||0),role:"候选人",text:""}]);requestAnimationFrame(()=>list.current?.querySelector<HTMLTextAreaElement>("article:last-of-type textarea")?.focus())}}><Plus size={14}/>补录发言</button>}

  </section></div>
  {!busy&&rows.length>0&&<button className="btn" onClick={()=>{if(confirm("清空本次未提交的转录草稿？已保存的面试材料不受影响。")){setEditing(false);edit([]);state("准备");tick(0);warn("")}}}>清空草稿</button>}
  <button className="btn" disabled={!rows.length} onClick={()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([formatTurns(rows)],{type:"text/plain"}));a.download="面试转录.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}}>导出转录</button>
  </section>
  <section className="assistantSide">
   <div className="sideTitle"><h2>智能助手</h2>
   </div>
   <div className="helperTabs">{["简历","岗位","全部提纲"].map(t=><button key={t} aria-pressed={reference===t} onClick={()=>showReference(reference===t?"":t)}>{t}</button>)}</div>
   {reference&&<div className="quickRead">
    {reference==="简历"?<><b>{session?.overview?.intro}</b><p>{app.resume||"未提供简历"}</p></>:reference==="岗位"?<><b>{app.job.title}</b><p>{[app.job.jd,app.job.standard,...app.job.criteria||[]].filter(Boolean).join("\n")}</p></>:order.map((i,n)=><button key={i} className="outlinePick" onClick={()=>{chooseQuestion(n);showReference("")}}>{n+1}. {points[i].ask}</button>)}
   </div>}
   <div className="questionNav">
    <button onClick={()=>chooseQuestion(prevIndex)}>← 上一题</button>
    <span>{cursor<core.length?(cursor+1)+" / "+core.length:"补充题"}</span>
    <button title="Alt + Shift + N" onClick={()=>chooseQuestion(nextIndex)}>下一题 →</button>
   </div>
   <div className="leadQuestion">
    <small>当前问题　·　{dimension(active)}{active.axis?" · "+active.name:""}</small>
    <h3 className="motionQuestion" key={cursor} data-reverse={reverse}>{active.ask}</h3>
   </div>
   <div className="response" aria-live="polite">
    {basis&&!reply&&<small className="followBasis">依据 · {basis}</small>}
    {loading?<p className="motionLoading">正在整理…</p>:reply?<><small>你问　{asked}</small><p className="motionAnswer" key={reply}>{reply}</p></>:primary?<div className="nextPrompt motionAnswer" key={primary}><small>建议追问</small><h3>{primary}</h3></div>:<p>听完回答后，点击「智能追问」或按 Alt + Shift + Q。也可以在左侧选中一段回答。</p>}
   </div>
   {assistantError&&<p role="alert">{assistantError}</p>}
   {selectedRow&&<button className="selectedTurn" disabled={loading} onClick={()=>focusRow(undefined)}>已选 {stamp(selectedRow.time)} · {selectedRow.text.slice(0,22)}　取消 ×</button>}
   <div className="liveSettings">
    <button className="btn primary" title="Alt + Shift + Q" disabled={loading||!canAsk} onClick={()=>void generate()}><Sparkles size={15}/>智能追问</button>
   </div>
   <form className="chatInput" onSubmit={e=>{e.preventDefault();if(question.trim())void generate(question.trim())}}>
    <input aria-label="向 AI 提问" maxLength={1200} value={question} disabled={!cloud||loading} onChange={e=>typeChat(e.target.value)} placeholder={cloud?"例如，这段回答还有什么需要核实？":"请在「模型与密钥」启用 DeepSeek"}/>
    <button className="btn primary" disabled={!cloud||loading||!question.trim()}><Send size={14}/>发送</button>
   </form>
   <small>{cloud?"Alt + Shift + Q · Chat 不计入转录":"本地规则追问 · Alt + Shift + Q"}</small>
  </section>
  </div>
  {summary&&<details className="liveMore"><summary>阶段回顾</summary><p>{summary}</p></details>}
  {running?<footer><small>转录自动暂存于本机</small><button className="btn" onClick={()=>void end(true)}>暂停</button><button className="btn primary" onClick={()=>void end()} disabled={pending}><Square size={14}/>结束面试</button></footer>:
    !busy&&rows.length>0&&<footer><small>结束后可核对转录、选择分析材料</small><button className="btn primary" disabled={pending} onClick={()=>void complete()}>结束面试</button></footer>}
 </section>
 {notice&&<div className="coverageNotice" role="status">{notice}</div>}
 <details className="card coverage"><summary><b>考察进度</b>{dimensions.map(d=>{
  const items=progress.filter(x=>x.group===d)
  return <small key={d}>{d} <ProgressCount value={items.filter(x=>x.level===2).length} total={items.length}/></small>
 })}<span>查看详情</span><RefreshCoverage state={refresh}/></summary>
 <p>仅统计已有候选人回答证据的考察点。点击考察点切换主问题，展开状态可看原话，进度不代表评分。</p>
 {dimensions.map(d=>{
  const group=progress.filter(x=>x.group===d)
  return group.length?<section key={d}><h3>{d}<small>{group.filter(x=>x.level===2).length} / {group.length}</small></h3>
   {group.map(x=><div className="pointRow" key={x.i}>
    <button className="switchPoint" aria-pressed={x.i===order[cursor]} title={x.pt.ask} onClick={()=>{extra(x);document.querySelector(".questionNav")?.scrollIntoView({block:"nearest"})}}>{x.pt.name}</button>
    <details><summary title="查看依据"><small className={"coverage"+x.level}>{["未涉及","建议深挖","已有证据"][x.level]} ▾</small></summary>
    <p>{x.row?stamp(x.row.time)+"　"+x.row.text:x.asked?"已问到，尚无明确回答。":"尚未找到相关原话。"}</p>
    {x.row&&<p>{x.reason}</p>}<p>{x.pt.ask}</p></details></div>)}
  </section>:null
 })}
 {rows.some(r=>r.role==="待核对")&&<p>共用麦克风的发言可在面试结束后核对。</p>}
 </details></>
}
