export type Turn={manual?:boolean;end?:number;time:number;role:"候选人"|"面试官"|"待核对";text:string}
export const stamp=(time:number)=>new Date(time).toISOString().slice(11,19)
export function formatTurns(rows:Turn[]){
 return rows.filter(r=>r.text.trim()).map(r=>"["+stamp(r.time)+"] "+r.role+"："+r.text.replace(/[\r\n]+/g," ")).join("\n")
}
export function hints(rows:Turn[],offset=0){
 const answer=rows.filter(r=>r.role==="候选人").at(-1)?.text||""
 const options=[
  ...(/\d|增长|提升|下降/.test(answer)?["这个结果的基准、统计周期和计算方式分别是什么？"]:[]),
  ...(/我们|团队|负责|协作/.test(answer)?["团队里哪些决定由你亲自拍板，哪些由同事负责？"]:[]),
  "能把这件事拆成具体步骤，讲讲你当时先做了什么吗？",
  "当时还考虑了哪些方案，为什么最终做出这个选择？",
  "遇到的最大阻碍是什么，你做了哪些调整？",
  "你怎么验证结果确实来自刚才提到的做法？",
  "回头看，你会改变哪个环节？为什么？"
 ].filter(q=>!rows.some(r=>r.role==="面试官"&&r.text.includes(q.slice(0,8))))
 return options.slice(offset%options.length).concat(options).slice(0,3)
}

// Only suppress standalone noise. Keep meaningful short answers and questions.
export function usefulSpeech(role:string,text:string){
 const t=text.trim()
 if(!t||/^[\s\p{P}~～]+$/u.test(t))return false
 const bare=t.replace(/[\s.。!！,，、~～…]+$/u,"")
 if(/^(?:谢谢观看|感谢收看|请点赞订阅|请点赞|字幕由.{1,30}(?:制作|提供)|thanks? for watching|thank you for watching|please subscribe)$/i.test(bare))return false
 if(role==="面试官"&&/^(?:[嗯呃哦噢啊唔哎诶哈]+|嗯哼|对对对+|好好好+|好的|好嘞|明白了|收到)$/u.test(bare.replace(/[，,、\s]/g,"")))return false
 return true
}
export const validTurn=(r:Turn)=>usefulSpeech(r.role,r.text)
// A shared microphone has no reliable speaker labels. Keep those lines visible.
export const inView=(role:string,only:boolean)=>!only||role!=="面试官"

export type Block=Turn & {parts:Turn[]}
function joinSpeech(a:string,b:string){
 const separator=/[a-zA-Z0-9]$/.test(a)&&/^[a-zA-Z0-9]/.test(b)?" ":""
 return a+separator+b
}
export function blocksOf(rows:Turn[]){
 const blocks:Block[]=[]
 for(const row of rows){
  const text=row.text.trim()
  if(!validTurn(row))continue
  const last=blocks.at(-1)
  if(last&&last.role===row.role&&row.time-(last.end??last.time)<=4000){
   const merged=joinSpeech(last.text,text)
   if(merged.length<=600){
    last.text=merged
    last.end=row.end??row.time
    last.parts.push(row)
    continue
   }
  }
  blocks.push({...row,text,parts:[row]})
 }
 return blocks
}

// A selection pins one block. Otherwise include the entire answer across pauses.
export function followFocus(blocks:Block[],selected?:Block){
 const end=selected?blocks.indexOf(selected):blocks.map(b=>b.role!=="面试官").lastIndexOf(true)
 if(end<0||blocks[end].role==="面试官")return
 let start=end
 while(start>0&&blocks[start-1].role===blocks[end].role)start--
 let q=start
 while(q>0&&blocks[q-1].role==="面试官")q--
 const question=blocks.slice(q,start).map(b=>b.text).join(" ").slice(-3000)
 const answer=blocks.slice(selected?end:start,end+1).map(b=>b.text).join(" ").slice(-65000)
 const first=blocks[selected?end:start]
 return {source:selected?"selected":"latest",time:stamp(first.time),speaker:first.role,question,answer}
}
