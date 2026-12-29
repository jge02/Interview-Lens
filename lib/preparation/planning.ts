import {Entry, Job, labels, roles, Point, Profile, Session} from "../domain"
import {levels, prompts, split} from "../review/evidence"
import {questions} from "../materials/resume"

export const dimensions=["专业能力","潜力素质","价值观"]
export const focuses=["基本条件、求职动机和实际经历","专业能力、个人贡献和成果验证","业务结果、决策取舍与跨轮疑点"]
export const blankSession=():Session=>({points:[],mode:""})
// Use the behavior being tested, not the project context. Respect user-set categories.
export function evidenceDimension(group:string,text:string){
 if(group!=="价值观")return group
 if(/诚信|如实|隐瞒|担当|担责|承担责任|主动.{0,6}(告知|上报|披露|报告|同步|承认)|披露|职业道德|利益冲突|坚守|底线|违规|造假|拒绝.{0,5}(上线|发布)|责任.{0,6}(归属|承担)|承认.{0,5}(错误|失误)|用户权益|告知.{0,6}(风险|客户)|上报.{0,6}(风险|故障)/.test(text))return group
 if(/学习迁移|学习能力|适应变化|自我改进|主动学习|跨团队协作|沟通能力/.test(text))return "潜力素质"
 if(/接口|测试|单测|压测|文档|性能|架构|排查|技术方案|代码|算法|数据库|缓存|高并发|吞吐|延迟|P\d{2}|部署|调用链|消息队列|微服务|对账|重试|幂等|补偿任务|框架|评测|准确率|指标口径|检索|调优|模型训练|数据结构|SQL|Java|Kafka|Redis|API\b/i.test(text))return "专业能力"
 return group
}
export function dimension(p:Point){
 const group=p.group==="软性技能"?"潜力素质":p.group==="硬性技能"?"专业能力":p.group
 return p.fixed||p.criterion?group:evidenceDimension(group,p.name+" "+p.ask)
}
export const status=(s:Session)=>s.review?.confirmed?"已确认":s.review?.items.length?"待核对":(s.review?.text||s.memo?.trim()||s.answers?.some(x=>x.trim()))?"已记录":s.imported?"有反馈":s.points.length&&!s.direct?"已备题":"未开始"
export function nextRound(a:Entry){
 const i=a.current||0
 return i<2&&a.sessions?.[i]?.review?.confirmed&&status(a.sessions[i+1])==="未开始"?i+1:i
}
export function selectRound(a:Entry,i:number){
 const s=a.sessions![i]
 a.current=i;a.job.points=s.points;a.review=s.review;a.mode=s.mode
}
export const revision=(sessions:Session[],i:number)=>sessions.slice(0,i).map(s=>s.revision||0)
export const outdated=(sessions:Session[],i:number)=>!!sessions[i].basedOn&&String(sessions[i].basedOn)!==String(revision(sessions,i))
const topics:[string,RegExp][]=[
 ["个人职责",/职责|分工|独立|主导|负责|贡献/],["指标口径",/指标|准确率|测试|结果验证|样本|效果评估|%|口径/],
 ["技术架构",/技术|检索|代码|架构|编程|工程实现/],["协作沟通",/业务沟通|团队|协作|沟通|协调|分歧/],
 ["求职动机",/求职|动机|职业规划/],["主动改进",/主动|改进/],["责任担当",/责任|失误|担当|风险/],
 ["工作取舍",/取舍|决策|权衡/],["业务结果",/上线|业务结果|交付/],["学习迁移",/学习|迁移/]]
export function topic(name:string){return topics.find(([,r])=>r.test(name))?.[0]||name}
export function history(sessions:Session[],i:number){
 return sessions.slice(0,i).flatMap((s,k)=>{
   const round=labels[k]
   const review=s.review
   const rows=review?.items.map(f=>({
      round,name:topic(s.points[f.p].name),level:f.level,
      type:review.notes?"笔记":"转录",quote:f.quote,
      more:f.otherLine?split(review.text)[f.otherLine-1]?.quote:""
   }))||[]
   // Free-form feedback may contain conclusions. Only expose topic flags, never its raw text.
   const imported=topics.filter(([,r])=>r.test(s.imported||"")).map(([name])=>({round,name,level:-1,type:"Moka 提及",quote:"",more:""}))
   return [...rows,...imported]
 })
}
export function context(sessions:Session[],i:number,focus:string){
 const rows=history(sessions,i)
 return {round:labels[i],interviewer:roles[i],focus:focus||focuses[i],
   history:rows.map(r=>({...r,quote:r.quote.slice(0,350),more:r.more?.slice(0,250),status:r.level<0?"仅提及，未经验证":levels[r.level]}))}
}
export function plan(job:Job,resume:string,profile:Profile,sessions:Session[],i:number,focus:string,direct=false):Point[]{
 const base:Point[]=prompts(job,resume,questions(job,resume,profile))
 const make=(name:string,group:string,ask:string,tip:string,priority=1):Point=>({name,group,ask,tip,priority,source:""})
 const motivation=make("求职动机",dimensions[1],"为什么选择"+job.title+"？请结合一项岗位职责和以往经验说明。","了解岗位理解、实际动机及准备过程。")
 const initiative=make("主动改进",dimensions[1],"讲一次没有人安排，你自己发现问题并推动改进的经历。","问题来源、个人行动和可核实的变化。")
 const results=make("业务结果",dimensions[0],"项目交付后由谁持续使用？你怎样确认业务效果？","上线范围、使用反馈和持续观察记录。")
 const learning=make("学习迁移",dimensions[1],"举例说明你如何学会一项新方法，并用于实际工作。","说明学习路径、应用过程和结果。",2)
 const pool=[...base,motivation,initiative,results,learning]
 const historyRows=history(sessions,i)
 const tech=make("技术架构",dimensions[0],"如何设计检索与生成流程？","核对检索、排序、模型生成与实际贡献。")
 const aiJob=/算法|RAG|大模型|机器学习|AI应用/i.test(job.title+job.jd)
 const favorites=direct?[base[0],base[1],base[2].name==="岗位情境"&&aiJob?tech:base[2],base[3],initiative,results,base[4],base[5]]:i===0?[motivation,base[0],base[1],base[3],base[4],learning]:i===1?base:[results,base[5],initiative,base[4],base[3],base[1]]
 const order=[...new Set([...favorites,...pool])]
 const ranked=order.map((p,n)=>{
   const previous=historyRows.filter(r=>r.name===topic(p.name))
   const latest=previous.filter(r=>r.level>=0).at(-1)||previous.at(-1)
   const mismatch=previous.some(r=>r.level===3)&&previous.some(r=>r.level===2)
   const chosen=focus&&topic(focus)===topic(p.name)
   const gap=latest&&latest.level!==2
   const why=mismatch?"前轮证据存在差异，需核对场景和责任范围":latest?latest.round+" · "+(latest.level<0?"历史反馈仅提及，缺少原话":levels[latest.level]):i?"前轮未找到该项证据":focuses[i]
   const priority=direct?p.priority:chosen||mismatch||latest?.level===3?1:latest?.level===2?3:n<2?1:n<5||gap?2:3
   const rank=n+(chosen?-40:0)+(mismatch?-25:latest?.level===3?-20:gap?-10:latest?.level===2?30:0)
   return {...p,why:direct?"按已有记录核对，未要求预先出题":why,priority,rank}
 })
 if(direct)return ranked.slice(0,favorites.length)
 ranked.sort((x,y)=>x.rank-y.rank)
 const picked=ranked.slice(0,6)
 for(const group of dimensions)if(!picked.some(x=>x.group===group)){
   const replacement=ranked.find(x=>x.group===group)
   const slot=[...picked].reverse().find(x=>picked.filter(y=>y.group===x.group).length>1)
   if(replacement&&slot)picked[picked.indexOf(slot)]=replacement
 }
 if(focus&&!topics.some(([,rx])=>rx.test(focus))){
   const target=picked[0]
   target.ask="结合「"+focus.slice(0,80)+"」，"+target.ask
   target.why="本轮自定义重点 · "+target.why
 }
 const sorted=picked.sort((a,b)=>a.priority!-b.priority!)
 return sorted.map((p,k)=>({...p,priority:k===5&&p.priority!==1?3:p.priority}))
}
