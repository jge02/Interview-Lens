"use client";
import { useMemo, useState, useEffect, useRef } from "react";
import {
  Aperture,
  BriefcaseBusiness,
  ArrowRight,
  ChevronRight,
  CloudUpload,
  Check,
  ArrowLeft,
  FileText,
  LoaderCircle,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { Data, Job, Profile, roles, labels } from "../lib/domain";
import {questionKey} from "../lib/outline"
import { extract,candidateIdentity } from "../lib/resume";
import {Comparison} from "./rounds"
import {materialType,transcript} from "../lib/transcript"
import Interview from "./interview"
import {dimensions,status} from "../lib/planning"
import {kinds,Kind,classify,titleFrom} from "../lib/assistant"
import {jsonMaterial} from "../lib/json"
import {LayoutGrid,History,BookOpen,PenLine,ArrowUpRight} from "lucide-react"
type Box={data:Data;rev:number;ai:boolean;extra:string;msg:string}
type Doc={name:string;kind:Kind;body:string;who?:string;job?:string}
const blank={title:"",jd:""}
const nav=["工作台","历史记录","常用岗位","工作偏好"]
const icons=[LayoutGrid,History,BriefcaseBusiness,BookOpen]
const clean={docs:[] as Doc[],paste:"",name:"",nameCleared:false,title:"",role:"综合面试",focus:"",template:""}
export default function Home(){
 const [box,setBox]=useState<Box>(),ref=useRef<Box|undefined>(undefined)
 const [task,start]=useState(""),[toast,F]=useState(""),[error,E]=useState(""),[useAI,U]=useState(false)
 const [personal,setPersonal]=useState(false)
 const [verifying,setVerifying]=useState(false)
 const [keyMessage,setKeyMessage]=useState("")
 const keyInput=useRef<HTMLInputElement>(null)
 const keyStorage="lens-deepseek-session"
 async function verifyKey(){
   const field=keyInput.current
   const value=field?.value.trim()
   if(!field||!value||!/^[!-~]{12,256}$/.test(value)){
     setKeyMessage("请粘贴完整的 DeepSeek API Key。")
     return
   }
   setVerifying(true)
   setKeyMessage("")
   try{
     const response=await fetch("/api",{
       method:"POST",headers:{"Content-Type":"application/json","x-lens":"1","x-lens-key":value},
       body:JSON.stringify({op:"verifyKey",rev:ref.current?.rev})
     })
     const result=await response.json()
     if(!response.ok||!result.ok){setKeyMessage(result.error||"验证失败，请重试。");return}
     sessionStorage.setItem(keyStorage,value)
     field.value=""
     setPersonal(true)
     localStorage.removeItem("lens-local-only")
     U(true)
     setKeyMessage("验证成功，已启用个人密钥。")
   }catch{setKeyMessage("无法验证或保存密钥，请检查连接和浏览器设置。")}
   finally{setVerifying(false)}
 }
 function clearKey(){
   sessionStorage.removeItem(keyStorage)
   if(keyInput.current)keyInput.current.value=""
   setPersonal(false)
   U(!!ref.current?.ai&&localStorage.getItem("lens-local-only")!=="1")
   setKeyMessage(ref.current?.ai?"已恢复服务端密钥。":"已清除个人密钥，当前使用本地模式。")
 }
 const [savedJob,Y]=useState<Job>(blank),[view,V]=useState(0),[id,I]=useState(""),[index,K]=useState(0),[query,Q]=useState("")
 const [form,fill]=useState(clean),[loaded,ready]=useState(false),[standards,local]=useState(""),[example,exampleSet]=useState(""),[position,positionSet]=useState(""),[group,groupSet]=useState(dimensions[0])
 const [scope,filterHistory]=useState("全部"),[prefTab,choosePref]=useState(0)
 const [seconds,tick]=useState(0)
 const screen=useRef(0),[result,finish]=useState("")
 const update=(values:Partial<typeof clean>)=>fill(f=>({...f,...values}))
 useEffect(()=>{try{const d=sessionStorage.getItem("lens-intake");if(d)fill(JSON.parse(d))}catch{}ready(true)},[])
 useEffect(()=>{if(loaded)try{sessionStorage.setItem("lens-intake",JSON.stringify(form))}catch{F("浏览器草稿空间不足，请保留原文")}},[loaded,form])
 useEffect(()=>{if(!task)return;tick(0);const t=setInterval(()=>tick(n=>n+1),1000);return()=>clearInterval(t)},[task])
  type ImportState={raw:string;file?:string;result?:Job;collapsed?:boolean}
  const [imports,setImports]=useState<Record<string,ImportState>>({})
  function setImport(key:string,value:ImportState){
    setImports(old=>({...old,[key]:value}))
  }
  function selectJob(j:Job){Y(j);setImport("library",{raw:"",collapsed:!!j.title})}
  function jobHeading(title:string,value:Job,update:(j:Job)=>void,key:"prep"|"library"){
    const state=imports[key]||{raw:""}
    const {raw,file,result,collapsed}=state
    const busy=!!task
    async function uploadJob(f?:File){
      if(!f||busy)return
      if(raw.trim()&&!confirm("用文档正文替换当前粘贴的原文？"))return
      start("读取岗位文档")
      try{
        const {readResume}=await import("../lib/readers")
        const content=(await readResume(f,start)).trim()
        if(!content)throw Error("没有识别到文字，请粘贴岗位原文。")
        setImport(key,{raw:content,file:f.name})
      }catch(e){note(e instanceof Error?e.message.replaceAll("简历","岗位文档"):"读取失败，请粘贴岗位原文")}
      finally{start("")}
    }
    async function analyze(){
      if(busy||!raw.trim())return
      start("整理岗位信息")
      try{
        const response=await send("describe",{job:{title:"",jd:raw}})
        if(response)setImport(key,{raw,file,result:JSON.parse(response.extra)})
      }finally{start("")}
    }
    return <>
      <div className="jobHeading"><h2><BriefcaseBusiness/>{title}</h2>
        {collapsed&&<button className="btn smart" onClick={()=>setImport(key,{...state,collapsed:false})}><Sparkles/>导入岗位原文</button>}
      </div>
      {!collapsed&&<section className="jobImport">
        <h3><Sparkles/>{(box?.ai||personal)?"AI 智能填表":"导入岗位原文"}</h3>
        <p>整段粘贴或上传招聘文档，无需提前拆分字段。</p>
        {!result?<><textarea aria-label="岗位原文" value={raw} disabled={busy}
          onChange={e=>setImport(key,{raw:e.target.value})}
          onDragOver={e=>{if(e.dataTransfer.types.includes("Files"))e.preventDefault()}}
          onDrop={e=>{if(e.dataTransfer.files.length){e.preventDefault();uploadJob(e.dataTransfer.files[0])}}}
          placeholder="在这里粘贴整份 JD，或把文件拖到这里…"/>
        {file&&<p>{file} · {raw.length} 字</p>}
        {raw.length>30000&&<p role="alert">请精简到 30,000 字以内再分析。</p>}
        <div className="importActions">
          <label className="btn"><CloudUpload/>上传文档<input type="file" hidden disabled={busy} accept=".txt,.pdf,.docx,.png,.jpg,.jpeg,.webp" onChange={e=>{uploadJob(e.target.files?.[0]);e.target.value=""}}/></label>
          {(box?.ai||personal)?<button className="btn primary" disabled={busy||!raw.trim()||raw.length>30000} onClick={analyze}>
            {task==="整理岗位信息"?"整理中…":"AI 提取岗位信息"}</button>:
            <button className="btn" disabled={busy||!raw.trim()||raw.length>10000} onClick={()=>{update({...value,jd:raw});setImport(key,{...state,collapsed:true})}}>填入岗位要求</button>}
        </div>
        <small>PDF、DOCX、TXT、图片 · 最大 12 MB</small>
        <small>{(box?.ai||personal)?"点击提取后，DeepSeek 将根据原文整理岗位名称、岗位要求、考察重点和评估建议。":"未配置 AI，可导入正文后手动完善。"}</small>
        </>:<div className="suggestion">
          <h3>{result.title}</h3>{!!result.topics?.length&&<p>考察重点 · {result.topics.join(" / ")}</p>}<details open><summary>岗位要求</summary><p>{result.jd}</p></details><details><summary>评估建议</summary><p>{result.standard}</p></details>
          <div className="importActions"><button className="btn" onClick={()=>setImport(key,{raw,file})}>返回原文</button>
          <button className="btn primary" onClick={()=>{
            if((value.jd||value.standard)&&!confirm("将替换下方岗位名称、要求、考察重点和评估标准，保留固定必问。继续？"))return
            update({...result,required:value.required});setImport(key,{raw,file,collapsed:true});note("已填入岗位信息，可继续编辑")
          }}>确认填入表单</button></div>
        </div>}
      </section>}
      {!collapsed&&<button className="manualLink" disabled={busy} onClick={()=>setImport(key,{...state,collapsed:true})}>手动填写岗位信息 →</button>}
    </>
  }
  const picker = useRef<HTMLInputElement>(null),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const guard = useRef<null | (() => Promise<boolean>)>(null);
  function note(s: string) {
    F(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => F(""), 4800);
  }
  useEffect(() => {
    let live = true;
    fetch("/api")
      .then((r) => r.json())
      .then((b) => {
        if (!live) return;
        if (b.error) throw Error(b.error);
        ref.current = b;
        setBox(b);
        const activeKey=!!sessionStorage.getItem(keyStorage)
        setPersonal(activeKey)
        U((b.ai||activeKey) && localStorage.getItem("lens-local-only")!=="1");
      })
      .catch((e) => E(e.message));
    return () => {
      live = false;
    };
  }, []);
  const queue = useRef(Promise.resolve());
  function send(op: string, args: object = {}): Promise<Box | undefined> {
    if(classify("",JSON.stringify(args))==="本地标准"){
      note("检测到内部标准，已阻止提交。请在「工作偏好」中单独载入标准。")
      return Promise.resolve(undefined)
    }
    const post = async () => {
      try {
        const token=["describe","create","analyze"].includes(op)?sessionStorage.getItem(keyStorage):null
        const res = await fetch("/api", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-lens": "1", ...(token?{"x-lens-key":token}:{}) },
          body: JSON.stringify({ op, rev: ref.current?.rev, ...args }),
        });
        const b = await res.json();
        if (!res.ok) throw Error(b.error);
        ref.current = b;
        setBox(b);
        if (b.msg) note(b.msg);
        return b as Box;
      } catch (err) {
        note(err instanceof Error ? err.message : "连接失败");
        return undefined;
      }
    };
    const task = queue.current.then(post);
    queue.current = task.then(() => {});
    return task;
  }

 const aiReady=!!box?.ai||personal
 const data=box?.data
 const chosen=data?.jobs.find(j=>j.title===form.template)
 const entry=data?.apps.find(a=>a.id===id)
 const session=entry?.sessions?.[index]
 const blocked=!!task
 function go(v:number,key="",n=0){
   if(v===6&&blocked&&key!==id)return note("当前任务完成后可打开其他记录")
   if(key){I(key);K(n);finish("")}
   V(v);screen.current=v;Q("");filterHistory("全部");window.scrollTo(0,0)
 }
 function append(docs:Doc[],fromPaste=false){
   const safe=docs.filter(x=>x.kind!=="本地标准")
   const privateDocs=docs.filter(x=>x.kind==="本地标准")
   if(privateDocs.length){local(privateDocs.map(x=>x.body).join("\n"));note("已隔离标准文件，仅在本页评分时使用")}
   if(!safe.length){if(fromPaste)update({paste:""});return}
   const profile=extract(safe.find(x=>x.kind==="简历")?.body||"")
   const title=safe.map(x=>x.job).find(Boolean)||titleFrom(safe.find(x=>x.kind==="岗位")?.body||"")
   update({docs:[...form.docs,...safe],paste:fromPaste?"":form.paste,title:form.template||title||form.title||profile.title})
 }
 async function files(list:File[]){
   if(!list.length||task)return
   start("读取文档")
   const docs:Doc[]=[],failed:string[]=[]
   try{
     const {readResume}=await import("../lib/readers")
     for(const f of list){
       try{
         const raw=(await readResume(f,start)).trim();if(!raw)throw Error()
         const json=jsonMaterial(raw),body=json?json.body:raw,kind=classify(f.name,body)
         docs.push({name:f.name,body,who:json?.name,job:json?.title,kind:view===5&&kind==="待分类"?materialType(body):kind})
       }
       catch{failed.push(f.name)}
     }
     append(docs)
     if(failed.length)note("未能读取 "+failed.join("、")+"，请粘贴原文")
   }finally{start("")}
 }
 function pasted():Doc{
   const json=jsonMaterial(form.paste)
   if(json){
     const kind=classify("",json.body)
     return {name:"粘贴文本",body:json.body,who:json.name,job:json.title,kind:kind==="待分类"?(view===5?materialType(json.body):"简历"):kind}
   }
   const body=form.paste.trim(),kind=classify("",body)
   if(view===4&&["待分类","岗位","面试转录"].includes(kind)
     && !/面试官\s*[:：]|说话人\s*[A-Z一二三0-9]|岗位职责|任职要求/i.test(body)
     && /(?:个人简历|求职简历|教育背景|工作经历|项目经历|求职意向|应聘岗位|姓\s*名\s*[:：]|候选人\s*[:：].{1,12}[\n|｜]|(?:手机|邮箱|学历)\s*[:：])/.test(body))return {name:"粘贴文本",body,kind:"简历"}
   return {name:"粘贴文本",body,kind:kind==="待分类"?(view===5?materialType(body):"简历"):kind}
 }
 const detectedName=useMemo(()=>{
   const docs=form.paste.trim()?[...form.docs,pasted()]:form.docs
   const hints=[...new Set(docs.map(d=>d.who).filter(Boolean) as string[])]
   return hints.length===1?hints[0]:hints.length?"":candidateIdentity(docs)
 },[form.paste,form.docs,view])
 const displayName=form.name||(form.nameCleared?"":detectedName)
 let serial=(data?.apps.length||0)+1
 const anonymous=()=> "匿名候选人 "+String(serial).padStart(3,"0")
 const taken=new Set(data?.apps.map(a=>a.name))
 while(taken.has(anonymous()))serial++
 async function submit(){
   if(blocked||!data)return
   const direct=view===5
   const docs=form.paste.trim()?[...form.docs,pasted()]:form.docs
   if(docs.some(d=>d.kind==="本地标准"||classify(d.name,d.body)==="本地标准")){note("标准材料请在工作偏好中单独载入");return}
   if(docs.some(d=>d.kind==="待分类"))return note("请确认待分类材料类型")
   const get=(kind:Kind)=>docs.filter(x=>x.kind===kind).map(x=>x.body).join("\n").trim()
   if(docs.filter(x=>x.kind==="简历").length>1)return note("请每次只保留一位候选人的简历")
   const resume=get("简历"),record=get("面试转录"),memo=[get("AI 摘要")&&"【AI 摘要】\n"+get("AI 摘要"),get("会议笔记")&&"【会议笔记】\n"+get("会议笔记")].filter(Boolean).join("\n")
   const material=[record,memo].filter(Boolean).join("\n")
   if(direct&&record&&!memo&&!(aiReady&&useAI)&&!transcript(record).count)return note("本地模式无法区分发言人，未提取回答。")

   if(direct&&!record&&!memo)return note("请添加转录、AI 摘要或面试笔记")
   const template=data.jobs.find(x=>x.title===form.template)
   const jd=get("岗位")||template?.jd||""
   const profile=extract(resume)
   const title=form.title.trim()||docs.map(d=>d.job).find(Boolean)||titleFrom(jd)||profile.title||"未指定岗位"
   if(!direct&&!resume&&!jd&&title==="未指定岗位")return note("请提供简历或岗位信息")
   if(jd.length>10000||resume.length>60000||material.length>65000||get("历史评价").length>20000)return note("请精简材料，岗位限 1 万字、简历 6 万字、面试记录 6.5 万字、历史评价 2 万字")
   const name=displayName.trim()||anonymous()
   F("")
   start(direct?"整理面试材料":"生成速览与提纲")
   const created=await send("create",{task:true,profile:{...profile,name},resume,job:{...template,title,jd},interviewer:form.role,focus:form.focus,direct,initial:material,notes:!record,useAI,contextText:get("历史评价")})
   if(created){
     fill(clean)
     if(direct){
       start("提取证据并撰写反馈")
       await send("analyze",{id:created.extra,text:material,material,notes:!record,useAI})
     }
     if(screen.current===view){I(created.extra);K(0);V(6);screen.current=6;window.scrollTo(0,0)}
     else finish(created.extra)
   }
   start("")
 }
 async function work(op:string,args:object){
   if(op==="analyze")start("核对原文并撰写反馈")
   const b=await send(op,{...args,round:index})
   if(op==="analyze"){start("");if(screen.current!==6&&b)finish(id)}
   return b
 }
 if(!data||!box)return <div className="loading">{error||"连接面试工作台…"}</div>
 const records=data.apps.flatMap(a=>(a.sessions||[]).map((s,k)=>({a,s,k})).filter(({s})=>s.points.length||s.review?.text))
 const matches=records.filter(({a,s})=>(a.name+a.job.title).toLowerCase().includes(query.trim().toLowerCase())&&(scope==="全部"||scope===status(s)))
 const recent=<section className="recentTasks"><div className="line"><h2>{view===0?"最近使用":"历史记录"}</h2>{view===0?<button onClick={()=>go(1)}>查看全部 →</button>:<input aria-label="搜索" placeholder="姓名或岗位" value={query} onChange={e=>Q(e.target.value)}/>}</div>
 {view===1&&<div className="segBar">{["全部",...Array.from(new Set(records.map(r=>status(r.s))))].map(x=><button key={x} aria-pressed={scope===x} onClick={()=>filterHistory(x)}>{x} <small>{x==="全部"?records.length:records.filter(r=>status(r.s)===x).length}</small></button>)}</div>}
 <div className="card">{records.length>0&&!matches.length&&<p className="zero">未找到匹配记录</p>}{!records.length&&<p className="zero">完成准备或评价后，记录会出现在这里。</p>}
 {matches.slice(0,view===0?5:undefined).map(({a,s,k})=><button className="historyLine" key={a.id+k} onClick={()=>go(6,a.id,k)}>
 <strong>{a.name}</strong><span>{a.job.title}</span><small>{a.task?new Date(a.created!).toLocaleDateString("zh-CN"):"旧档案 · "+labels[k]}</small><b data-state={status(s)}>{status(s)}</b><ChevronRight/></button>)}</div></section>
 return <div className="studio">
 <aside className="studioNav"><button className="logo" onClick={()=>go(0)}><span><Aperture/></span>Interview Lens</button>
 <div className="navLinks">{nav.map((name,i)=>{const Icon=icons[i];return <button key={name} aria-current={(view===i||view>3&&i===0)?"page":undefined} onClick={()=>go(i)}><Icon/>{name}</button>})}</div>
 <button className="mode" onClick={()=>{choosePref(0);go(3)}}>{aiReady?"DeepSeek 已配置":"配置 DeepSeek"}</button></aside>
 <main className="studioMain">
 {task?<div className="activity" role="status"><LoaderCircle className="spin"/>{task} · {seconds} 秒　可切换栏目，请保留此页</div>:result&&<button className="activity" onClick={()=>go(6,result)}>任务完成 · 查看结果 →</button>}
 {view===0&&<div className="startPage"><div className="welcome"><h1>面试工作台</h1></div>
 <div className="launch">{["面试准备","面试评价"].map((x,i)=><button key={x} onClick={()=>go(4+i)}><span>{i?<PenLine/>:<Sparkles/>}</span><h2>{x}</h2><p>{i?"转录或笔记 → 评分与反馈":"候选人速览与面试问题"}</p><ArrowUpRight/></button>)}</div>
 {(form.docs.length>0||form.paste)&&<p className="activity">已保留导入草稿，选择上方入口继续。</p>}{recent}</div>}
 {view===1&&recent}
 {(view===4||view===5)&&<div className="intake"><button className="crumb" onClick={()=>go(0)}><ArrowLeft/>工作台</button>
 <h1>{view===4?"面试准备":"面试评价"}</h1><p>{view===4?"导入简历或岗位。已有面试反馈也可以一起放入。":"转录、AI 摘要和笔记可以一起放入。"}</p>
 <fieldset disabled={blocked}>
 <section className="card pad"><div className="entryPair"><div className="intakeDrop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();files(Array.from(e.dataTransfer.files))}}>
 <CloudUpload/><h2>拖入多份材料</h2><p>文本、字幕、JSON、PDF、DOCX、图片 · 每份最大 12 MB</p>
 <button className="btn" onClick={()=>picker.current?.click()}>选择多个文件</button><input ref={picker} hidden type="file" multiple accept=".txt,.srt,.vtt,.md,.csv,.tsv,.json,.pdf,.docx,.png,.jpg,.jpeg,.webp" onChange={e=>{files(Array.from(e.target.files||[]));e.target.value=""}}/></div>
 <textarea aria-label="粘贴材料" value={form.paste} onChange={e=>{
   const paste=e.target.value,next=jsonMaterial(paste)?.title||"",prev=jsonMaterial(form.paste)?.title||""
   update({paste,nameCleared:false,...(next&&(!form.title||form.title===prev)?{title:next,template:""}:{})})
 }} placeholder={view===4?"粘贴简历或 JSON，自动识别姓名和岗位。多份材料请分次添加。":"或粘贴一份材料（文本或 JSON），多份请分次添加。"}/></div>
 {form.paste.trim()&&<><button className="btn" onClick={()=>append([pasted()],true)}>{view===5?"添加材料":"添加为"+pasted().kind} ＋</button>
</>}
 {form.docs.map((doc,n)=><div className="docItem" key={n}><div><FileText/><strong>{doc.name}</strong>{view===5?<span data-kind={doc.kind}>{doc.kind}</span>:<select data-kind={doc.kind} aria-label="材料类型" value={doc.kind} onChange={e=>update({docs:form.docs.map((d,i)=>i===n?{...d,kind:e.target.value as Kind}:d)})}>{kinds.filter(x=>x!=="本地标准").map(x=><option key={x}>{x}</option>)}</select>}<button aria-label="移除材料" onClick={()=>update({docs:form.docs.filter((_,i)=>i!==n)})}><X/></button></div><details><summary>检查原文 · {doc.body.length} 字</summary><textarea value={doc.body} onChange={e=>update({docs:form.docs.map((d,i)=>n===i?{...d,body:e.target.value}:d)})}/></details></div>)}
 <div className="fields"><label>姓名或编号<input value={displayName} maxLength={150} placeholder={form.paste.trim()||form.docs.length?"留空使用"+anonymous():"自动识别或匿名"} onChange={e=>update({name:e.target.value,nameCleared:!e.target.value})}/></label>
 <label>岗位名称<input maxLength={150} value={form.title} onChange={e=>update({title:e.target.value,template:""})} placeholder="自动识别或输入"/></label>
 {data.jobs.length>0&&<label>常用岗位<select value={form.template} onChange={e=>update({template:e.target.value,title:e.target.value})}><option value="">不使用模板</option>{data.jobs.map(j=><option key={j.title}>{j.title}</option>)}</select></label>}
 </div>{chosen&&((chosen.required?.length||0)+(chosen.topics?.length||0)>0)&&<details className="focusSetup"><summary>岗位配置　<span>{chosen.topics?.length||0} 个重点 · {chosen.required?.length||0} 道固定必问</span></summary>
 <p>{chosen.topics?.join(" · ")}</p>{chosen.required?.map((q,i)=><p key={i}>{i+1}. {q.ask}</p>)}</details>}
 {view===4&&<details className="focusSetup"><summary>面试设置　<span>{form.role}{form.focus?" · "+form.focus:""}</span></summary><div className="fields"><label>面试视角<select value={form.role} onChange={e=>update({role:e.target.value})}>{["综合面试",...roles].map(r=><option key={r}>{r}</option>)}</select></label><label>本次补充重点<input placeholder="可选，例如项目独立性" value={form.focus} maxLength={400} onChange={e=>update({focus:e.target.value})}/></label></div></details>}
 <small>{useAI?"生成时将材料文本发送给 DeepSeek"+(view===5?"，自动识别发言人。":"。"):"本地模式 · 仅使用明确标注的发言和笔记"}</small>
 <p className="hint">请先脱敏。内部标准仅在「工作偏好」中载入。</p>
 <div className="buttons"><button className="btn" onClick={()=>{if(confirm("清空本次输入？"))fill(clean)}}>清空</button><button className="btn primary" onClick={submit}>{view===4?"生成速览与提纲":"生成面试评价"}<ArrowRight/></button></div>
 </section></fieldset></div>}
        {view === 2 && (
          <>
            <div className="heading">
              <div>
                <h1>岗位库</h1>
                <p>设置考察重点和每次面试都要问的问题。</p>
              </div><button className="btn" disabled={!!task} onClick={()=>selectJob(blank)}><Plus/>新增岗位</button>
            </div>
            <div className="cols jobDesk">
              <div className="card pad">
                <h2>已保存岗位 · {data.jobs.length}</h2>
                {!data.jobs.length && <p className="zero">还没有保存岗位。</p>}
                {data.jobs.map((j) => (
                  <button key={j.title} className="list" aria-pressed={savedJob.title===j.title} disabled={!!task} onClick={() => selectJob(j)}>
                    {j.title}
                    <ChevronRight />
                  </button>
                ))}
              </div>
              <div className="card pad">
                {jobHeading(data.jobs.some(j=>j.title===savedJob.title)?"编辑岗位":"新建岗位",savedJob,Y,"library")}
                {imports.library?.collapsed&&<><JobForm value={savedJob} update={Y}/>
                <button
                  disabled={!!task||!savedJob.title.trim()||!!savedJob.required?.some(q=>!questionKey(q.ask))||duplicates(savedJob)||(savedJob.topics?.length||0)>20||savedJob.topics?.some(t=>t.length>40)}
                  className="btn primary"
                  onClick={async () => {
                    if (await send("job", { job: savedJob })) {
                      selectJob(blank);
                      note("岗位已保存");
                    }
                  }}
                >
                  {data.jobs.some(j=>j.title===savedJob.title)?"更新岗位":"加入岗位库"}
                </button></>}
              </div>
            </div>
          </>
        )}

 {view===3&&<div className="prefs"><h1>工作偏好</h1>
 <div className="segBar">{["常规设置","匿名案例"].map((d,i)=><button key={d} aria-pressed={prefTab===i} onClick={()=>choosePref(i)}>{d}</button>)}</div>
 {prefTab===0&&<section className="card pad keyConfig">
   <h2>DeepSeek API Key</h2>
   <p>{personal?"使用个人密钥":box.ai?"使用服务端密钥，可填入个人密钥覆盖":"填入密钥即可启用 AI 出题和面试分析"} · 个人密钥仅保存在当前标签页，关闭后需重新填写。</p>
   <div className="keyFields">
     <input ref={keyInput} type="password" autoComplete="off" disabled={verifying||blocked} aria-label="DeepSeek API Key" placeholder={personal?"输入新密钥以更换":"粘贴 API Key"} onKeyDown={e=>{if(e.key==="Enter")void verifyKey()}}/>
     <button className="btn primary" disabled={verifying||blocked} onClick={verifyKey}>{verifying?"验证中…":"验证并启用"}</button>
     {personal&&<button className="btn" disabled={verifying||blocked} onClick={clearKey}>清除</button>}
   </div>
   {keyMessage&&<p role="status">{keyMessage}</p>}
 </section>}
 {prefTab===0&&aiReady&&<label className="inline"><input type="checkbox" checked={useAI} onChange={e=>{localStorage.setItem("lens-local-only",e.target.checked?"0":"1");U(e.target.checked)}}/>使用 DeepSeek 出题和分析面试材料（此浏览器）</label>}
 <section hidden={prefTab!==0} className="card pad"><h2>我的工作方式</h2>
 <label>反馈长度<select value={data.style||"简洁"} onChange={e=>send("preference",{style:e.target.value})}><option>简洁</option><option>详实</option></select></label>
 <label className="standardPicker">本地评价标准 · 仅本页会话<span className="btn">{standards?"更换标准":"选择 TXT"}</span><input className="sr-only" type="file" accept=".txt" onChange={async e=>{const file=e.target.files?.[0];if(file)local(await file.text());e.target.value=""}}/></label>
 {standards&&<button className="btn" onClick={()=>local("")}>移除已载入标准</button>}
 <p>在评分区匹配标准条目。标准原文不上传，不自动换算分数。</p></section>
 <section hidden={prefTab!==1} className="card pad"><h2>已审核的匿名行为案例</h2><p>请只添加已脱敏并获准使用的示例。案例仅在相同岗位评分时供参考。</p>
 <div className="fields"><label>岗位<input value={position} onChange={e=>positionSet(e.target.value)}/></label><label>维度<select value={group} onChange={e=>groupSet(e.target.value)}>{dimensions.map(d=><option key={d}>{d}</option>)}</select></label></div>
 <textarea value={example} maxLength={600} placeholder="场景、可观察的行为和结果" onChange={e=>exampleSet(e.target.value)}/>
 <button className="btn" disabled={!example.trim()||!position.trim()} onClick={async()=>{if(await send("example",{role:position,dimension:group,content:example}))exampleSet("")}}>确认已审核并保存</button>
 {data.examples?.map(x=><div key={x.id} className="memoryRow"><p>{x.role} · {x.dimension}　{x.content}</p><button onClick={()=>send("example",{remove:true,id:x.id})}>移除</button></div>)}</section></div>}
 {entry&&session&&<div hidden={view!==6} className="roundDesk single">
 <div className="line taskTitle"><div><button className="crumb" onClick={()=>go(0)}><ArrowLeft/>工作台</button><h1>{entry.name} <span>{entry.job.title}</span></h1></div>
 <button className="btn" onClick={()=>{if((form.docs.length||form.paste)&&!confirm("替换当前导入草稿？"))return;fill({...clean,template:data.jobs.some(j=>j.title===entry.job.title)?entry.job.title:"",title:entry.job.title,name:entry.name,docs:([{kind:"简历",name:"简历",body:entry.resume},{kind:"岗位",name:"岗位",body:entry.job.jd},{kind:"历史评价",name:"历史反馈",body:entry.contextText||""}] as Doc[]).filter(d=>d.body)});go(4)}}>复用材料</button></div>
 <details className="taskInfo"><summary>查看简历、岗位与历史材料</summary>{entry.resume&&<details><summary>简历</summary><p>{entry.resume}</p></details>}{(entry.job.jd||entry.job.standard)&&<details><summary>岗位要求与标准</summary><p>{entry.job.jd}</p><p>{entry.job.standard}</p></details>}
 {(entry.contextText||session.imported)&&<details><summary>历史反馈与分歧</summary><Comparison sessions={[{...session,imported:entry.contextText||session.imported}]} index={0}/></details>}</details>
 <Interview key={id+":"+index} app={{...entry,current:index,job:{...(session.job||entry.job),points:session.points},review:session.review,mode:session.mode}} ai={aiReady} initialAI={useAI} standards={standards} examples={data.examples?.filter(e=>e.role===entry.job.title)} style={data.style} guard={guard} active={view===6} locked={blocked} send={work} back={()=>go(0)} revise={()=>go(4)} returnTo={0} returned={()=>{}}/>
 </div>}
 </main>
 {toast&&<div role="status" className="toast">{toast}<button onClick={()=>F("")}><X/></button></div>}
 </div>
}
function duplicates(job:Job){
 const keys=(job.required||[]).map(q=>questionKey(q.ask)).filter(Boolean)
 return new Set(keys).size<keys.length
}
function JobForm({value,update}:{value:Job;update:(x:Job)=>void}) {
  const topics=value.topics||[], required=value.required||[]
  const [topicInput,setTopicInput]=useState<string|null>(null)
  function tags(text:string){
    update({...value,topics:Array.from(new Set(text.split(/[，,、；;\n]/).map(t=>t.trim()).filter(Boolean)))})
  }
  return (
    <>
      <label>
        岗位名称<sup>*</sup>
        <input
          placeholder="请输入面试岗位"
          maxLength={150}
          value={value.title}
          onChange={(e) => update({ ...value, title: e.target.value })}
        />
      </label>
      <label>
        岗位要求
        <textarea
          value={value.jd}
          maxLength={10000}
          onChange={(e) => update({ ...value, jd: e.target.value })}
          placeholder="粘贴岗位职责、所需能力或本轮关注点…"
        />
      </label>
      <label>考察重点
        <input value={topicInput??topics.join("，")} placeholder="例如 Java，接口设计，跨团队协作" onChange={e=>{setTopicInput(e.target.value);tags(e.target.value)}} onBlur={()=>setTopicInput(null)}/>
      </label>
      {(topics.length>20||topics.some(t=>t.length>40))&&<small>最多 20 项，每项不超过 40 字</small>}
      <div className="mustList">
        <div className="line"><strong>固定必问</strong><button className="btn" disabled={required.length>=30} onClick={()=>update({...value,required:[...required,{ask:"",group:"专业能力"}]})}><Plus/>添加问题</button></div>
        {!required.length&&<small>选填。为这个岗位保留每次面试都要问的原题。</small>}
        {required.map((q,i)=><div className="mustRow" key={i}>
          <select aria-label={"问题分类 "+(i+1)} value={q.group} onChange={e=>update({...value,required:required.map((r,k)=>i===k?{...r,group:e.target.value}:r)})}>{dimensions.map(d=><option key={d}>{d}</option>)}</select>
          <input aria-label={"固定必问 "+(i+1)} value={q.ask} maxLength={300} placeholder="例如，你在哪些项目里使用过 Java？" onChange={e=>update({...value,required:required.map((r,k)=>i===k?{...r,ask:e.target.value}:r)})}/>
          <button aria-label={"移除问题 "+(i+1)} onClick={()=>update({...value,required:required.filter((_,k)=>i!==k)})}><X size={16}/></button>
        </div>)}
        {duplicates(value)&&<small role="alert">有重复问题，请合并后再保存。</small>}
        {required.length>=6&&<small>将保留全部固定必问，不再补充定制问题。</small>}
      </div>
      <label>
        岗位评估标准
        <textarea
          value={value.standard || ""}
          maxLength={3000}
          onChange={(e) => update({ ...value, standard: e.target.value })}
          placeholder="例如：能够说明个人职责、评估方法与实际结果。可随岗位保存复用。"
        />
      </label>
    </>
  );
}
