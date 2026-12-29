import type {Job,Point} from "../domain"
import {containsTerm,type Overview} from "./overview"

export const questionKey=(s:string)=>s.toLowerCase().replace(/[\s，。！？、,.?!：:；;]/g,"")
function similar(a:string,b:string){
  const simplify=(s:string)=>questionKey(s).replace(/请问|请介绍|能否|你们?|是否|有没有|会不会|使用过?|实际|相关|的|吗|过|有|会|开发经验|工作经验|经验/g,"")
  const x=simplify(a),y=simplify(b)
  return questionKey(a)===questionKey(b)||!!x&&x===y
}
export function outline(job:Job,generated:Point[],overview?:Overview,direct=false){
  const fixed:Point[]=[]
  for(const {ask,group,axis} of job.required||[]){
    const text=ask.trim()
    if(!text||fixed.some(p=>questionKey(p.ask)===questionKey(text)))continue
    fixed.push({ask:text,group,...(axis?{axis}:{}),name:text.length>18?text.slice(0,17)+"…":text,priority:1,
      fixed:true,source:"",why:"岗位要求每次核实此项。",tip:"记录具体经历、个人负责的部分和结果。"})
  }
  const points=[...fixed]
  const pool=generated.filter((p,i)=>!fixed.some(q=>similar(q.ask,p.ask))&&!generated.slice(0,i).some(q=>similar(q.ask,p.ask)))
  const topics=job.topics||[]
  const matches=(p:Point,t:string)=>containsTerm(p.name+" "+p.ask,t)
  // Keep the original ranking unless the job explicitly changes the mix.
  if(direct)points.push(...pool.slice(0,30-fixed.length))
  else if(fixed.length||topics.length){
    while(points.length<6&&pool.length){
      const rank=(p:Point)=>(points.some(q=>q.group===p.group)?0:5)
        +topics.filter(t=>matches(p,t)&&!points.some(q=>matches(q,t))).length*4-(p.priority||2)
      pool.sort((a,b)=>rank(b)-rank(a))
      const next=pool.shift()!
      points.push(next)
    }
    points.splice(fixed.length,points.length,...points.slice(fixed.length).sort((a,b)=>(a.priority||2)-(b.priority||2)))
  }else points.push(...pool)
  if(!overview)return {points,overview}
  // The model indexes generated questions. Fixed questions and de-duplication
  // change those positions; never reuse an old index in the final outline.
  const remap=generated.map(target=>{
    const exact=points.indexOf(target)
    return exact>=0?exact:points.findIndex(p=>similar(p.ask,target.ask))
  })
  const fit=overview.fit.map(row=>{
    const linked=row.question===undefined?-1:remap[row.question]??-1
    const i=linked>=0?linked:points.findIndex(p=>matches(p,row.need))
    return {...row,question:i<0?undefined:i}
  })
  const experience=overview.experience?.map(e=>({...e,questions:[...new Set(e.questions.map(i=>remap[i]).filter(i=>i>=0))]}))
  return {points,overview:{...overview,fit,experience}}
}
