import {reasonGroups} from "./perspective"
import type {Point} from "../domain"
import type {Review} from "./evidence"
import {split} from "../materials/transcript"
import {dimension,dimensions} from "../preparation/planning"

export const headings=["综合评价",...dimensions,"待核实事项"]
export const noRisk="暂无明确待核实事项。"
function sentence(t:string){return /[。！？!?]$/.test(t)?t:t+"。"}
export function sections(points:Point[],r:Review,style="简洁"){
 const lines=split(r.text,!!r.notes,r.candidateLabel,r.inferred)
 const linked=r.items.filter(f=>f.level&&f.quote&&points[f.p])
 const detailed=style==="详实"
 const conflicts:string[]=[],gaps:string[]=[]
 const details=dimensions.map((d,i)=>{
   const group=linked.filter(f=>dimension(points[f.p])===d)
   const manual=r.rationale?.[i]?.trim()
   const findings:string[]=[]
   for(const f of group){
     const g=reasonGroups(f.reason)
     const name=points[f.p].name
     const source=lines[f.line-1]?.source||"面试记录"
     const origin=source.includes("笔记")?"面试笔记":source
     const text=g.shown[0]||g.note[0]
     if(f.level===3||g.conflict.length){
        conflicts.push(name+"："+sentence(g.conflict[0]||g.note[0]||"请核对相关说法"))
     }else if(f.level===1||g.missing.length){
        gaps.push(name+"："+sentence(g.missing[0]||f.check||"还需核实具体行动和结果"))
     }
     if(text&&!(f.level===3&&!g.shown.length)){
       const limit=g.note[0]&&g.shown.length?sentence(g.note[0]):""
       findings.push("据"+origin+"，"+sentence(text)+limit)
     }
   }
   const reason=manual?sentence(manual):""
   if(r.insufficient?.[i])return "现有证据不足，暂不评分。"+reason
   const selected=findings.slice(0,detailed?5:manual?0:1)
   return [reason,...selected].filter(Boolean).join("\n")||(group.length?"相关说法仍需核实。":"本次记录缺少可核对的相关证据。")
 })
 const rated=dimensions.map((d,i)=>({d,n:r.insufficient?.[i]?0:r.scores?.[i]||0})).filter(x=>x.n)
 const band=(min:number,max:number)=>rated.filter(x=>x.n>=min&&x.n<=max).map(x=>x.d).join("、")
 const strong=band(4,5),met=band(3,3),low=band(1,2)
 const overview=[strong&&strong+"超过岗位要求。",met&&met+"达到岗位要求。",low&&low+"尚未达到岗位要求。",
 dimensions.some((_,i)=>r.insufficient?.[i])?"部分维度证据不足，已暂缓评分。":"",
 rated.length<3&&dimensions.some((_,i)=>!r.scores?.[i]&&!r.insufficient?.[i])?"部分维度尚未评分。":""].join("")
 const unique=Array.from(new Set([...conflicts,...(detailed?gaps:gaps.slice(0,Math.max(0,2-conflicts.length)))]))
 return [overview,...details,unique.length?unique.join("\n"):noRisk]
}
export function body(parts:string[]){
 return ["一、综合评价",parts[0].trim(),"","二、分维度评价",...dimensions.map((d,i)=>d+"："+parts[i+1].trim()),...(parts[4].trim()&&parts[4].trim()!==noRisk?["","三、待核实事项",parts[4].trim()]:[])].join("\n")
}
export function refresh(points:Point[],r:Review,style="简洁"):Review{
 const parts=sections(points,r,style).map((v,i)=>r.custom?.[i]?r.sections?.[i]??v:v)
 return {...r,sections:parts,feedback:body(parts)}
}
export function complete(title:string,r:Review){
 return [title,dimensions.map((d,i)=>d+" "+(r.insufficient?.[i]?"证据不足":(r.scores?.[i]||"未评")+" / 5")).join("　"),"结论："+(r.decision||"未填"),"",r.feedback].join("\n")
}
