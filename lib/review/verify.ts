import {reasonGroups} from "./perspective"
import {z} from "zod"
import type {Finding} from "./evidence"
import type {split} from "../materials/transcript"

// Compact citations must match the specified speaker's answer verbatim.
// Always render the full original row, including negation and attribution.
const citation = {quote:z.string().nullish(),anchor:z.string().trim().min(1).max(24).optional()}
function matchesRow(row:{quote:string;body:string},ref:{quote?:string|null;anchor?:string}){
  if(ref.quote!=null && ![row.quote,row.body].includes(ref.quote.trim()))return false
  if(ref.anchor===undefined)return !!ref.quote?.trim()
  const body=row.body.trim()
  return !!body && ref.anchor.length>=Math.min(6,body.length) && body.includes(ref.anchor)
}
const item = z.object({
  p:z.number().int(), level:z.number().int().min(0).max(3),
  line:z.number().int().nullish(), otherLine:z.number().int().nullish(),
  check:z.string().trim().max(100).optional().catch(undefined),
  proofs:z.array(z.object({claim:z.string().trim().min(1).max(300),line:z.number().int().positive(),excerpt:z.string().trim().min(1).max(120)})).max(8).optional().catch(undefined),
  ...citation, reason:z.string().trim().min(1).max(800)
})

// The model interprets answers. Only verifiable original lines may become citations.
export function verifyFindings(base:Finding[],rows:ReturnType<typeof split>,raw:unknown[]){
  const replies=raw.map(x=>item.safeParse(x)).flatMap(x=>x.success?[x.data]:[])
  const items=base.map((f):Finding=>{
    const matches=replies.filter(x=>x.p===f.p)
    const fallback=(why:string)=>({...f,fallback:why})
    if(matches.length!==1)return fallback(matches.length?"模型重复返回同一考点":"模型缺少该项或格式异常")
    const x=matches[0]
    if(x.level===0){
      if(x.line||x.otherLine||x.anchor||x.quote?.trim())return fallback("未覆盖的判断与引用不一致")
      return {p:f.p,level:0,line:0,quote:"",reason:x.reason}
    }
    const row=rows[(x.line||0)-1]
    if(!row?.speaker)return fallback("引用行缺失或发言人不符")
    const other=x.otherLine?rows[x.otherLine-1]:undefined
    if([row,other].some(r=>r?.question!==undefined&&r.question!==f.p))return fallback("笔记属于其他问题")
    if(!matchesRow(row,x))return fallback("引文与原文不一致")
    if(x.otherLine&&x.otherLine!==row.line&&!rows[x.otherLine-1]?.speaker)return fallback("对照行缺失或发言人不符")
    const groups=reasonGroups(x.reason)
    const claims=[...groups.shown,...groups.conflict,...groups.note]
    const proofs:NonNullable<Finding["proofs"]>=[]
    for(const proof of x.proofs||[]){
      const source=rows[proof.line-1]
      if(!source?.speaker || ![row.line,other?.line].includes(proof.line))continue
      const claim=claims.find(t=>t.replace(/[。！？]+$/,"")===proof.claim.replace(/^(已说明|有出入|判断边界)[：:]\s*/,"").replace(/[。！？]+$/,""))
      if(!claim||proof.excerpt.length<Math.min(6,source.body.length)||!source.body.includes(proof.excerpt)||!source.quote.includes(proof.excerpt)||source.quote.indexOf(proof.excerpt)!==source.quote.lastIndexOf(proof.excerpt))continue
      if(!proofs.some(p=>p.claim===claim&&p.line===proof.line&&p.excerpt===proof.excerpt))proofs.push({...proof,claim})
    }
    if(!proofs.length&&claims.length===1&&x.anchor&&row.quote.includes(x.anchor)&&row.quote.indexOf(x.anchor)===row.quote.lastIndexOf(x.anchor)&&!x.proofs?.length)
      proofs.push({claim:claims[0],line:row.line,excerpt:x.anchor})
    return {p:f.p,level:x.level,line:row.line,quote:row.quote,reason:x.reason,
      ...(proofs.length?{proofs}:{}),
      ...(x.check&&!/评分|录用|通过面试|淘汰|建议给|[1-5]分/.test(x.check)?{check:x.check}:{}),
      otherLine:x.otherLine&&x.otherLine!==row.line?x.otherLine:undefined}
  })
  const accepted=items.filter(f=>!f.fallback).length
  return {items,accepted}
}

const extra=z.object({
 group:z.enum(["专业能力","潜力素质","价值观"]),line:z.number().int().positive(),
 ...citation,reason:z.string().trim().min(1).max(240)
})
export function discoveries(rows:ReturnType<typeof split>,raw:unknown,items:Finding[]){
 const seen=new Set(items.flatMap(i=>[i.line,i.otherLine]))
 if(!Array.isArray(raw))return []
 return raw.flatMap(x=>{
   const v=extra.safeParse(x)
   if(!v.success)return []
   const {group,line,reason}=v.data
   const row=rows[line-1]
   if(seen.has(line)||!row?.speaker||!matchesRow(row,v.data))return []
   seen.add(line)
   return [{group,line,reason}]
 }).slice(0,3)
}
