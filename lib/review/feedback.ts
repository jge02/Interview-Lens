import {method,methods} from "../preparation/methods"
import type {Point} from "../domain"
import type {Review} from "./evidence"
import {split} from "../materials/transcript"
import {dimension,dimensions} from "../preparation/planning"

export const headings=["综合评价",...dimensions,"待核实事项"]
export function sections(points:Point[],r:Review,style="简洁"){
 const lines=split(r.text,!!r.notes,r.candidateLabel,r.inferred)
 const linked=r.items.filter(f=>f.level&&f.quote)
 const names=(list:typeof linked)=>Array.from(new Set(list.map(f=>points[f.p].name))).join("、")
 const supported=linked.filter(f=>f.level===2)
 const limited=linked.filter(f=>f.level===1)
 const uncertain=linked.filter(f=>f.level===3)
 const overview=[
   supported.length?"本次回答能支持"+names(supported)+"方面的判断。":"",
   limited.length?names(limited)+"方面仅有部分依据。":"",
   uncertain.length?names(uncertain)+"存在待核实的说法。":""
 ].join("")||"本次记录未提供足够依据，暂无法形成综合判断。"
 const details=dimensions.map((d,i)=>{
   const group=linked.filter(f=>dimension(points[f.p])===d)
   const findings=[3,2,1].flatMap(level=>group.filter(f=>f.level===level).slice(0,style==="详实"?5:1))
   const statements=findings.map(f=>{
     const origins=Array.from(new Set([f.line,f.otherLine].flatMap(n=>n?[lines[n-1]?.source||""].map(x=>x.includes("AI 识别")?x:x.includes("转录")?"转录":x==="AI 摘要"?"AI 摘要":"面试笔记"):[])))
     return points[f.p].name+"（据"+origins.join("与")+"）："+f.reason.trim().replace(/[。；]+$/,"")+"。"
   })
   return [r.rationale?.[i]?.trim(),...statements].filter(Boolean).join(" ")||"本次记录缺少可核对的相关证据。"
 })
 const open=[...uncertain,...limited].map(f=>{
   const point=points[f.p]
   const check=methods[method(point.name)]||point.tip||"补充具体行动和结果。"
   return point.name+"："+check.replace(/[。；]+$/,"")+"。"
 })
 const missing=r.items.filter(f=>!f.level||!f.quote)
 if(missing.length)open.push("现有记录未覆盖"+names(missing)+"。")
 return [overview,...details,open.length?open.map((x,i)=>(i+1)+". "+x).join("\n"):"暂无明确待核实事项。"]
}
export function body(parts:string[]){
 return ["一、综合评价",parts[0].trim(),"","二、分维度评价",...dimensions.map((d,i)=>d+"："+parts[i+1].trim()),"","三、待核实事项",parts[4].trim()].join("\n")
}
export function refresh(points:Point[],r:Review,style="简洁"):Review{
 const parts=sections(points,r,style).map((v,i)=>r.custom?.[i]?r.sections?.[i]??v:v)
 return {...r,sections:parts,feedback:body(parts)}
}
export function complete(title:string,r:Review){
 return [title,dimensions.map((d,i)=>d+" "+(r.insufficient?.[i]?"证据不足":(r.scores?.[i]||"未评")+" / 5")).join("　"),"结论："+(r.decision||"未填"),"",r.feedback].join("\n")
}
