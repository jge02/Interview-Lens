"use client";
import {Crystal} from "./shared/Crystal"
import {professional,targets,splitNames} from "../lib/preparation/axes"
import StandardsEditor from "./settings/standardsEditor"
import {defaults,validate,axisFor,type Standards} from "../lib/preparation/standards"
import {KeyStatus,RemoveKey,useReceipt} from "./settings/keyStatus"
import "./settings/preferences.css"
import {MotionContext,motionModes,useIndicator,useMotion} from "./shared/motion"
import {useMailbox,MailSettings,PendingMail,matchInvitation,type Invitation} from "./settings/mail"
import SpeechSettings from "./settings/speechSettings"
import {recoverAccess} from "../lib/live/cloudSpeech"
import {Transfer} from "./settings/desktop"
import { useMemo, useState, useEffect, useRef } from "react";
import {
  Aperture,
  BriefcaseBusiness,
  ArrowRight,
  ChevronRight,
  CloudUpload,
  ArrowLeft,
  FileText,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { Data, Job, roles, labels } from "../lib/domain";
import {questionKey} from "../lib/preparation/outline"
import { extract,candidateIdentity } from "../lib/materials/resume";
import {Comparison} from "./interview/rounds"
import {importRecord} from "../lib/materials/records"
import {materialType} from "../lib/materials/transcript"
import Interview from "./interview/interview"
import {dimensions} from "../lib/preparation/planning"
import {taskKey,useAnalyses} from "./review/analysisTasks"
import {kinds,Kind,classify,titleFrom} from "../lib/providers/assistant"
import {jsonMaterial} from "../lib/materials/json"
import {LayoutGrid,History,BookOpen,PenLine,ArrowUpRight} from "lucide-react"
type Box={localAxes?:string[];data:Data;rev:number;ai:boolean;extra:string;msg:string}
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
 const [rememberKey,remember]=useState(false)
 const keyStorage="lens-deepseek-session"
 const [changing,changeKey]=useState(false),[stored,storeKey]=useState(false)
 const {last,record}=useReceipt("deepseek",stored||!personal)
 async function verifyKey(test=false){
   const field=keyInput.current
   const value=test?sessionStorage.getItem(keyStorage)||"":field?.value.trim()||""
   if(!test&&(!field||!value||!/^[!-~]{12,256}$/.test(value))){
     setKeyMessage("请粘贴完整的 DeepSeek API Key。")
     return
   }
   setVerifying(true)
   setKeyMessage("")
   try{
     const response=await fetch("/api",{
       method:"POST",headers:{"Content-Type":"application/json","x-lens":"1",...(value?{"x-lens-key":value}:{})},
       body:JSON.stringify({op:"verifyKey",rev:ref.current?.rev})
     })
     const result=await response.json()
     if(!response.ok||!result.ok){if(test)record(false);setKeyMessage(result.error||"验证失败，请重试。");return}
     if(test){record(true);setKeyMessage("当前密钥验证成功。");return}
     if(window.lensDesktop&&!(await window.lensDesktop.saveKey(rememberKey?value:""))){setKeyMessage("Windows 加密存储不可用，请取消记住密钥后重试。");return}
     sessionStorage.setItem(keyStorage,value)
     if(field)field.value=""
     record(true,rememberKey&&!!window.lensDesktop);storeKey(rememberKey&&!!window.lensDesktop);changeKey(false)
     setPersonal(true)
     localStorage.removeItem("lens-local-only")
     U(true)
     setKeyMessage("验证成功，已启用个人密钥。")
   }catch{if(test)record(false);setKeyMessage("无法验证或保存密钥，请检查连接和本机设置。")}
   finally{setVerifying(false)}
 }
 async function clearKey(){
   if(window.lensDesktop&&!await window.lensDesktop.saveKey("").catch(()=>false))return setKeyMessage("清除失败，请重试。")
   remember(false);storeKey(false);record();changeKey(false)
   sessionStorage.removeItem(keyStorage)
   if(keyInput.current)keyInput.current.value=""
   setPersonal(false)
   U(!!ref.current?.ai&&localStorage.getItem("lens-local-only")!=="1")
   setKeyMessage(ref.current?.ai?"已恢复服务端密钥。":"已清除个人密钥，当前使用本地模式。")
 }
 const [savedJob,Y]=useState<Job>(blank),[view,V]=useState(0),[id,I]=useState(""),[index,K]=useState(0),[query,Q]=useState("")
 const motion=useMotion(),navRef=useIndicator(view)
 const mail=useMailbox()
 const [invite,setInvite]=useState<Invitation>()
 const [manual,setManual]=useState(clean)
 const [mailForm,setMailForm]=useState(clean)
 const form=invite?mailForm:manual,fill=invite?setMailForm:setManual
 const [loaded,ready]=useState(false),[standards,local]=useState("")
 const [templateRules,setRules]=useState<Standards>()
 const [common,setCommon]=useState<string[]>([])
 useEffect(()=>{try{
   setCommon(JSON.parse(localStorage.getItem("lens-common-v1")||"[]"))
   const rules=JSON.parse(localStorage.getItem("lens-standards-v1")||"null")
   if(rules&&!validate(rules))setRules(rules)
  }catch{}},[])
 const [scope,filterHistory]=useState("全部"),[prefTab,choosePref]=useState(0)
 const [seconds,tick]=useState(0)
 const screen=useRef(0),[result,finish]=useState("")
 const update=(values:Partial<typeof clean>)=>fill(f=>({...f,...values}))
 useEffect(()=>{try{const d=sessionStorage.getItem("lens-intake");if(d)setManual(JSON.parse(d))}catch{}ready(true)},[])
 useEffect(()=>{if(loaded)try{sessionStorage.setItem("lens-intake",JSON.stringify(manual))}catch{F("本机草稿空间不足，请保留原文")}},[loaded,manual])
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
        const {readResume}=await import("../lib/materials/readers")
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
    Promise.all([Promise.resolve(window.lensDesktop?.restoreKey()).catch(()=>""),recoverAccess().catch(()=>{})]).then(([key])=>{
      if(key&&live){sessionStorage.setItem(keyStorage,key);remember(true);storeKey(true)}
      return fetch("/api")
    })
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

 const analyses=useAnalyses(send,view===6?taskKey(id,index):"",(candidate,n)=>go(6,candidate,n))
 const labelsLocal=box?.localAxes||[]
 const rules=templateRules||defaults(labelsLocal,common[0])
 const aiReady=!!box?.ai||personal
 const data=box?.data
 const handled=data?.apps.map(a=>a.invitationId).filter(Boolean)||[]
 const pending={...mail,status:{...mail.status,items:mail.status.items.filter(i=>!handled.includes(i.id))}}
 function openInvitation(item:Invitation){
  if(!data||blocked)return
  const docs:Doc[]=item.resume?[{name:item.file||"邮件简历",kind:"简历",body:item.resume}]:[]
  go(4)
  setInvite(item)
  setMailForm({...clean,...matchInvitation(item,data.jobs),docs})
 }
 const chosen=data?.jobs.find(j=>j.title===form.template)
 const entry=data?.apps.find(a=>a.id===id)
 const session=entry?.sessions?.[index]
 const blocked=!!task
 function go(v:number,key="",n=0){
   if(document.querySelector('.liveLens[data-capturing="true"]'))return note("请先结束实时面试并等待转写完成")
   if(v===6&&blocked&&key!==id)return note("当前任务完成后可打开其他记录")
   if(key){I(key);K(n);finish("")}
   if(invite){setInvite(undefined);setMailForm(clean)}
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
     const {readResume}=await import("../lib/materials/readers")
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
   const resume=get("简历")
   const records=docs.filter(d=>["面试转录","AI 摘要","会议笔记"].includes(d.kind)&&d.body.trim())
     .map(d=>importRecord(d.name==="粘贴文本"?d.kind:d.name,d.body.trim(),d.kind))
   if(direct&&!records.length)return note("请添加转录、AI 摘要或面试笔记")
   const template=data.jobs.find(x=>x.title===form.template)
   const jd=get("岗位")||template?.jd||""
   const profile=extract(resume)
   const title=form.title.trim()||docs.map(d=>d.job).find(Boolean)||titleFrom(jd)||profile.title||"未指定岗位"
   if(!direct&&!resume&&!jd&&title==="未指定岗位")return note("请提供简历或岗位信息")
   if(jd.length>10000||resume.length>60000||records.some(r=>r.body.length>65000)||get("历史评价").length>20000)return note("请精简材料，岗位限 1 万字、简历 6 万字、单份记录 6.5 万字、历史评价 2 万字")
   const name=displayName.trim()||anonymous()
   F("")
   start(direct?"整理面试材料":"生成速览与提纲")
   const created=await send("create",{task:true,invitationId:invite?.id,templateStandards:templateRules,profile:{...profile,name},resume,job:{...template,title,jd,criteria:[template?.criteria?.[0]||rules[0].map(x=>x.name).join("，")]},interviewer:form.role,focus:form.focus,direct,records,useAI,contextText:get("历史评价")})
   if(created){
     if(invite){
      void mail.refresh("remove",{id:invite.id})
      setInvite(undefined)
     }
     fill(clean)
     if(screen.current===view){I(created.extra);K(0);V(6);screen.current=6;window.scrollTo(0,0)}
     else finish(created.extra)
   }
   start("")
 }
 async function work(op:string,args:object){
   if(op==="analyze")return analyses.launch({...args,id,round:index})
   return send(op,{...args,round:index})
 }
 if(!data||!box)return <div className="loading">{error||"连接面试工作台…"}</div>
 const records=data.apps.flatMap(a=>(a.sessions||[]).map((s,k)=>({a,s,k})).filter(({s})=>s.points.length||s.review?.text))
 const states:string[]=records.map(r=>analyses.label(r.a.id,r.k,r.s))
 const filter=states.includes(scope)?scope:"全部"
 const matches=records.filter(({a,s,k})=>(a.name+a.job.title).toLowerCase().includes(query.trim().toLowerCase())&&(filter==="全部"||filter===analyses.label(a.id,k,s)))
 const recent=<section className="recentTasks"><div className="line"><h2>{view===0?"最近使用":"历史记录"}</h2>{view===0?<button onClick={()=>go(1)}>查看全部 →</button>:<input aria-label="搜索" placeholder="姓名或岗位" value={query} onChange={e=>Q(e.target.value)}/>}</div>
 {view===1&&<div className="segBar">{["全部",...Array.from(new Set(states))].map(x=><button key={x} aria-pressed={filter===x} onClick={()=>filterHistory(x)}>{x} <small>{x==="全部"?records.length:states.filter(state=>state===x).length}</small></button>)}</div>}
 <div className="card">{records.length>0&&!matches.length&&<p className="zero">未找到匹配记录</p>}{!records.length&&<p className="zero">完成准备或评价后，记录会出现在这里。</p>}
 {matches.slice(0,view===0?5:undefined).map(({a,s,k})=><button className="historyLine" key={a.id+k} onClick={()=>go(6,a.id,k)}>
 <strong>{a.name}</strong><span>{a.job.title}</span><small>{a.task?new Date(a.created!).toLocaleDateString("zh-CN"):"旧档案 · "+labels[k]}</small>{analyses.badge(a.id,k,s)}<ChevronRight/></button>)}</div></section>
 return <MotionContext.Provider value={motion.effective}><div className="studio" data-motion={motion.effective}>
 <aside className="studioNav"><button className="logo" onClick={()=>go(0)}><span><Aperture aria-hidden="true"/></span>Interview Lens</button>
 <div ref={navRef} className="navLinks">{nav.map((name,i)=>{const Icon=icons[i];return <button key={name} aria-current={(view===i||view>3&&i===0)?"page":undefined} onClick={()=>go(i)}><Icon/>{name}{i===1&&analyses.indicator}</button>})}</div>
 <button className="mode" onClick={()=>{choosePref(2);go(3)}}>模型与密钥</button></aside>
 <main className="studioMain">
 {task?<div className="activity" role="status"><Crystal place="status" mood="thinking"/>{task} · {seconds} 秒　可切换栏目，请保留此页</div>:result&&<button className="activity" onClick={()=>go(6,result)}><Crystal place="status" mood="done"/>任务完成 · 查看结果 →</button>}
 {view===0&&<div className="startPage"><div className="welcome"><h1>面试工作台</h1><Crystal place="home" invitations={pending.status.items.length} mood={task?"thinking":analyses.mood}/></div>
 <div className="launch">{["开始新面试","分析已有面试"].map((x,i)=><button key={x} onClick={()=>go(4+i)}><span>{i?<PenLine/>:<Sparkles/>}</span><h2>{x}</h2><p>{i?"导入转录或 AI 总结":"简历、出题、实时面试"}</p><ArrowUpRight/></button>)}</div>
 <PendingMail mail={pending} jobs={data.jobs} open={openInvitation} disabled={blocked}/>
 {(form.docs.length>0||form.paste)&&<p className="activity">已保留导入草稿，选择上方入口继续。</p>}{recent}</div>}
 {view===1&&recent}
 {(view===4||view===5)&&<div className="intake"><button className="crumb" onClick={()=>go(0)}><ArrowLeft/>工作台</button>
 <h1>{invite?"确认面试邀请":view===4?"开始新面试":"分析已有面试"}</h1>
 {invite&&<div className="mailSource"><div><strong>{invite.subject}</strong>
 <small>{[invite.from,invite.when,invite.round].filter(Boolean).join(" · ")}</small>
 {invite.issue&&<small>{invite.issue}</small>}
 <small>请核对简历与岗位。{useAI?"确认后将简历和岗位资料发给 DeepSeek。":"确认后使用本地规则生成提纲。"}邮件正文和链接不参与出题。</small></div>
 {invite.link&&<button onClick={()=>navigator.clipboard.writeText(invite.link).then(()=>note("已复制会议链接"),()=>note("复制失败，请从原邮件获取"))}>复制会议链接</button>}</div>}<p>{view===4?"导入简历或岗位。已有面试反馈也可以一起放入。":"可导入多份转录、AI 摘要或笔记，确认后选择一份分析。"}</p>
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
 <div className="buttons"><button className="btn" onClick={()=>{if(confirm("清空本次输入？"))fill(clean)}}>清空</button><button className="btn primary" onClick={submit}>{invite?"确认并生成面试提纲":view===4?"生成速览与提纲":"确认面试记录"}<ArrowRight/></button></div>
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
                {imports.library?.collapsed&&<><JobForm rules={rules} labels={box?.localAxes} value={savedJob} update={Y}/>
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
 <div className="segBar">{["常规设置","考察标准","模型与密钥","邮箱同步"].map((d,i)=><button key={d} aria-pressed={prefTab===i} onClick={()=>choosePref(i)}>{d}</button>)}</div>
 {prefTab===3&&<MailSettings mail={mail}/>}
 {prefTab===1&&<StandardsEditor value={rules} labels={labelsLocal} ai={useAI} jobs={()=>go(2)} save={v=>{
  localStorage.setItem("lens-standards-v1",JSON.stringify(v));setRules(v)
  const common=[v[0].map(x=>x.name).join("，")];setCommon(common);localStorage.setItem("lens-common-v1",JSON.stringify(common))
 }}/>}
 {prefTab===2&&<section className="card pad keyConfig">
   <KeyStatus title="提问与分析 · DeepSeek" token={personal?sessionStorage.getItem(keyStorage)||"":""} enabled={useAI} server={box.ai} stored={stored} last={last}/>
    {prefTab===2&&aiReady&&<label className="inline"><input type="checkbox" checked={useAI} onChange={e=>{localStorage.setItem("lens-local-only",e.target.checked?"0":"1");U(e.target.checked)}}/>使用 DeepSeek 出题、智能追问、Chat 和深度分析</label>}

   {aiReady&&!changing?<div className="configActions">
    <button className="btn" disabled={verifying||blocked} onClick={()=>verifyKey(true)}>{verifying?"验证中…":"测试连接"}</button>
    <button className="btn" disabled={verifying||blocked} onClick={()=>{remember(stored);changeKey(true);setKeyMessage("")}}>{personal?"更换密钥":"使用个人密钥"}</button>
    {personal&&<RemoveKey name=" DeepSeek " disabled={verifying||blocked} clear={clearKey}/>}
   </div>:<div className="configInset">
   <div className="keyFields">
    <input ref={keyInput} type="password" autoComplete="off" disabled={verifying||blocked} aria-label="DeepSeek API Key" placeholder="粘贴 DeepSeek API Key" onKeyDown={e=>{if(e.key==="Enter")void verifyKey()}}/>
    <button className="btn primary" disabled={verifying||blocked} onClick={()=>verifyKey()}>{verifying?"验证中…":"验证并启用"}</button>
    {aiReady&&<button className="btn" disabled={verifying} onClick={()=>{changeKey(false);setKeyMessage("")}}>取消</button>}
   </div>
   {window.lensDesktop&&<label className="inline"><input type="checkbox" disabled={verifying} checked={rememberKey} onChange={e=>remember(e.target.checked)}/>验证成功后在本机加密保存</label>}
   </div>}
   {keyMessage&&<p role="status">{keyMessage}</p>}
   <p>启用后会按需发送简历、岗位、考点简称和面试内容。内部标准原文仅在本机查看。</p>
 </section>}
 {prefTab===0&&<Transfer/>}
 {prefTab===2&&<SpeechSettings/>}
 <section hidden={prefTab!==0} className="card pad"><h2>我的工作方式</h2>
 <div className="motionSettings">
  <b>界面动效</b>
  <div className="segBar" role="group" aria-label="界面动效">{(Object.keys(motionModes) as Array<keyof typeof motionModes>).map(m=><button key={m} aria-pressed={motion.mode===m} onClick={()=>motion.choose(m)}>{motionModes[m]}</button>)}</div>
  <p>{motion.reduce?"系统已开启减少动态效果，当前暂停动效。":motion.mode==="standard"?"水晶精灵、导航滑动、切题过渡和录音音量指示。":motion.mode==="light"?"仅保留短暂淡入和颜色变化。":"关闭界面动画，保留文字和状态提示。"}</p>
 </div>
 <label>反馈长度<select value={data.style||"简洁"} onChange={e=>send("preference",{style:e.target.value})}><option>简洁</option><option>详实</option></select></label>
 <label className="standardPicker">本地评价标准 · 仅本页会话<span className="btn">{standards?"更换标准":"选择 TXT"}</span><input className="sr-only" type="file" accept=".txt" onChange={async e=>{const file=e.target.files?.[0];if(file)local(await file.text());e.target.value=""}}/></label>
 {standards&&<button className="btn" onClick={()=>local("")}>移除已载入标准</button>}
 <p>在评分区匹配标准条目。标准原文不上传，不自动换算分数。</p></section>
 </div>}
 {entry&&session&&<div hidden={view!==6} className="roundDesk single">
 <div className="line taskTitle"><div><button className="crumb" onClick={()=>go(0)}><ArrowLeft/>工作台</button><h1>{entry.name} <span>{entry.job.title}</span></h1></div>{analyses.inline}
</div>
 <details className="taskInfo"><summary>查看简历、岗位与历史材料</summary>{entry.resume&&<details><summary>简历</summary><p>{entry.resume}</p></details>}{(entry.job.jd||entry.job.standard)&&<details><summary>岗位要求与标准</summary><p>{entry.job.jd}</p><p>{entry.job.standard}</p></details>}
 {(entry.contextText||session.imported)&&<details><summary>历史反馈与分歧</summary><Comparison sessions={[{...session,imported:entry.contextText||session.imported}]} index={0}/></details>}</details>
 {analyses.panel(taskKey(id,index),session,()=>go(0))??<Interview key={id+":"+index} app={{...entry,current:index,job:{...(session.job||entry.job),points:session.points},review:session.review,mode:session.mode}} ai={aiReady} initialAI={useAI} standards={[standards,session.localStandards].filter(Boolean).join("\n")} style={data.style} guard={guard} active={view===6} locked={blocked} send={work} returnTo={0} returned={()=>{}}/>}
 </div>}
 </main>
 {analyses.alert(data)}
 {toast&&<div role="status" className="toast" key={toast}>{toast}<button onClick={()=>F("")}><X/></button></div>}
 </div></MotionContext.Provider>
}
function duplicates(job:Job){
 const keys=(job.required||[]).map(q=>questionKey(q.ask)).filter(Boolean)
 return new Set(keys).size<keys.length
}
function JobForm({value,update,labels,rules}:{rules:Standards;labels?:string[];value:Job;update:(x:Job)=>void}) {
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
      <Criteria values={value.criteria||[]} change={criteria=>update({...value,criteria})}/>
      <small>保存后同岗位共用 · {professional(value).join(" / ")}</small>
      <div className="mustList">
        <div className="line"><strong>固定必问</strong><button className="btn" disabled={required.length>=30} onClick={()=>update({...value,required:[...required,{ask:"",group:"专业能力"}]})}><Plus/>添加问题</button></div>
        {!required.length&&<small>选填。可指定考察点，固定必问优先保留。</small>}
        {required.map((q,i)=><div className="mustRow" key={i}>
          <select aria-label={"问题分类 "+(i+1)} value={JSON.stringify([q.group,q.axis||""])} onChange={e=>{
            const [group,axis]=JSON.parse(e.target.value)
            update({...value,required:required.map((r,k)=>i===k?{...r,group,axis}:r)})
          }}>{dimensions.map((d,g)=><optgroup key={d} label={d}>
            <option value={JSON.stringify([d,""])}>{d} · 自动匹配</option>
            {(g?rules[g].map(x=>axisFor(x.name,g,labels)):splitNames(targets(value)[g])).map((t,k)=><option key={t} value={JSON.stringify([d,t])}>{d} · {g?rules[g][k].name:t}</option>)}
          </optgroup>)}</select>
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


function Criteria({values,change}:{values:string[],change:(v:string[])=>void}){
 return <div className="criteriaEdit"><label>专业能力考察点<input maxLength={220} value={values[0]||""} placeholder="例如 市场开拓，渠道管理，商务谈判" onChange={e=>change([e.target.value,...values.slice(1)])}/></label>
 <small>用逗号分隔，建议 3～5 项。不足 3 项时根据岗位和通用能力补齐。</small></div>
}
