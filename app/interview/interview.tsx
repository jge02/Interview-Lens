"use client";
import { useMemo, useState, useEffect, useRef, MutableRefObject } from "react";
import {useIndicator} from "../shared/motion"
import {combine} from "../../lib/materials/transcript"
import {recordsFor,analysisInput,reportSource,currentSource} from "../../lib/materials/records"
import type {InterviewRecord} from "../../lib/domain"
import RecordPanel from "./recordPanel"
import {body,complete,headings,refresh,sections} from "../../lib/review/feedback"
import {evidenceStates,historyGaps} from "../../lib/review/perspective"
import {audit} from "../../lib/providers/assistant"
import {localOverview,resolveExperience} from "../../lib/preparation/overview"
import {redact} from "../../lib/materials/resume"
import {ArrowUpRight, ContactRound, ChevronDown} from "lucide-react"
import {orderCore} from "../../lib/live/coverage"
import Live from "../live/live"
import Scorecard from "../review/scorecard"
import {dimensions,dimension} from "../../lib/preparation/planning";
import { Entry,labels } from "../../lib/domain";
import {
  Review,
  Finding,
  priorities,
  split,
} from "../../lib/review/evidence";
import {
  Check,
  Copy,
  Download,
} from "lucide-react";
type Props = {
  standards?:string;style?:"简洁"|"详实";
  returnTo:number;returned:()=>void;locked:boolean;active:boolean;
  app: Entry;
  ai: boolean;initialAI:boolean;
  guard: MutableRefObject<null | (() => Promise<boolean>)>;
  send: (
    op: string,
    args: object,
  ) => Promise<{ data: { apps: Entry[] } } | undefined>;
};
export default function Interview({ app, ai, initialAI, standards,style,guard, send, locked,active,returnTo,returned }: Props) {
  const visible=useRef(active)
  visible.current=active
  const index=app.current||0
  const prepareMs=app.sessions?.[index].prepareMs
  const direct=app.sessions?.[index].direct
  const points=app.job.points

  const draftKey="lens-task-"+app.id+"-"+index
  const [extra,expand]=useState(false)
  const [writing,writeAt]=useState<number[]>([])
  const [memo,setMemo]=useState(app.sessions?.[index].memo||"")
  const [swap,swapQuestions]=useState<number[]>([])
  const [restored,restore]=useState(false)
  const [undo,remember]=useState<Review>()
  const [review, set] = useState<Review>(
    app.review || {
      items: [],
      text: "",
      confirmed: false,
      mode: "",
      feedback: "",
    },
  );
  const [material, T] = useState(review.material??review.text),
    [answers,answer] = useState<string[]>(app.sessions?.[index].answers||points.map(()=>"")),
    [sync,syncNote]=useState(""),

    useAI = ai&&initialAI,
    [busy, B] = useState(false),
    [msg, M] = useState(""),
    [dirty, D] = useState(false),
    [edited, manual] = useState(!!review.custom?.some(Boolean)||(!review.sections&&!!review.feedback));
  const [recording,setRecording]=useState(false)
  const session=app.sessions![index]
  const list=useMemo(()=>recordsFor(session),[session])
  const source=list.find(r=>r.id===reportSource(session))
  const [liveDraft]=useState(()=>{
    const key="lens-live-"+app.id+"-"+index
    try{return !!(localStorage.getItem(key)||sessionStorage.getItem(key))}catch{return false}
  })
  const [showRecord,viewRecord]=useState(!liveDraft&&(!!direct||!!list.length))
  const text=review.text
  const notes=!!review.notes
  const [stage,G]=useState(liveDraft?3:review.items.length?4:direct||session.records?.some(r=>r.kind==="实时转录")?3:2)
  const stageRef=useIndicator(stage)
  async function store(records:InterviewRecord[],selectedRecord:string){
    if(busy||locked)return false
    B(true)
    try{
      const b=await send("records",{id:app.id,records,selectedRecord})
      return !!b
    }finally{B(false)}
  }
  async function finishLive(raw:string,duration:number,manual:number[]){
    const id=crypto.randomUUID()
    const count=list.filter(r=>r.kind==="实时转录").length
    const ok=await store([{id,kind:"实时转录",body:raw,manual,name:"实时面试转录"+(count?" "+(count+1):""),duration,version:1}],id)
    if(ok){
      setRecording(false);viewRecord(true);G(3);M("")
      if(visible.current)window.scrollTo(0,0)
    }
    return ok
  }
  const noteCount=answers.filter(x=>x.trim()).length+Number(!!memo.trim())
  const noteKey=draftKey+"-answers"
  const noteTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  async function persist(values:string[],memo:string){
    const b=await send("answers",{id:app.id,answers:values,memo})
    try{
      if(sessionStorage.getItem(noteKey)===JSON.stringify({values,memo})){
        if(b)sessionStorage.removeItem(noteKey)
        syncNote(b?"笔记已保存":"仅暂存本页 · 请检查连接")
      }
    }catch{syncNote(b?"笔记已保存":"笔记未保存")}
  }
  function editNotes(values:string[],nextMemo=memo){
    setMemo(nextMemo)
    answer(values)
    try{sessionStorage.setItem(noteKey,JSON.stringify({values,memo:nextMemo}))}catch{M("本页暂存失败，请等待保存完成")}
    syncNote("正在保存…")
    clearTimeout(noteTimer.current)
    noteTimer.current=setTimeout(()=>persist(values,nextMemo),500)
  }
  useEffect(()=>{
    try{
      const cached=sessionStorage.getItem(noteKey)
      if(cached){
        const rows=JSON.parse(cached)
        if(Array.isArray(rows)&&rows.length===points.length)editNotes(rows)
        else if(rows.values?.length===points.length)editNotes(rows.values,rows.memo||"")
      }
    }catch{}
  },[])
  function go(i:number){if(recording&&i!==3)return;if(i===3)M("");G(i);if(visible.current)window.scrollTo(0,0)}
  const valid = notes===!!review.notes && text === review.text,
    items = review.items,
    ready = valid&&!!items.length;
  useEffect(()=>{if(!ready&&stage===5)G(4)},[ready,stage])
  const stale = !valid && !!review.items.length;
  useEffect(()=>{if(active&&returnTo){go(returnTo===2&&ready?4:2);returned()}},[active,returnTo])
  const [copied, C] = useState("")
  async function copy(value:string,key:string){
    try{await navigator.clipboard.writeText(value);C(key)}catch{M("剪贴板不可用，可导出文本")}
  }
  const lines = split(text,notes,valid?review.candidateLabel:"",valid?review.inferred:undefined);
  const analysis=review.analysis
  const scores=review.scores||[0,0,0]
  useEffect(()=>{
    try{
      const raw=sessionStorage.getItem(draftKey)
      if(raw){
        const d=JSON.parse(raw)
        if(d.revision===(app.sessions?.[index].revision||0)){
          set(d.review);T(d.material??d.text);G(d.stage);manual(d.edited);D(true);M("已恢复本页草稿")
        }
      }
    }catch{}
    restore(true)
  },[])
  useEffect(()=>{
    if(!restored)return
    try{
      if(!dirty)sessionStorage.removeItem(draftKey)
      else sessionStorage.setItem(draftKey,JSON.stringify({review,text,material,notes,stage,edited,revision:app.sessions?.[index].revision||0}))
    }catch{M("本机空间不足，请手动保存")}
  },[dirty,restored,text,notes,review,stage,edited])
  const parts=review.sections||[review.feedback,...sections(points,review,style).slice(1)]
  function writeParts(values:string[],custom:boolean[],snapshot=true){
    if(snapshot)remember(review)
    manual(true)
    set({...review,sections:values,custom,feedback:body(values),confirmed:false})
    D(true);C("");M("")
  }
  function editPart(i:number,value:string,snapshot=false){
    const flags=review.custom?.slice()||parts.map(()=>false)
    flags[i]=true
    writeParts(parts.map((v,n)=>n===i?value:v),flags,snapshot)
  }
  const feedbackChecks=audit(points,review)
  const priorGaps=historyGaps(app.contextText||"")
  const full=complete(app.name+" · "+app.job.title+(app.task?"":" · "+labels[index]),review)
  function grade(values:Partial<Review>){
    const next={...review,...values,confirmed:false}
    set(review.sections?refresh(points,next,style):next)
    remember(undefined);D(true);C("");M("")
  }
  function change(p: number, values: Partial<Finding>) {
    const next = items.map((x) => (x.p === p ? { ...x, ...values, check:undefined } : x));
    grade({items:next})
    D(true);
    M(edited ? "你已编辑过草稿，请同步核对修改后的判断。" : "");
  }
  async function run(action: string, confirming = false,record?:InterviewRecord) {
    if (busy||locked) return;
    const input=record?analysisInput(record):{text,notes}
    if(input.text.length>65000){M("所选材料超过 65000 字，请精简后重试");return}
    if (
      (action === "analyze" || stale) &&
      review.items.length &&
      (edited || review.confirmed || scores.some(Boolean) || review.rationale?.some(Boolean)) &&
      !confirm("将更新评价依据，保留人工评分、理由、评语及结论。反馈需要重新确认，继续吗？")
    )
      return;
    B(true);
    M("");
    try {
      if(sync==="正在保存…"){clearTimeout(noteTimer.current);await persist(answers,memo)}
      const b = await send(action, {
        id: app.id,
        ...input,recordId:record?.id,recordVersion:record?.version,
        useAI,keepManual:true,sections:action==="save"&&ready?parts:review.sections,custom:review.custom,
        confirmed: confirming,
        items,scores,insufficient:review.insufficient,rationale:review.rationale,decision:review.decision||"",
        feedback: review.feedback,
      });
      const saved = b?.data.apps.find((a) => a.id === app.id)?.sessions?.[index].review;
      if (saved) {
        try{sessionStorage.removeItem(noteKey)}catch{}
        syncNote("笔记已保存")
        C("");remember(undefined);
        set(saved);T(saved.material??saved.text);if(action==="analyze")go(4);
        D(false);
        manual(action === "save" && edited);
        M(
          action === "analyze"
            ? ""
            : confirming
              ? "反馈已确认"
              : "已保存",
        );
      }
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    guard.current = async () =>
      !busy && (!dirty || confirm("有改动尚未保存，确定离开吗？"));
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty&&!restored) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      guard.current = null;
      window.removeEventListener("beforeunload", warn);
    };
  }, [busy, dirty,restored]);
  function download() {
    const url = URL.createObjectURL(
      new Blob([full], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = app.name + "-面试反馈.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const [alternates,alternate]=useState<number[]>([])
  const wording=points.map((pt,i)=>alternates.includes(i)?{...pt,ask:"换一段经历谈谈「"+pt.name+"」。当时有哪些限制，你做了什么，结果如何？"}:pt)
  const sequence=orderCore(points).map(i=>({pt:wording[i],i}))
  if(stage<4&&swap.length)sequence.sort((a,b)=>swap.indexOf(a.i)-swap.indexOf(b.i))
  const fixedCount=points.filter(p=>p.fixed).length
  const shown=Math.min(points.length,Math.max(6,fixedCount))
  const hiddenCount=sequence.slice(shown).filter(({i})=>!answers[i]&&!writing.includes(i)).length
  function replaceQuestion(index:number){
    const order=sequence.map(x=>x.i)
    const old=order[index]
    const replacement=order.findIndex((i,k)=>k>=shown&&dimension(points[i])===dimension(points[old])&&!answers[i]&&!writing.includes(i))
    if(replacement===-1){alternate(a=>a.includes(old)?a.filter(i=>i!==old):[...a,old]);return}
    order[index]=order[replacement]
    order.splice(replacement,1)
    order.push(old)
    swapQuestions(order)
  }

  const savedBrief=app.sessions?.[index].overview
  const brief=useMemo(()=>{
    if(stage!==2||direct)return
    const raw=redact(app.resume,app.profile)
    if(!savedBrief)return localOverview(raw,app.job.jd,points)
    return {...savedBrief,experience:resolveExperience(raw,points,savedBrief.experience)}
  },[stage,direct,savedBrief,app.resume,app.profile,app.job.jd,points])
  const history=brief?.experience||[]
  const [moreHistory,showHistory]=useState(false)
  const [destination,seek]=useState<{i:number}>()
  const questionNo=(i:number)=>"Q"+String(sequence.findIndex(x=>x.i===i)+1).padStart(2,"0")
  function showQuestion(i:number){
    if(!points[i])return
    if(sequence.findIndex(x=>x.i===i)>=shown)expand(true)
    seek({i})
  }
  useEffect(()=>{
    if(!destination)return
    const el=document.getElementById("prep-question-"+destination.i)
    el?.focus({preventScroll:true})
    el?.scrollIntoView({block:"center",behavior:"smooth"})
  },[destination])
  const major=app.resume.match(/(?:所学专业|专业名称|专业)\s*[:：]\s*([^,，。;；|｜\s]{2,22})/)?.[1]
  const meta=[app.profile.years&&app.profile.years+"经验",app.profile.school,app.profile.education,major].filter(Boolean)
  const detail=(i:number)=><div className="guidance">
    {!direct&&points[i].why&&<p><b>为什么问</b>{points[i].why}</p>}
    <p><b>{direct?"核对要点":"回答要点"}</b>{points[i].tip}</p>
    {points[i].source&&<p><b>简历原文</b>{points[i].source}</p>}
  </div>
  return <div className="lens">

    <div className="line toolbar"><div ref={stageRef} className="switches workTabs">
    <button disabled={recording||busy} className={stage===2?"active":""} onClick={()=>go(2)}>1　面试准备</button>
    <button disabled={busy||recording} className={stage===3?"active":""} onClick={()=>go(3)}>2　面试记录</button>
    <button disabled={recording||busy} className={stage===4?"active":""} onClick={()=>go(4)}>3　分析与评分</button>
    <button disabled={busy||recording||!ready} className={stage===5?"active":""} onClick={()=>go(5)}>4　反馈确认</button>
    </div><small>{stage===2?sync||app.mode+(prepareMs && app.mode==="DeepSeek"?" · "+(prepareMs/1000).toFixed(1)+" 秒":""):dirty?"已暂存于当前窗口":stage===5?review.mode:""}</small></div>

    {msg&&<p role="status" className="success">{msg}</p>}
    {stage===3&&!recording&&<div className="segBar recordTabs">
      <button disabled={busy} aria-pressed={!showRecord} onClick={()=>viewRecord(false)}>实时面试</button>
      <button disabled={busy} aria-pressed={showRecord} onClick={()=>viewRecord(true)}>面试材料{list.length?" · "+list.length:""}</button>
    </div>}
    <div data-stage={stage} className={stage===3&&!showRecord?"jointDesk":undefined}>
    {stage===3&&!showRecord&&<Live app={{...app,job:{...app.job,points:wording}}} order={sequence.map(s=>s.i)} ai={useAI} pending={busy||locked} onBusy={setRecording} finish={finishLive}/>}
    <div className={stage===2?"prepOnly":stage===3&&!showRecord?"hiddenReview":""}>
    {stage===4&&<h2 className="jointTitle">分析与评分</h2>}
    {stage===3&&showRecord&&<>
      <RecordPanel session={session} list={list} selected={session.selectedRecord||""} busy={busy||locked} ai={useAI} store={store} analyze={record=>void run("analyze",false,record)}/>
      {noteCount>0&&<button className="btn" disabled={busy||locked} onClick={()=>{
        const id=crypto.randomUUID()
        void store([{id,name:"提纲笔记",kind:"会议笔记",body:combine("",answers,memo),version:1}],id)
      }}>将 {noteCount} 条提纲笔记另存为一份材料</button>}
    </>}
    {stage===4&&!ready&&<section className="card analysisWait"><h2>暂无分析结果</h2><p>请先选择一份面试记录进行分析。</p>
      <button className="btn primary" onClick={()=>{viewRecord(true);go(3)}}>前往面试记录 →</button></section>}
    {stage===4&&ready&&source&&<p className="jointHint">分析依据 · {source.name}{currentSource(session,source)?"":"（修改前）"}{review.reanalyzed?"　已更新依据，人工填写内容已保留，请重新核对。":""}</p>}
    {stage===4&&ready&&points.some(p=>p.criterion)&&<div className="gradeChips" aria-label="所选材料考察进度">{dimensions.map(d=>{
      const group=items.filter(f=>points[f.p]?.criterion&&dimension(points[f.p])===d)
      return <span className="level0" key={d}>{d} {group.filter(f=>f.level===2).length}/{group.length}</span>
    })}</div>}
    {stage===4&&ready&&!lines.some(x=>x.speaker)&&<p className="speakerCheck">未找到可确认的候选人回答，证据不足。请核对发言人或更换材料。</p>}
    {brief&&<aside className="candidateBrief card">
      <h2><ContactRound size={19}/>候选人速览</h2>
      {meta.length>0&&<div className="profileMeta">{meta.join(" · ")}</div>}
      {(!history.length||app.mode==="DeepSeek")&&<p className="briefIntro">{brief.intro}</p>}
      {brief.skills.length>0&&<div className="skillList" aria-label="简历提及的技能与工具">{brief.skills.filter(skill=>!history.slice(0,2).some(e=>e.skills.includes(skill))).slice(0,5).map(skill=><span key={skill}>{skill}</span>)}</div>}
      {app.resume.trim()&&!history.length&&<small>未识别到独立的工作、实习或项目经历，可在完整简历中查看原文。</small>}
      {history.length>0&&<section className="experienceList">
        <h3>经历速览</h3>
        {history.slice(0,moreHistory?history.length:2).map((e,k)=>{
          const linked=sequence.filter(({i})=>e.questions.includes(i))
          return <article key={k} className="careerStop">
            <div className="careerTop"><strong>{e.org}</strong>{e.dates&&<time>{e.dates}</time>}</div>
            {e.role&&<div className="careerRole">{e.role}</div>}
            {e.work&&<p>{e.work}</p>}
            {!!e.skills.length&&<div className="careerSkills">{e.skills.map(t=><span key={t}>{t}</span>)}</div>}
            {!!linked.length&&<div className="careerLinks"><span>相关问题</span>
              {linked.map(({i,pt})=><button key={i} title={pt.ask} aria-label={e.org+" · "+questionNo(i)+" "+pt.name} onClick={()=>showQuestion(i)}>{questionNo(i)}<ArrowUpRight size={12}/></button>)}
            </div>}
          </article>
        })}
        {history.length>2&&<button className="moreHistory" aria-expanded={moreHistory} onClick={()=>showHistory(!moreHistory)}>{moreHistory?"收起经历":"再看 "+(history.length-2)+" 段经历"}<ChevronDown size={14}/></button>}
      </section>}
      {!!priorGaps.length&&<div className="historyGap"><strong>历史反馈待核实</strong>{priorGaps.map(g=><div key={g}>{g}</div>)}</div>}
      {brief.fit.length>0?<><h3>岗位对照</h3>
        {brief.fit.map(({need,status,detail,question},k)=>{
          const target=question!==undefined&&points[question]?question:undefined
          const content=<span className="fitHead"><strong>{need}</strong><span data-state={status}>{status}</span>
            {target!==undefined&&<span className="fitLink">{questionNo(target)}<ArrowUpRight size={13}/></span>}</span>
          return target===undefined?<div key={k} title={detail} className="fitItem">{content}</div>:
            <button key={k} className="fitItem" title={detail+" · "+points[target].ask} onClick={()=>showQuestion(target)}>{content}</button>
        })}
      </>:null}
      {app.resume.trim()&&<button className="openResume" onClick={()=>{
        const d=document.querySelector<HTMLDetailsElement>(".taskInfo")
        if(!d)return
        d.open=true
        const r=d.querySelector("details")
        if(r)r.open=true
        d.scrollIntoView({block:"start",behavior:"smooth"})
      }}>查看完整简历 <ArrowUpRight size={14}/></button>}
    </aside>}
    <div className="questions">
    {stage===2&&!direct&&<div className="evidenceTools"><h2>核心问题 · {shown} 道</h2></div>}
    {stage===2&&!direct&&points.some(p=>p.axis)&&<details className="card pad"><summary>本场考察点 · 查看题目归属</summary>
      {dimensions.map(d=><p key={d}><b>{d}</b>　{points.filter(p=>p.criterion&&p.group===d).map(p=>{
        const n=sequence.slice(0,shown).flatMap(({pt},i)=>pt.axis===p.axis&&pt.group===d?[i+1]:[])
        return p.name+(n.length?"（第 "+n.join("、")+" 题）":"")
      }).join(" · ")}</p>)}
      <small>每题主要考察一项。同一段回答可为多项提供证据。未列题号的项目可在面试中按需补问。</small>
    </details>}
    {stage!==2?null:direct?<section className="card pad direct"><h2>本场考察点</h2><p>已根据岗位整理考察点，可直接前往面试记录确认材料。</p>
    {dimensions.map(d=><div key={d}><b>{d}</b><p>{points.filter(p=>dimension(p)===d&&(!points.some(t=>t.axis)||p.criterion)).map(p=>p.name).join(" · ")}</p></div>)}</section>:sequence.map(({pt,i},rank)=>{

      if(!extra&&rank>=shown&&!answers[i]&&!writing.includes(i))return null
      return <section className="card question prepCard" id={"prep-question-"+i} tabIndex={-1} key={"prep"+i}>
        <div className="line"><small><b className="qNumber">{questionNo(i)}</b><span className="topicTag">{dimension(pt)}</span> {(!pt.fixed||pt.axis)&&pt.name}</small><span className={"priority p"+pt.priority}>{pt.fixed?"岗位必问":pt.priority===1?"优先":priorities[pt.priority||1]}</span></div>
        <h3>{pt.ask}</h3>
        <div className="noteActions">
          {app.task&&!pt.fixed&&rank<shown&&hiddenCount>0&&!answers[i]&&!writing.includes(i)&&<button onClick={()=>replaceQuestion(rank)}>换一道</button>}
          {!pt.fixed&&hiddenCount===0&&!answers[i]&&!writing.includes(i)&&<button onClick={()=>alternate(a=>a.includes(i)?a.filter(n=>n!==i):[...a,i])}>{alternates.includes(i)?"恢复原题":"换一道"}</button>}
          {!answers[i]&&!writing.includes(i)&&<button disabled={busy||locked} onClick={()=>writeAt([...writing,i])}>＋ 记回答</button>}
        </div>
        <details><summary>查看回答要点与依据</summary>{detail(i)}</details>
        {(!!answers[i]||writing.includes(i))&&<textarea className="answerNote" autoFocus={writing.includes(i)&&!answers[i]} onFocus={e=>e.currentTarget.scrollIntoView({block:"nearest"})} disabled={busy||locked} aria-label={pt.name+"笔记"} maxLength={2000} rows={1} placeholder="记几个关键词即可" value={answers[i]||""} onBlur={()=>writeAt(prev=>prev.filter(k=>k!==i))} onChange={e=>editNotes(answers.map((v,k)=>k===i?e.target.value:v))}/>}
      </section>
      })}
      {stage===2&&!direct&&<>
        {hiddenCount>0&&<button className="btn full" onClick={()=>expand(!extra)}>{extra?"收起备选问题":"查看 "+hiddenCount+" 道备选问题"}</button>}
        <div className="prepProceed">
          <small>{noteCount>0?"已记 "+noteCount+" 条 · ":""}{list.length?"已保存 "+list.length+" 份材料":"也可从面试记录导入已有转录"}</small>
          <button className="btn primary" disabled={busy||locked} onClick={()=>{viewRecord(false);go(3)}}>进入实时面试 →</button>
        </div>
      </>}
      {stage===4&&ready&&!!review.inferred?.length&&<p className="speakerCheck">AI 识别了 {review.inferred.length} 行发言。<button className="btn" onClick={()=>{viewRecord(true);go(3)}}>核对材料</button></p>}
      {stage===4&&ready&&<Scorecard review={review} points={points} grade={grade} disabled={busy||locked} standards={standards}
        renderDetails={f=>{
          const i=f.p, pt=points[i]
          const refs=[f.line,f.otherLine].filter((n):n is number=>!!n)
          return (
        <div className="expanded">
        {(refs.length>0||pt.source||(!direct&&pt.ask))&&<details className="quote" data-line={refs.join(" ")}>
          <summary>查看原文</summary>
          {!direct&&pt.ask&&<p><small>面试问题</small>{pt.ask}</p>}
          {refs.map(n=><p className="highlight" key={n}><small>{lines[n-1]?.source||"面试记录"} · 第 {n} 行</small>{lines[n-1]?.quote}</p>)}
          {pt.source&&<p><small>简历</small>{pt.source}</p>}
          {!!f.quote&&<button className="removeRef" disabled={busy||locked} onClick={()=>change(i,{line:0,quote:"",otherLine:undefined,level:0,reason:"已移除不相关引用。"})}>移除引用</button>}
        </details>}
        <div className="factDecision">
          <ReasonEditor value={f.reason} disabled={busy||locked} update={reason=>change(i,{reason})}/>
          <div className="verdictOptions" role="group" aria-label="判断结果">
            {[2,1,3,0].map(n=><button key={n} className={"level"+n} disabled={busy||locked||(!f.quote&&n>0)} aria-pressed={n===f.level} onClick={()=>change(i,{level:n})}>{evidenceStates[n]}</button>)}
          </div>
          {!f.quote&&<small>暂无可引用的回答，不能据此判断能力。</small>}
        </div></div>
          )
        }}
        actions={<>
          <button className="btn" disabled={busy||locked||!dirty} onClick={()=>run("save")}>保存草稿</button>
        </>}
        trace={<>
          <details className={"analysisTrace compactTrace"+(analysis?.called&&!analysis.accepted?" attention":"")}>
            <summary>{analysis?<>{analysis.called?"DeepSeek 采用 "+analysis.accepted+"/"+items.length+" 项":"本地分析"} · {analysis.speakerCount} 条原话 · {lines.filter(l=>l.speaker&&!l.source.includes("转录")).length} 条间接记录</>:"旧报告 · 查看分析来源"}<span>分析详情</span></summary>
            {analysis?<>{analysis.timing&&<p>服务端处理 {(analysis.timing.totalMs/1000).toFixed(1)} 秒 · 其中模型请求 {(analysis.timing.modelMs/1000).toFixed(1)} 秒（{analysis.timing.attempts} 次）</p>}{analysis.message&&<p>{analysis.message}</p>}
              {items.map((f,i)=>f.fallback&&<p key={i}>{points[i].name} · {f.fallback}</p>)}</>:<div>当前识别到 {lines.filter(r=>r.speaker).length} 条{notes?"笔记":"候选人发言"}。旧报告未记录逐项来源。</div>}
            <button className="btn" onClick={()=>{viewRecord(true);go(3)}}>查看面试记录</button>
            <small>采用项数包含未找到证据的问题。信息不足不代表能力不足。第二视角结合分析线索与本地规则，仅供核对，不会改分。</small>
          </details>
        </>}
      />}
      {stage===5&&ready&&<div className="feedbackLayout">
            <section className="card pad">
              <div className="line"><h2>{review.confirmed ? "已确认反馈" : "反馈草稿"}</h2>

              <button className="soft" onClick={()=>{go(4);requestAnimationFrame(()=>document.getElementById("rating")?.scrollIntoView())}}>返回评分 →</button></div>
              <div className="gradeChips">{dimensions.map((d,i)=><span key={d} className={scores[i]?"level0":"level1"}>{d} <b>{scores[i]?scores[i]+" 分":review.insufficient?.[i]?"证据不足":"待评"}</b></span>)}<span className={review.decision?"level0":"level1"}>{review.decision||"待选结论"}</span></div>
              {review.confirmed?<p className="finalBody">{review.feedback}</p>:<>
              <div className="buttons">{["简洁","详实"].map(t=><button key={t} className="btn" disabled={busy||locked} onClick={()=>{
                if(review.custom?.some(Boolean)&&!confirm("将用当前证据重写五个栏目，可撤销。继续？"))return
                writeParts(sections(points,review,t),parts.map(()=>false))
              }}>{t==="简洁"?"精简反馈":"补充证据"}</button>)}
              {undo&&<button onClick={()=>{set({...undo,confirmed:false});remember(undefined);D(true);C("")}}>撤销改写</button>}</div>
              <div className="fixedReport">{parts.map((value,i)=><label key={i}>{headings[i]}
                <textarea className={i===0?"report":""} value={value} maxLength={12000} disabled={busy||locked} rows={2}
                  onChange={e=>{remember(undefined);editPart(i,e.target.value)}}/>
              </label>)}</div></>}
              {(scores.some((v,i)=>!v&&!review.insufficient?.[i])||!review.decision)&&<p className="hint">请返回评分，填写分数或标记证据不足，并选择结论。</p>}
              <div className="buttons" hidden={review.confirmed}>
                <button
                  disabled={busy||locked}
                  className="btn"
                  onClick={() => run("save")}
                >
                  保存草稿
                </button>
                <button
                  className="btn primary"
                  disabled={busy||locked||review.confirmed||scores.some((v,i)=>!v&&!review.insufficient?.[i])||!review.decision||parts.some(v=>!v.trim())}
                  onClick={() => run("save", true)}
                >
                  <Check />
                  确认反馈
                </button>
              </div>
              {review.confirmed && (
                <div className="buttons">
                  <button className="btn primary" onClick={()=>copy(review.feedback,"body")}><Copy/>{copied==="body"?"正文已复制":"复制反馈正文"}</button>
                  <button className="btn" onClick={()=>copy(full,"full")}><Copy/>{copied==="full"?"报告已复制":"复制完整报告"}</button>
                  <button className="btn" onClick={()=>{grade({});manual(true)}}>编辑反馈</button>
                  <button className="btn" onClick={download}>
                    <Download />
                    导出文本
                  </button>
                </div>
              )}
            </section>
            <aside className="card pad checker">
            <h2>{review.confirmed?"核对提示":"提交前检查"} <span className={feedbackChecks.length?"level1":"level2"}>{feedbackChecks.length?feedbackChecks.length+" 项提醒":"暂无提醒"}</span></h2>
            <p>本地检查仅供核对。</p>
            {feedbackChecks.map((c,k)=><div key={c.label+k}><details className="checkRow" open={k===0||undefined}>
              <summary>{c.label}</summary><p>{c.message}</p>
              {c.line&&<details><summary>{lines[c.line-1]?.source} · 第 {c.line} 行</summary><p>{lines[c.line-1]?.quote}</p></details>}
              {c.with&&!review.confirmed&&<button disabled={busy||locked} className="btn" onClick={()=>{
                const i=c.replace?parts.findIndex(v=>v.includes(c.replace!)):0
                if(i>=0)editPart(i,c.replace?parts[i].replace(c.replace,c.with!):parts[i]+" "+c.with,true)
              }}>{c.replace?"限定表述":"补充到反馈"}</button>}
            </details></div>)}
            </aside>
          </div>}
    </div></div></div>
  </div>
}

function ReasonEditor({value,disabled,update}:{value:string;disabled:boolean;update:(reason:string)=>void}){
 const [editing,setEditing]=useState(false)
 return <>
   <div className="verdictHead"><strong>你的判断</strong>
     <button aria-expanded={editing} onClick={()=>setEditing(!editing)}>编辑理由</button>
   </div>
   {editing&&<textarea aria-label="判断理由" maxLength={800} disabled={disabled} value={value} onChange={e=>update(e.target.value)}/>}
 </>
}
