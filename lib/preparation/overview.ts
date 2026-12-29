import type {Point} from "../domain"

export type Fit = {
  need:string
  status:"有相关经历"|"待核实"|"未提及"
  detail:string
  question?:number
}
export type Overview={intro:string;skills:string[];fit:Fit[];experience?:Experience[]}

const tools=/\b(?:Kafka|Spring Boot|Spring Cloud|Spring|Node.js|Elasticsearch|PostgreSQL|Python|SQL|MySQL|Excel|Tableau|Power BI|Figma|Sketch|JavaScript|TypeScript|React|Vue|Java|Go|Rust|Spark|Docker|Kubernetes|Pandas|PyTorch|TensorFlow|RAG|LLM|NLP|Redis|Linux|Git|Axure|Photoshop|AutoCAD)\b|C\+\+|大模型|数据分析|用户调研|机器学习|深度学习|自然语言处理|提示词工程|向量检索|知识库|推荐系统|项目管理|需求分析|原型设计|跨部门协作|业务协作|沟通协调|团队协作/gi
const unique=(values:string[])=>Array.from(new Map(values.map(s=>[s.toLowerCase(),s])).values())
const clip=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+"…":s

// Conservative fallback for older sessions, offline preparation and incomplete AI results.
export function localOverview(resume:string,jd:string,points:Point[]):Overview{
  if(!resume.trim())return {intro:"未提供简历，已按岗位准备问题。",skills:[],fit:[]}
  const skills=unique(resume.match(tools)||[]).slice(0,6)
  const excerpts=resume.split(/[\n。；]/).map(s=>s.trim()).filter(s=>s.length>6&&/负责|完成|开发|参与|搭建|设计|实现|优化|主导|推动|熟悉|项目经历|管理|运营/.test(s))
  const intro=clip(excerpts.slice(0,2).join("。"),100)||"简历中的项目描述较少，可先了解近期工作与个人分工。"
  const fit:Fit[]=unique(jd.match(tools)||[]).slice(0,4).map(need=>{
    const contains=(s:string)=>(s.match(tools)||[]).some(t=>t.toLowerCase()===need.toLowerCase())
    const question=points.findIndex(p=>contains(p.ask+" "+p.name))
    const example=excerpts.find(contains)
    return {need,status:contains(resume)?"待核实":"未提及",detail:example?clip(example,38):contains(resume)?"简历提到该技能，需核实应用场景":"简历中未找到该关键词",question:question<0?undefined:question}
  })
  return {intro,skills,fit,experience:resolveExperience(resume,points)}
}

export type Experience={org:string;role:string;dates:string;work:string;skills:string[];questions:number[]}
export type SuggestedExperience=Pick<Experience,"org"|"role"|"dates"|"work"|"questions">
export function containsTerm(text:string,term:string){
 const word=term.trim().toLowerCase()
 if(!word)return false
 const escaped=word.replace(/[.*+?^$()|[\]\\]/g,"\\$&")
 return new RegExp((/^\w/.test(word)?"\\b":"")+escaped+(/\w$/.test(word)?"\\b":""),"i").test(text)
}
// PDF text runs can insert spaces inside words and split English names into columns.
// Only normalize the view used for matching. Keep the uploaded text intact.
export const compactExcerpt=(s:string)=>s.normalize("NFKC").replace(/[\s\u200b\u00ad]+/g,"")
const pdfLine=(s:string)=>s.trim().replace(/[\u200b\u00ad]/g,"").replace(/(?<=\p{Script=Han}) (?=(?:产品经理|项目经理|实习生|(?:前端|后端|全栈|软件|算法|测试|开发|数据|运维|高级|研发)+工程师)(?:\s|$))/gu,"  ").replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu,"").replace(/([0-9])\s*月/g,"$1月").replace(/([0-9])\s*年/g,"$1年").replace(/\s+([。；，、：])/g,"$1")
const monthFirst=/\d{1,2}月\s*(?:(?:19|20)\d{2})?\s*[-–—~～至]+\s*(?:至今|今|\d{1,2}月\s*(?:19|20)\d{2}(?:\s*\/\s*\d{4})?)/
const dates=/(?:19|20)\d{2}(?:[.\/年-]\d{1,2}月?|年)?\s*(?:至|到|—+|–|~|～|-+)\s*(?:(?:19|20)\d{2}(?:[.\/年-]\d{1,2}月?|年)?|今|现在|至今|在职|Present)/i
const position=/(?:工程师|开发|产品经理|经理|研究员|分析师|实习生|专员|设计师|运营|负责人|总监|助理|顾问)$/
const company=/(?:公司|集团|科技|工作室|研究院|事务所)$/
const action=/负责|主导|参与|开发了|搭建|实现|构建|维护|优化|设计了|推动|上线|提升|降低|完成|改进/
const clean=(v:string)=>v.trim().replace(/^[-•·*#\d]+[.、\s]+|^(?:工作内容|主要职责|项目描述|职责|工作职责|项目职责|成果|项目内容)[:：]\s*/,"").trim()
function blocks(resume:string){
 const result:{org:string;role:string;dates:string;lines:string[]}[]=[]
 let current:typeof result[number]|undefined,section="",pending=""
 const input=resume.split(/\r?\n/).map(pdfLine).filter(Boolean)
 for(const [index,raw] of input.entries()){
   let line=raw.trim().replace(/^[#*•\s]+/,"").replace(/\*+/g,"")
   if(!line)continue
   const heading=line.match(/^(工作经历|工作经验|实习经历|实习经验|项目经历|个人项目|项目经验|代表项目|校园项目|教育背景|教育经历|教育|专业技能|技能清单|自我评价|获奖经历|个人技能|个人总结)(?:[:：]\s*|$)/)
   if(heading){section=heading[1];current=undefined;pending="";line=line.slice(heading[0].length).trim();if(!line)continue}
   const period=(line.match(monthFirst)||line.match(dates))?.[0]||""
   const body=(period?line.replace(period,"  "):line).trim()
   const roleFirst=period&&body.match(/^(.{1,32}?(?:工程师|实习生|产品经理|分析师|设计师|研究员|专员|助理|顾问|总监|开发人员|经理))[\s|｜,，]+(.{2,90})$/)
   const project=/项目/.test(section)&&/^(?:技术栈|开发环境|项目描述|项目简介|项目职责|项目背景)\s*[:：]/.test(input[index+1]||"")
   if(roleFirst||project){
     const org=(roleFirst?roleFirst[2]:body).replace(/\s+/g," ").replace(/^项目名称[:：]\s*/,"")
     const role=roleFirst?roleFirst[1].replace(/\s+/g," "):""
     current={org,role,dates:period.replace(/\s+/g," "),lines:[line]}
     result.push(current);pending="";continue
   }
   if(current&&/^[-•·●▪]/.test(raw)){current.lines.push(line);continue}
   const explicit=/^(?:公司名称|所在公司|公司|实习单位|项目名称|项目名|项目)[:：]/.test(line)
   const parts=body.replace(/^(?:公司名称|所在公司|公司|实习单位|项目名称|项目名|项目)[:：]\s*/,"").split(/\s*[|｜\t,，;；—]\s*|\s{2,}|\s+-\s+/).map(x=>x.trim()).filter(Boolean)
   if(parts.length===1&&parts[0].includes(" ")&&position.test(parts[0])){
     const pair=parts[0].match(/^(\S+)\s+(.+)$/)
     if(pair)parts.splice(0,1,pair[1],pair[2])
   }
   const org=parts[0]||""
   if(period&&!org){if(current&&!current.dates&&current.lines.length===1)current.dates=period;else{pending=period;current=undefined}continue}
   const role=parts.slice(1).find(x=>position.test(x)&&x.length<=24)||""
   if(current&&period&&position.test(org)&&!role&&!current.dates){
     current.dates=period;current.role=org;current.lines.push(line);continue
   }
   const inCareer=/工作|实习|项目/.test(section)
   if((explicit||company.test(org)||((period||pending||role||(!current&&!action.test(org)))&&inCareer)||((period||pending)&&(role||(!section&&!action.test(org)))))&&org.length>=2&&org.length<=36&&!/大学|学院|学历|[:：。]|^负责|^参与|^主导|^职位|^岗位|^担任/.test(org)){
     current={org,dates:period||pending,role,lines:[line]}
     result.push(current);pending=""
   }else if(current){
     if(!current.role&&position.test(line)&&line.length<=24)current.role=line.replace(/^(?:职位|岗位|职务)[:：]\s*/,"")
     current.lines.push(line)
   }
 }
 return result
}
export function resolveExperience(resume:string,points:Point[],suggested:SuggestedExperience[]=[]):Experience[]{
 const parsed=blocks(resume)
 const candidates=parsed.map(b=>{
   const text=b.lines.join("\n")
   const flat=compactExcerpt(text)
   const ai=suggested.find(e=>e.org&&compactExcerpt(b.org).includes(compactExcerpt(e.org))&&e.work&&flat.includes(compactExcerpt(e.work)))
   const work=ai?.work||b.lines.flatMap(l=>l.split(/[。；|｜]/)).map(clean).find(l=>l!==b.org&&l!==b.role&&action.test(l)&&(!l.includes(b.org)||/^(负责|主导|参与|实现|完成)/.test(l))&&l.length>=5)||""
   return {...b,text,work,questions:ai?.questions||[],role:b.role||(ai&&flat.includes(compactExcerpt(ai.role))?ai.role:"")}
 })
 const compact=compactExcerpt(resume)
 for(const e of suggested){
   const org=compactExcerpt(e.org),work=compactExcerpt(e.work)
   if(!org||!work||candidates.some(b=>compactExcerpt(b.org).includes(org)||compactExcerpt(b.role).includes(org)||compactExcerpt(b.text).includes(org)&&compactExcerpt(b.text).includes(work)))continue
   const start=compact.indexOf(org),end=compact.indexOf(work,start)
   if(start<0||end<start||end-start>1200||parsed.some(b=>compact.indexOf(compactExcerpt(b.org))>start&&compact.indexOf(compactExcerpt(b.org))<end))continue
   const text=compact.slice(start,end+work.length)
   const header=compact.slice(Math.max(0,start-48),end)
   candidates.push({...e,lines:[],text,dates:header.includes(compactExcerpt(e.dates))?e.dates:"",role:header.includes(compactExcerpt(e.role))?e.role:""})
 }
 const year=(date:string)=>/今|现在|在职|present/i.test(date)?999999:Number(date.match(/(?:19|20)\d{2}/g)?.at(-1)||0)*100+Number(date.match(/(\d{1,2})月\s*\d{4}(?:\/\d{4})?$/)?.[1]||date.match(/\d{4}[.\/年-](\d{1,2})月?$/)?.[1]||0)
 return candidates.sort((a,b)=>year(b.dates)-year(a.dates)).slice(0,6).map(b=>{
   const skills=unique(b.text.match(tools)||[])
   const questions=points.flatMap((p,i)=>{
     const prompt=p.name+" "+p.ask
     const excerpt=compactExcerpt(p.source)
     const cited=excerpt.length>=5&&compact.includes(excerpt)
     const linked=candidates.filter(c=>containsTerm(prompt,c.org)||cited&&compactExcerpt(c.text).includes(excerpt))
     if(linked.length)return linked.includes(b)?[i]:[]
     if(b.questions.includes(i)&&!cited)return [i]
     if(cited)return []
     return skills.some(t=>containsTerm(prompt,t)&&candidates.filter(c=>containsTerm(c.text,t)).length===1)?[i]:[]
   })
   return {org:b.org,dates:b.dates,role:b.role,work:clip(b.work.replace(/\s+/g," "),42),skills:skills.slice(0,3),questions}
 })
}
