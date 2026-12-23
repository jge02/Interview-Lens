import {historyGaps} from "../../lib/perspective"
import {outline,questionKey} from "../../lib/outline"
import {adapt} from "../../lib/methods"
import {refresh,body} from "../../lib/feedback"
import {resolveExperience} from "../../lib/overview"
import {combine,verifiedSpeakers} from "../../lib/transcript"
import {
  rubric,
  local,
  prompts,
  report,
  safe,
  split,
} from "../../lib/evidence";
import {summary} from "../../lib/assistant";
import {verifyFindings,discoveries} from "../../lib/verify";
import {ask} from "../../lib/model";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {dimension, blankSession, plan, context, revision, selectRound} from "../../lib/planning";
import { empty, visible, roles, Data, Entry } from "../../lib/domain";
import { load, save } from "../../lib/db";
import { prepare } from "../../lib/model";
import { questions, redact } from "../../lib/resume";
export const runtime = "nodejs";
const short = z.string().trim().max(150);
const topics=z.array(z.string().trim().min(1).max(40)).max(20)
const job = z.object({
  title: short.min(1),
  topics:topics.optional(),
  required:z.array(z.object({ask:z.string().trim().min(1).max(300),group:z.enum(["专业能力","潜力素质","价值观"])})).max(30).optional(),
  jd: z.string().trim().max(10000),
  standard: z.string().trim().max(3000).optional(),
});
const profile = z.object({
  name: short.min(1),
  phone: short,
  email: short,
  school: short,
  education: short,
  years: short,
  company: short,
  title: short,
});
const input = z
  .object({ op: z.string(), id: z.string().optional(), rev: z.number().int() })
  .passthrough();
function reply(id: string, rev: number, d: Data, msg = "", extra = "") {
  const res = NextResponse.json(
    { rev, data: visible(d), msg, extra, ai: !!process.env.DEEPSEEK_API_KEY },
    { headers: { "Cache-Control": "no-store" } },
  );
  res.cookies.set("lens", id, {
    httpOnly: true,
    maxAge: process.env.LENS_LOCAL_DIR ? 31536000 : undefined,
    sameSite: "strict",
    path: "/",
    secure: process.env.SECURE_COOKIE === "true",
  });
  return res;
}
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
export async function GET(req: NextRequest) {
  try {
    const id =
      z.string().uuid().safeParse(req.cookies.get("lens")?.value).data ||
      crypto.randomUUID();
    const { rev, data } = await load(id);
    return reply(id, rev, data);
  } catch {
    return fail(process.env.LENS_LOCAL_DIR?"无法打开本地数据库，请检查目录权限。":"数据库未连接，请检查 Docker 与迁移。", 503);
  }
}
export async function POST(req: NextRequest) {
  const id = req.cookies.get("lens")?.value;
  if (
    !id ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("x-lens") !== "1"
  )
    return fail("请刷新工作台", 403);
  try {
    const personalKey=req.headers.get("x-lens-key")?.trim()
    if(personalKey&&!/^[!-~]{12,256}$/.test(personalKey))return fail("请检查 API Key 格式")
    const key=personalKey||process.env.DEEPSEEK_API_KEY
    const started=performance.now()
    const timing={modelMs:0,attempts:0}
    const raw = await req.text();
    if (raw.length > 250000) return fail("文本太长，请精简后重试。");
    const b = input.parse(JSON.parse(raw));
    if(b.op==="verifyKey"){
      if(!personalKey)return fail("请填入 DeepSeek API Key")
      try{
        const check=await fetch("https://api.deepseek.com/models",{
          headers:{Authorization:"Bearer "+personalKey},
          redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)
        })
        if(check.status===401||check.status===403)return fail("密钥无效或无权限，请检查后重试。")
        if(!check.ok)return fail("DeepSeek 暂时无法验证，请稍后重试。",502)
        const list=await check.json()
        if(!Array.isArray(list.data))return fail("模型列表格式异常，请重试。",502)
        return NextResponse.json({ok:true})
      }catch{
        return fail("无法连接 DeepSeek，请检查网络后重试。",502)
      }
    }
    const { rev, data: d } = await load(id);
    if (b.rev !== rev)
      return fail("档案在其他窗口有更新，请复制未保存内容并刷新。", 409);
    let msg = "",
      extra = "";
    const index=z.number().int().min(0).max(2).default(0).parse(b.round)
    const focus=z.string().trim().max(400).default("").parse(b.focus)
    const memo=z.string().max(4000).optional().parse(b.memo)
    const answers=z.array(z.string().max(2000)).max(30).optional().parse(b.answers)
    if(b.op==="answers"){
      const s=d.apps.find(x=>x.id===b.id)?.sessions?.[index]
      if(!s||!answers||answers.length!==s.points.length)return fail("提纲已变化，请刷新")
      s.answers=answers
      if(memo!==undefined)s.memo=memo
    }else if (b.op==="preference"){
      d.style=z.enum(["简洁","详实"]).parse(b.style)
    }else if(b.op==="example"){
      d.examples??=[]
      if(b.remove===true)d.examples=d.examples.filter(x=>x.id!==b.id)
      else d.examples.unshift({id:crypto.randomUUID(),role:short.min(1).parse(b.role),dimension:short.min(1).parse(b.dimension),content:z.string().trim().min(1).max(600).parse(b.content)})
    }else if (b.op === "describe") {
      const inputJob=job.extend({title:short,jd:z.string().trim().max(30000)}).parse(b.job)
      if(!inputJob.jd && !inputJob.title)return fail("请填写岗位名称或岗位描述")
      if(!key)return fail("请配置 DeepSeek 密钥")
      if(Date.now()-d.since>3600000){d.calls=0;d.since=Date.now()}
      if(d.calls>=25)return fail("模型调用额度已用完")
      d.calls++
      try{
        const result=await ask(z.object({topics:topics.catch([]),title:short.min(1),jd:z.string().trim().min(1).max(10000),hard:short.min(1),soft:short.min(1),values:short.min(1),evidence:short.min(1)}),
          '从整份招聘信息中提取岗位名称，按岗位职责、任职要求、加分项分行整理jd。保留原文的年限、学历、技术栈、数字、必备和可选区别，不编造缺失要求，忽略广告和联系方式。只有岗位名时jd写“原文未提供具体要求”。另拟可观察的评估建议。仅有名称时给出建议；不可把推测当硬性要求，缺失项注明建议。除jd外每字段限100字。从岗位原文提取最多6个具体技能或能力短语作为考察重点，缺失时返回空数组。返回 {"topics":["考察重点"],"title":"岗位名称","jd":"整理后的职责与要求","hard":"必备与加分技能","soft":"协作与沟通","values":"责任与取舍行为","evidence":"面试应核实的具体成果和证据"}',inputJob,timing,key)
        extra=JSON.stringify({topics:[...new Set(result.topics)].slice(0,6),title:result.title,jd:result.jd,standard:["专业能力 · "+result.hard,"潜力素质 · "+result.soft,"价值观 · "+result.values,"验证依据 · "+result.evidence].join("\n")})
      }catch{return fail("岗位分析失败，请稍后重试。原资料已保留。",502)}
    } else if (b.op==="job"){
      const j=job.parse(b.job)
      if(j.required&&new Set(j.required.map(r=>questionKey(r.ask))).size!==j.required.length)return fail("请合并重复的固定必问")
      d.jobs=[j,...d.jobs.filter(x=>x.title!==j.title)]
    } else if(b.op==="history"){
      const a=d.apps.find(a=>a.id===b.id)
      if(!a)return fail("未找到候选人")
      const s=a.sessions![index]
      s.imported=z.string().trim().max(20000).parse(b.imported)
      s.revision=(s.revision||0)+1
      msg="已更新"+["初面","复面","终面"][index]+"历史反馈"
    } else if (b.op==="create"||b.op==="prepare"){
      const prior=d.apps.find(a=>a.id===b.id)
      if((b.id||b.op==="prepare")&&!prior)return fail("未找到候选人")
      const edit=b.op==="create"
      const j=job.parse(edit?b.job:prior!.job)
      const who=edit?profile.parse(b.profile):prior!.profile
      const resume=edit?z.string().trim().max(60000).parse(b.resume):prior!.resume
      const sessions=prior?.sessions||roles.map(blankSession)
      if(!prior){
        const history=z.array(z.string().trim().max(20000)).max(index).default([]).parse(b.previous)
        history.forEach((memo,k)=>{sessions[k].imported=memo})
      }
      const s=sessions[index]
      if(s.review?.items.length&&b.replace!==true)return fail("请先确认替换本轮报告")
      if(b.saveJob===true)d.jobs=[j,...d.jobs.filter(x=>x.title!==j.title)]
      const direct=b.direct===true
      const task=b.task===true
      const contextText=z.string().max(20000).default("").parse(b.contextText)
      const material=task?[{...blankSession(),imported:contextText}]:sessions
      const role=short.default("综合面试").parse(b.interviewer)
      const base=task?role==="HR"?0:role==="部门负责人"?2:1:index
      let points=plan(j,resume,who,material,base,focus,direct)
      if(task)points=points.map(p=>({...p,why:p.why?.replace(/初面|前轮/g,"历史材料")}))
      let overview:import("../../lib/overview").Overview|undefined
      let mode=direct?"直接分析":"本地生成"
      if(!direct&&b.useAI===true&&key){
        if(Date.now()-d.since>3600000){d.calls=0;d.since=Date.now()}
        if(d.calls>=25)msg="本会话模型额度已用完，已改用本地生成。"
        else{
          d.calls++
          try{
            const ctx=context(material,task?1:index,focus)
            const history=ctx.history.map(r=>({...r,quote:redact(r.quote,who),more:redact(r.more||"",who)}))
            const prepared=await prepare({...j,standard:j.standard||rubric},redact(resume,who),task?{interviewer:role,focus,verify:historyGaps(contextText),history:history.map(h=>({...h,round:"历史材料"}))}:{...ctx,history},timing,key)
            points=prepared.points
            overview=prepared.overview
            mode="DeepSeek"
          }catch{msg="模型暂不可用，已按轮次和历史线索在本地生成。"}
        }
      }
      if(task&&!direct&&mode!=="DeepSeek")points=adapt(points,resume,true).sort((a,b)=>(a.priority||2)-(b.priority||2))
      if(task&&(!direct||j.required?.length)){
        if(!direct&&mode!=="DeepSeek"){
          const historical=historyGaps(contextText)
          if(historical.includes("个人负责范围与独立决策")&&!j.required?.some(q=>/职责|负责|决策|贡献/.test(q.ask))){
            const p=points.find(p=>/职责|贡献/.test(p.name))
            if(p)Object.assign(p,{priority:1,ask:"在这个产品中，你亲自负责哪一块？请举一个由你独立决定的需求。",why:"历史反馈提到了产品规模，个人决策范围仍需核实。"})
          }
          if(historical.includes("主动推进与处理失误的实际行为")&&!j.required?.some(q=>/主动|失误|错误/.test(q.ask))){
            points.unshift({name:"责任担当",group:"价值观",priority:1,source:"",ask:"请举一次你主动发现工作中的失误并处理的经历。",why:"历史反馈中的沟通印象不足以说明实际行动。",tip:"核对发现、告知和补救过程。"})
            points=points.filter((p,i)=>i===0||p.name!=="责任担当").slice(0,6)
          }
          const gaps=(j.topics||[]).filter(t=>!points.some(p=>(p.ask+p.name).includes(t))&&!j.required?.some(q=>q.ask.includes(t)))
          points.unshift(...gaps.map(t=>({name:t,group:/学习|沟通|协作/.test(t)?"潜力素质":/诚信|责任|价值观/.test(t)?"价值观":"专业能力",
            priority:1,ask:"请结合一次具体经历，谈谈你在「"+t+"」方面做了什么？",source:"",why:"岗位考察重点",tip:"留意具体情境、本人行动与实际结果。"})))
        }
        const merged=outline(j,points.map(p=>({...p,group:dimension(p)})),overview,direct)
        points=merged.points
        overview=merged.overview
        if(overview)overview.experience=resolveExperience(redact(resume,who),points,overview.experience)
      }
      const initial=z.string().max(65000).default("").parse(b.initial)
      const review=s.review?{candidateLabel:s.review.candidateLabel,text:s.review.text,notes:s.review.notes,items:[],confirmed:false,feedback:"",mode:""}:initial?{candidateLabel:"",text:initial,notes:b.notes===true,items:[],confirmed:false,feedback:"",mode:""}:undefined
      sessions[index]={...s,review,points,mode,overview,prepareMs:timing.attempts?timing.modelMs:undefined,direct,focus,job:j,basedOn:revision(sessions,index),revision:(s.revision||0)+1}
      extra=prior?.id||crypto.randomUUID()
      const a:Entry={task,created:Date.now(),contextText,id:extra,name:who.name,profile:who,job:{...j,points},resume,rounds:prior?.rounds||roles.map(empty),sessions,mode}
      selectRound(a,index)
      d.apps=[a,...d.apps.filter(x=>x.id!==a.id)]
    } else {
      const a=d.apps.find(x=>x.id===b.id)
      if(!a)return fail("未找到该候选人")
      const s=a.sessions![index]
      if(!s.points.length)return fail("请先选择准备问题或直接导入记录")
      selectRound(a,index)
      const criteria=s.job||a.job
      const text = z.string().max(65000).parse(b.text);
      const points = a.job.points;
      const notes=b.notes===true;
      const candidateLabel=notes||b.op==="analyze"||a.review?.text!==text?"":a.review?.candidateLabel||"";
      if(answers&&answers.length!==points.length)return fail("笔记与提纲不匹配")
      if(answers)s.answers=answers
      if(memo!==undefined)s.memo=memo
      const material=z.string().max(65000).optional().parse(b.material)
      if(material!==undefined&&combine(material,s.answers||[],s.memo,s.review?.text)!==text)return fail("材料已变化，请重新打开评价页")
      if (b.op === "analyze") {
        if (!text.trim()) return fail("请先粘贴面试对话。");
        let lines=split(text,notes,candidateLabel)
        let inferred:number[]=[]
        const infer=!!(b.useAI===true&&key&&lines.some(x=>x.inferable))
        if(!infer&&!lines.some(x=>x.speaker))return fail(notes?"没有识别到可用的笔记，请检查内容。":"未找到可用于分析的回答或笔记。")
        let items=local(points,text,notes,candidateLabel)
        let mode="本地规则",accepted=0,called=false,extraRows:unknown=[]
        if(b.useAI!==true)msg="DeepSeek 已关闭，使用本地规则。"
        else if(!key)msg="未配置 DeepSeek 密钥，使用本地规则。"
        else {
          if(Date.now()-d.since>3600000){d.calls=0;d.since=Date.now()}
          if(d.calls>=25)msg="本工作区本小时的调用额度已用完，使用本地规则。"
          else{
            d.calls++
            called=true
            try{
              const result=await ask(
                z.object({inferred:infer?z.array(z.unknown()):z.array(z.unknown()).optional(),items:z.array(z.unknown()).min(1).max(30),discoveries:z.unknown().optional()}),
                (infer?'先识别转录，再分析回答。speaker=null 表示发言人未知（inferable=true），不是禁止使用。根据前后问答、第一人称的经历和发言人编号判断候选人。字幕中没有人名也可以根据上下文识别。speaker=false 是非证据行。对有把握属于候选人的回答，在顶层 JSON 增加 inferred 数组，每项 {"line":行号,"anchor":"从该行回答正文连续照抄6至16个字符"}，短句照抄全部。列出能确认的候选人发言，即使与当前题目无关也须列出。提问、面试官发言、纯时间人名、角色不明、混合多人发言均不可列。只用原行，不改写或补全。':'')+
                '按完整记录逐项核对岗位、简历和问题，即使没有按原题提问也要提取相关行为。仅 speaker=true 或本次 inferred 中的行可用作证据。source 为转录才是候选人原话，AI 摘要、会议笔记、逐题笔记和随手记均为二手材料，reason 须说明来源，不得表述为原话。question 是对应题目索引，逐题笔记只能用于该题，未记录不代表未回答。若来源冲突，列出两行，level=3。按当前考点分别核对：独立完成与核心部分由他人完成相冲突；指标数值与因果归属分开，缺对照只能说明归因不足。不同考点不混用矛盾。reason每点以“已说明：”“未说明：”或“有出入：”开头，用中文分号分点。已说明写有记录的具体行为，未说明只列缺失的要点，不能把没提到当成没做到。有出入只写相互矛盾的事实。每点只写一件事，每点约16字，无内容的类别省略。不要安排后续面试，避免复述问题，不把评价当行为。产品规模不代表个人贡献，沟通印象不代表价值观。只描述所引行支持的事实，涉及两行必须给otherLine。仅在有实质遗漏风险时给出可选check（最多两项，30字内），只从引用行提炼：level1或3提示不能由该记录推断的结论；level2指出容易忽略的具体行为。不要复述reason、假设评分或给出录用建议。明确冲突才用3，缺细节用1，完全没提用0。不以先前面试结果推断本次表现。每个考点恰好返回一次，p 从0开始。level 1 有描述但缺少关键条件，2 有具体行为依据（包括明确的否定回答，不代表达到要求），3 有具体矛盾需核实。给出准确行号 line，anchor 从该行回答正文连续照抄6至12个字符（不足6字照抄全部，不含发言人、时间戳，不改标点），reason 在45字内保留关键事实、否定与限制，可用 otherLine 给出第二条候选人回答行号。没有相关证据时 level=0、line=0、省略anchor和otherLine，说明未覆盖内容，不推断能力不足。价值观只采用有明确取舍、诚信、担当或风险披露等行为的记录，单纯的技术实现、测试和文档不支持价值观判断，切勿为凑齐维度添加发现。对未被上述考点覆盖的具体行为，最多另列3条discoveries，须有独立原文，找不到返回空数组。输出 JSON {'+(infer?'"inferred":[{"line":行号,"anchor":"候选人回答的原文片段"}],':'')+'"discoveries":[{"group":"潜力素质","line":4,"anchor":"正文连续短片段","reason":"说明观察到的行为，不作推测"}],"items":[{"p":0,"level":1,"line":2,"anchor":"正文连续短片段","reason":"已说明：具体行为；未说明：缺失的要点","check":"可选的反向核对提示"}]}。',
                {points:points.map(p=>({...p,group:dimension(p)})),notes,job:criteria.title,jd:criteria.jd,resume:redact(a.resume,a.profile),
                  standard:criteria.standard||rubric,topics:criteria.topics,lines:lines.map(({line,quote,speaker,source,question,inferable})=>({line,quote,speaker:inferable?null:speaker,source,question,inferable}))},timing,key
              )
              if(infer){
                inferred=verifiedSpeakers(lines,result.inferred)
                if(inferred.length){
                  lines=split(text,notes,candidateLabel,inferred)
                  items=local(points,text,notes,candidateLabel,inferred)
                }
              }
              const checked=verifyFindings(items,lines,result.items)
              extraRows=result.discoveries
              items=checked.items
              accepted=checked.accepted
              mode=accepted===items.length?"DeepSeek":accepted?"DeepSeek + 本地校验":"本地规则"
              if(accepted<items.length)msg="DeepSeek 采用 "+accepted+"/"+items.length+" 项，其余按本地规则处理。"
            }catch(err){
              const e=err instanceof Error?err:null
              const status=e?.message.match(/模型请求失败（\d+）/)?.[0]
              const reason=e?.name==="TimeoutError"?"请求超时":status||(/无效格式/.test(e?.message||"")?"返回格式异常":"请求失败")
              msg="DeepSeek "+reason+"，本次使用本地规则。"
            }
          }
        }
        const speakerCount=lines.filter(x=>x.speaker&&x.source.includes("转录")).length
        if(!lines.some(x=>x.speaker))return fail((called&&mode!=="本地规则"?"DeepSeek 已检查转录。":msg)+"未能可靠区分发言人，未提取回答。",422)
        if(!speakerCount&&lines.some(x=>x.inferable))msg+=" 未识别到转录中的候选人，本次只分析了笔记或摘要。"
        a.review={
          text,notes,candidateLabel,material,items,mode,inferred,discoveries:discoveries(lines,extraRows,items),
          analysis:{speakerCount,accepted,called,message:msg,timing:called?{...timing,totalMs:Math.round(performance.now()-started)}:undefined},
          feedback:a.task?summary(points,items,notes,d.style):report(points,items,notes,text),
          confirmed:false
        }
        if(a.task)a.review=refresh(points,a.review,d.style)
      } else if (b.op === "save") {
        const prev = a.review,
          confirmed = b.confirmed === true;
        if (prev?.text !== text || !!prev.notes!==notes || (prev.candidateLabel||"")!==candidateLabel) {
          if (confirmed) return fail("材料已变化，请重新分析。");
          a.review = {
            text,notes,candidateLabel,material,
            items: [],
            mode: "",
            feedback: "",
            confirmed: false,
          };
        } else {
          const updates = z
            .array(
              z.object({
                quote: z.string(),
                level: z.number().int().min(0).max(3),
                reason: z.string().trim().max(800),

              }),
            )
            .length(prev.items.length)
            .parse(b.items);
          const items = prev.items.map((f, n) => ({
            ...f,check:f.level===updates[n].level&&f.reason===updates[n].reason&&updates[n].quote?f.check:undefined,otherLine:updates[n].quote?f.otherLine:undefined,
            ...updates[n],
            quote: updates[n].quote ? f.quote : "",
            line: updates[n].quote ? f.line : 0,
          }));
          if (items.some((x) => x.level !== 0 && !safe(text, x,notes,candidateLabel,prev.inferred)))
            return fail("判断必须有对应引用。");
          const feedback = z.string().max(60000).parse(b.feedback);
          if (
            confirmed &&
            (!items.length || !feedback.trim() || items.some((x) => !x.reason))
          )
            return fail("请先完成分析并填写反馈。");
          const scores=z.array(z.number().int().min(0).max(5)).length(3).default([0,0,0]).parse(b.scores)
          const decision=z.enum(["","通过","不通过","待定"]).default("").parse(b.decision)
          if(confirmed&&(!decision||scores.includes(0)))return fail("请由面试官填写三项评分和结论。")
          const rationale=z.array(z.string().max(500)).length(3).default(["","",""]).parse(b.rationale)
          const sections=z.array(z.string().max(12000)).length(5).optional().parse(b.sections)
          const custom=z.array(z.boolean()).length(5).optional().parse(b.custom)
          if(prev.sections&&!sections)return fail("请刷新后使用新版反馈表单")
          if(confirmed&&sections?.some(s=>!s.trim()))return fail("请补齐反馈栏目")
          a.review = { ...prev, items, feedback:sections?body(sections):feedback, sections,custom,confirmed,scores,decision,rationale };
        }
      } else return fail("未知操作");
      s.review=a.review
      s.revision=(s.revision||0)+1
    }
    await save(id, rev, d);
    const response=reply(id, rev + 1, d, msg, extra)
    if(timing.attempts){
      const total=Math.round(performance.now()-started)
      response.headers.set("Server-Timing","deepseek;dur="+timing.modelMs+", server;dur="+total+", attempts;desc=\""+timing.attempts+"\"")
    }
    return response
  } catch (e) {
    return fail(
      e instanceof z.ZodError
        ? "请检查必填资料或文本长度。"
        : "保存失败，请检查连接或刷新页面。",
      409,
    );
  }
}
