import {usefulSpeech} from "../live/live"
import type {InterviewRecord,Session} from "../domain"
import {materialType,transcript} from "./transcript"
export function recordsFor(session:Session):InterviewRecord[]{
 if(session.records)return session.records
 const raw=session.review?.material??session.review?.text
 if(!raw?.trim())return []
 const kind=session.review?.notes?(/AI\s*(摘要|总结)/.test(raw)?"AI 摘要":"会议笔记"):materialType(raw)
 return [{id:"legacy",name:"原面试记录",kind,body:raw,version:1}]
}
export function importRecord(name:string,body:string,kind?:string):InterviewRecord{
 const type=kind==="AI 摘要"||kind==="会议笔记"||kind==="面试转录"?kind:materialType(body)
 return {id:crypto.randomUUID(),name:name||type,kind:type,body,version:1}
}
export const turnPattern=/^(\s*(?:\[\d\d?:\d\d(?::\d\d)?\]\s*)?)(面试官|待核对|候选人|interviewer)(\s*[:：]\s*)(.*)$/i
function effectiveLines(record:InterviewRecord){
 return record.body.split(/\r?\n/).map((line,i)=>({line,i})).filter(({line})=>{
  if(record.kind!=="实时转录")return true
  const m=line.match(turnPattern)
  return !m||usefulSpeech(m[2],m[4])
 })
}
export function visibleRecord(record:InterviewRecord){
 return record.kind==="实时转录"?effectiveLines(record).map(x=>x.line).join("\n"):record.body
}
export function analysisInput(record:InterviewRecord){
 const notes=record.kind==="会议笔记"||record.kind==="AI 摘要"
 let text=visibleRecord(record)
 if(notes&&!/^【(AI 摘要|会议笔记|随手记|逐题笔记 \d+)】/m.test(text))text="【"+record.kind+"】\n"+text
 if(!notes&&!transcript(text).count){
  // Treat a lone automatic mic label as unknown only in the analysis copy.
  // Explicit role corrections and the original recording remain unchanged.
  const fixed=new Set(record.manual)
  text=effectiveLines(record).map(({line,i})=>fixed.has(i)?line:line.replace(turnPattern,(_,time,role,sep,body)=>
    role==="候选人"?line:time+"发言人1"+sep+body)).join("\n")
 }
 return {text,notes}
}
export function reportSource(s:Session){
 return s.review?.recordId||(s.review?.items.length?"legacy":"")
}
export function currentSource(s:Session,r:InterviewRecord){
 return reportSource(s)===r.id&&(s.review?.recordVersion??1)===r.version
}
