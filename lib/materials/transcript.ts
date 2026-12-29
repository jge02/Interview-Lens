// Keep the original (one-based) physical lines for citations, including blank lines.
const clock=/^(?:\[|【|\()?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?(?:\]|】|\))?\s*/
const nameKey=(s:string)=>s.trim().replace(/\s+/g," ").toLowerCase()
const candidate=/^(候选人|应聘者|应聘人|受访者|求职者|面试者|candidate|interviewee)$/i
const interviewer=/^(面试官|面试人|提问者|主持人|HR|interviewer)\s*[A-Z0-9甲乙丙一二三]*$/i
const metadata=/^(时间|日期|岗位|职位|姓名|简历|备注|说明|面试时间|面试岗位|时长|部门|会议主题|纪要|摘要|小结|记录|地点|提问|问题|总结|反馈|评价|面试轮次|面试时长)$/
const labelPattern=/^[\p{L}\p{N}·._\- ]{1,40}$/u
function parse(quote:string,i:number){
  const raw=quote.trim()
  const str=raw.replace(clock,"").replace(/^([^:：]{1,40}?)\s+(?:\[|【|\()?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?(?:\]|】|\))?\s*[:：]?\s*/,"$1：")
  const m=str.match(/^(?:【([^】]{1,40})】|\[([^\]]{1,40})\])\s*[:：]?\s*(.*)$/u)
    ||str.match(/^([^:：]{1,64})\s*[:：]\s*(.*)$/u)
  const prefix=(m?.[1]||m?.[2]||"").trim()
  const label=prefix.replace(/\s*(?:\[|【|\()?\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?(?:\]|】|\))?$/,"").trim()
  const value=m?m[m.length-1].trim():""
  return {line:i+1,quote:raw,label,key:nameKey(label),value}
}

function block(text:string,notes=false,selected=""){
  const parts=text.split(/\r\n?|\n/).map(parse)
  const labels=new Map<string,string>()
  for(const r of parts)if(r.value&&labelPattern.test(r.label)&&!metadata.test(r.label))labels.set(r.key,r.label)
  const named=new Set<string>(),blocked=new Set<string>(),headers=new Set<number>()
  for(const r of parts){
    if(interviewer.test(r.label))blocked.add(r.key)
    if(!candidate.test(r.label)&&!interviewer.test(r.label))continue
    const alias=nameKey(r.value)
    if(alias&&labels.has(alias)&&alias!==r.key&&!candidate.test(alias)&&!interviewer.test(alias)){
      headers.add(r.line)
      if(interviewer.test(r.label))blocked.add(alias)
      else named.add(alias)
    }
  }
  const choices=[...labels].filter(([k])=>!blocked.has(k)&&!candidate.test(k)).map(([,v])=>v)
  const selectedKey=nameKey(selected)
  let previous=""
  const rows=parts.map(({line,quote,key,label,value})=>{
    const heading=quote.replace(clock,"").replace(/\s*\d{1,2}:\d{2}(?::\d{2})?\s*$/,"").replace(/[:：]\s*$/,"").trim()
    const roleOnly=!value&&(candidate.test(heading)||interviewer.test(heading)||/^(?:说话人|发言人|speaker)\s*[\w一二三四甲乙丙]+$/i.test(heading))
    const continuation=previous
    if(quote&&!/-->|^\d+$/.test(quote))previous=roleOnly?heading:""
    const blockedContinuation=!label&&interviewer.test(continuation)
    const knownContinuation=!notes&&!label&&candidate.test(continuation)&&!!quote&&!/-->|^\d+$/.test(quote)&&!roleOnly
    const speech=!!value&&!headers.has(line)&&!blocked.has(key)&&labels.has(key)
    const speaker=notes?!!quote&&!blocked.has(key)&&!headers.has(line)&&!/^(提问|问题)\s*[:：]/.test(quote)&&!/[?？]$/.test(quote):
      knownContinuation||speech&&(candidate.test(label)||(selectedKey?key===selectedKey:named.size===1&&named.has(key)))
    // Only unresolved transcript lines can be proposed by the model.
    const inferable=!notes&&!speaker&&!roleOnly&&!blockedContinuation&&!selectedKey&&!headers.has(line)&&!blocked.has(key)
      &&!metadata.test(label)&&!interviewer.test(label)&&(!named.size||!labels.has(key))
      &&!/(?:面试官|面试人|主持人|提问者|招聘方|采访者|interviewer|^\s*(?:HR|Q|问)\s*[:：|])/i.test(quote)
      &&!/\?|？|-->|^WEBVTT|^【.*】$|^[-_═]+$/i.test(quote)
      &&/[\p{L}]{2}/u.test(quote.replace(clock,"").replace(/^(?:说话人|发言人|speaker)\s*[\w一二三四]*\s*/i,""))
    return {line,quote,speaker,body:speaker&&!notes&&!knownContinuation?value:quote,...(inferable?{inferable:true}:{})}
  })
  const automatic=named.size===1?labels.get([...named][0]):undefined
  return {rows,choices,automatic:automatic&&choices.includes(automatic)?automatic:"",count:rows.filter(x=>x.speaker).length}
}

const marker=/^【(面试转录|会议转录|AI 摘要|会议笔记|随手记|逐题笔记 \d+|提纲笔记 \d+)】$/
export function combine(material:string,answers:string[],memo="",previous=""){
 const label=/^【提纲笔记 \d+】$/m.test(previous)?"提纲笔记":"逐题笔记"
 return [material,memo.trim()?"【随手记】\n"+memo.trim().replace(/\r?\n/g," "):"",...answers.flatMap((x,i)=>x.trim()?["【"+label+" "+(i+1)+"】\n"+x.trim().replace(/\r?\n/g," ")]:[])].filter(Boolean).join("\n")
}
export function transcript(text:string,notes=false,selected=""){
 const raw=text.split(/\r\n?|\n/)
 const rows:Array<{line:number;quote:string;speaker:boolean;body:string;source:string;question?:number;inferable?:boolean}>=[]
 let start=0,kind=notes?"会议笔记":"面试转录",automatic=""
 const choices=new Set<string>()
 function flush(end:number){
   if(end<=start)return
   const indirect=!kind.includes("转录")
   const parsed=block(raw.slice(start,end).join("\n"),indirect,selected)
   if(!indirect){
     parsed.choices.forEach(c=>choices.add(c))
     automatic ||= parsed.automatic
   }
   for(const r of parsed.rows)rows.push({...r,line:start+r.line,source:kind,question:/^(提纲|逐题)笔记 /.test(kind)?Number(kind.slice(5))-1:undefined})
 }
 raw.forEach((v,i)=>{
   const t=v.trim(),tag=t.match(marker)?.[1]
   const summary=t.match(/^(?:#{1,4}\s*)?(?:AI\s*(?:摘要|总结|会议总结|会议纪要)|会议总结|智能纪要|会议纪要)[:：]?\s*/i)
   const memo=t.match(/^(?:个人|面试官|会议|面试)笔记[:：]\s*/)
   if(!tag&&!summary&&!memo)return
   flush(i)
   kind=tag||(summary?"AI 摘要":"会议笔记")
   const header=tag||(summary||memo)?.[0]===t
   if(header)rows.push({line:i+1,quote:t,speaker:false,body:"",source:kind})
   start=i+(header?1:0)
 })
 flush(raw.length)
 return {rows,automatic,choices:[...choices],count:rows.filter(r=>r.speaker&&r.source.includes("转录")).length}
}
export function split(text:string,notes=false,selected="",inferred:number[]=[]){
 const rows=transcript(text,notes,selected).rows
 const ids=new Set(inferred)
 for(const row of rows)if(row.inferable&&ids.has(row.line)){
   row.speaker=true
   row.source="转录（AI 识别）"
 }
 return rows
}
export function verifiedSpeakers(rows:ReturnType<typeof split>,proposals:unknown){
 if(!Array.isArray(proposals))return []
 const accepted=new Set<number>()
 for(const p of proposals){
   if(!Number.isInteger(p?.line)||typeof p.anchor!=="string")continue
   const row=rows[p.line-1],anchor=p.anchor.trim()
   if(!row?.inferable||anchor.length<Math.min(6,row.body.length)||anchor.length>48||!row.body.includes(anchor))continue
   accepted.add(row.line)
 }
 return [...accepted]
}
export function materialType(text:string){
 const info=transcript(text)
 if(info.count||info.choices.length>1||/【(?:面试|会议)转录】/.test(text))return "面试转录"
 if(/^【(?:会议笔记|AI 摘要)】/.test(text.trim()))return text.trim().startsWith("【AI")?"AI 摘要":"会议笔记"
 if(/(?:^|\n)\s*(?:面试官|候选人|应聘者|interviewer|candidate)\s*(?:[:：|]|$)|(?:说话人|发言人|speaker)\s*[\dA-Z一二三四甲乙丙]+|^WEBVTT|-->|\d+:\d{2}:\d{2}|(?:^|\n)\s*(?:问|Q)\s*[:：]/im.test(text)
   ||/[？?]\s*\n\s*\S/.test(text)||/(?:^|\n)\s*A\s*[-|：:][^\n]*\n\s*B\s*[-|：:]/i.test(text))return "面试转录"
 return /AI\s*(?:会议)?(?:总结|摘要|纪要)|会议总结|智能纪要|会议纪要/i.test(text)?"AI 摘要":"会议笔记"
}
