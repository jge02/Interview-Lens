import type {Job,Point} from "../domain"
import {dimensions,dimension} from "../preparation/planning"
import {local} from "../review/evidence"
import {formatTurns,type Turn} from "./live"

export function criteriaPoints(job:Job):Point[]{
 return dimensions.flatMap((group,i)=>[...new Set((job.criteria?.[i]||"").split(/[，,、；;\n]/).map(s=>s.trim()).filter(Boolean))].map(name=>({
  name,group,criterion:true,priority:2,ask:"请讲一次最能体现「"+name+"」的经历，你具体做了什么，最后怎样？",
  source:"",tip:"核对当时的限制、本人采取的行动和实际结果。",why:"预设考察点"
 })))
}
export type Citation={i:number;anchor:string;level:number}
export function coverage(points:Point[],rows:Turn[],citations:Citation[]=[]){
 const confirmed=rows.filter(r=>r.role==="候选人"&&r.text.trim()&&!r.text.includes("转写失败"))
 const hits=local(points,formatTurns(confirmed))
 const locked=points.some(p=>p.axis)
 const explicit=points.some(p=>p.criterion)
 return points.flatMap((pt,i)=>{
  if(explicit&&!pt.criterion&&(locked||!pt.fixed))return []
  const f=hits[i]
  const link=citations.find(c=>c.i===i&&c.anchor.trim().length>=6)
  const exact=link?confirmed.filter(t=>t.text.includes(link.anchor)):[]
  const linked=exact.length===1?exact[0]:undefined
  const row=linked||confirmed[f.line-1]
  const asked=rows.some(r=>r.role==="面试官"&&(r.text.includes(pt.name)||r.text.includes(pt.ask.slice(0,14))))
  const hypothetical=row&&/假如|如果|假设|我会先|我可能会/.test(row.text)
  const level=(linked?link?.level:f.level)===2&&!hypothetical?2:row||asked&&!pt.axis?1:0
  const prompt=pt.axis?(row?"关于「"+pt.axis+"」，你亲自采取了什么行动，最后有哪些可验证的变化？":pt.ask):f.level===3?"刚才提到的两个说法分别对应什么时期和范围？":
    asked&&!row?"换一段经历，能举一个与「"+pt.name+"」有关的具体例子吗？":
    row?"关于「"+pt.name+"」，哪一步由你亲自决定？后来怎么验证效果？":pt.ask
  return [{i,pt,group:dimension(pt),level,row,prompt,asked,reason:linked?"依据候选人原话匹配，请核对实际分工和结果。":f.reason}]
 })
}
export function orderCore(points:Point[]){
 const order=points.map((_,i)=>i)
 if(points.some(p=>p.slot!==undefined))return order.sort((a,b)=>(points[a].slot??99)-(points[b].slot??99))
 const fixed=order.filter(i=>points[i].fixed)
 const picks=[...fixed]
 for(const group of dimensions){
  if(picks.length>=6)break
  const i=order.find(i=>points[i].criterion&&dimension(points[i])===group)
  if(i!==undefined)picks.push(i)
 }
 return [...picks,...order.filter(i=>!picks.includes(i))]
}

// Never let an overlapping request or an unverified quote erase a stronger hit.
export function mergeCitations(old:Citation[],fresh:Citation[],rows:Turn[],count:number){
 const result=new Map(old.map(c=>[c.i,c]))
 for(const c of fresh){
  if(!Number.isInteger(c.i)||c.i<0||c.i>=count||![1,2].includes(c.level)||c.anchor.trim().length<6)continue
  const matches=rows.filter(r=>r.role==="候选人"&&!r.text.includes("转写失败")&&r.text.includes(c.anchor))
  if(matches.length!==1)continue
  const level=/假如|如果|假设|我会先|我可能会/.test(matches[0].text)?1:c.level
  if(level>=(result.get(c.i)?.level??0))result.set(c.i,{...c,level})
 }
 return [...result.values()]
}
