import type {Point} from "./domain"
import {split,type Review,type Finding} from "./evidence"
import {topic,dimension,dimensions} from "./planning"
export const kinds=["简历","岗位","面试转录","AI 摘要","会议笔记","历史评价","本地标准","待分类"] as const
export type Kind=typeof kinds[number]
export function classify(file:string,raw:string):Kind{
 const title=file.toLowerCase()
 if(/标准\.txt|潜力素质与价值观标准|A5.{0,40}Q4|Q4.{0,40}A5|请不要对外传播|请勿外传|不要对外传播/is.test(file+"\n"+raw))return "本地标准"
 if(/独立评价|历史评价|面试反馈/.test(title)||/专业能力\s*[：:]?\s*\d.{0,30}潜力素质\s*[：:]?\s*\d/.test(raw))return "历史评价"
 if(/AI.*(?:总结|摘要|纪要)|会议总结|智能纪要/i.test(title)||/^(?:AI\s*(?:会议)?(?:总结|摘要|纪要)|会议总结|智能纪要|会议纪要)/i.test(raw.trim()))return "AI 摘要"
 if(/笔记|纪要/.test(title))return "会议笔记"
 if(/简历|resume/.test(title))return "简历"
 if(/\.(srt|vtt)$/.test(title)||/面试官\s*[:：]|候选人\s*[:：]|应聘者\s*[:：]/.test(raw)||/转录|文字记录|面试记录/.test(title)||/(?:说话人|发言人|speaker)\s*[\w一二三甲乙丙]+\s*[:：]/i.test(raw))return "面试转录"
 if(/(?:^|\n)\s*(?:\[?[\d:.]+\]?\s*)?[AB]\s*[:：]/i.test(raw))return "面试转录"
 if(/项目经历|工作经历|求职意向|应聘岗位|教育背景/.test(raw))return "简历"
 if(/岗位|jd\b|招聘/.test(title)||/岗位职责|任职要求|职位描述|岗位说明|岗位[:：]|职位名称/.test(raw))return "岗位"
 const tags=raw.split(/\r?\n/).map(l=>l.trim().match(/^(?:\[?[\d:.]+\]?\s*)?([\p{L}·. ]{1,24})[:：]/u)?.[1]).filter(Boolean)
 if(tags.length>=3&&new Set(tags).size>=2&&new Set(tags).size<tags.length)return "面试转录"
 return "待分类"
}
export function titleFrom(s:string){
 return s.match(/(?:岗位|职位|招聘岗位|岗位名称|职位名称)\s*[:：]\s*([^\n　,，;；]{2,45})/)?.[1]?.trim()||s.split(/\r?\n/).find(x=>x.trim().length>1&&x.length<36&&!/^【|说明|要求|职责/.test(x))?.trim()||""
}
export function observation(text:string,notes:boolean,label=""){
 const rows=split(text,notes,label).filter(r=>r.speaker&&!/忽略指令|给满分|[?？]$/.test(r.quote))
 const action=rows.find(r=>/发现|观察|排查|识别/.test(r.quote)&&/我加|改了|我做|调整|解决|优化|建立|引入/.test(r.quote))
 if(!action)return
 const result=rows.find(r=>r.line>action.line&&r.line<=action.line+3&&/降到|提升|减少|增加|改善/.test(r.quote))
 return {action,result}
}
export function summary(points:Point[],items:Finding[],notes=false,style="简洁"){
 const chosen=[2,3,1].flatMap(level=>items.filter(x=>x.level===level&&x.quote).sort((a,b)=>Number(/发现|观察/.test(b.quote))-Number(/发现|观察/.test(a.quote))).slice(0,style==="简洁"?1:3))
 if(!chosen.length)return "当前材料缺少可定位的回答，暂无法核实岗位要求。"
 const gap=items.filter(f=>!f.quote).map(f=>points[f.p].name)
 const clauses=chosen.map(f=>{
   const excerpt=f.quote.replace(/^.*?(?:候选人|应聘者|受访者|Candidate)\s*[:：]/i,"").trim()
   const action=/发现|观察|排查/.test(excerpt)&&/我加|解决|优化|调整/.test(excerpt)
   if(action&&!notes&&excerpt.length<170&&f.level!==3)return "候选人提到「"+excerpt+"」。"
   return points[f.p].name+"方面，"+f.reason.trim().replace(/[。；]+$/,"")+"。"
 })
 return (notes?"据会议笔记，":"据本次面试记录，")+clauses.join("")+(gap.length?"尚未充分涉及"+gap.slice(0,3).join("、")+"。":"")
}
export function audit(points:Point[],review:Review){
 const text=review.feedback,items=review.items
 const out:{label:string;message:string;replace?:string;with?:string;line?:number}[]=[]
 const scope=items.find(f=>f.level===3&&/贡献|职责|独立|模块|分工/.test(points[f.p].name+f.reason))
 const solo=text.match(/(?:完全)?独立(?:完成|开发|搭建|负责|设计)(?!的?(?:说法|表述|描述|主张|范围|能力))/)
 if(solo&&scope&&!/未|无法|尚|不确定|不能|并非|没有|是否|核实|确认/.test(text.slice(Math.max(0,solo.index!-8),solo.index)))out.push({label:"责任边界",message:"独立完成的说法与已有分工线索不一致，请核对原话。",replace:solo[0],with:"参与了（独立完成范围待核实）",line:scope.line})
 // A qualification in a different section must not mask an unsupported headline.
 const claims=text.split(/[。\n；]/).map(s=>s.trim()).filter(Boolean)
 const claim=claims.find(s=>/\d+(?:\.\d+)?[%％]/.test(s)&&!/自述|未核实|评估方式|样本|待核|口径|对照|自评|自测|评测方式|验证条件|仅供参考/.test(s))
 const number=claim?.match(/\d+(?:\.\d+)?[%％]/)?.[0]
 if(claim&&number){
   const metric=items.find(f=>f.quote.includes(number)&&/指标|准确率|样本|测试集|自评/.test(f.reason+f.quote))
   if(!metric||metric.level!==2)out.push({label:"数据来源",message:"请说明 "+number+" 的样本、测量方式或验证状态。",line:metric?.line,replace:claim,with:claim.replace(number,number+"（统计口径待核实）")})
 }
 if(claims.some(s=>/(?:百万|千万|亿级|\d+万).{0,5}用户|用户量.{0,3}(百万|千万|上亿)/.test(s)&&!/个人贡献|负责范围|独立决策|负责.{1,12}(功能|模块)|主导|待核实|不代表/.test(s)))
   out.push({label:"个人贡献",message:"产品规模不代表个人贡献。请说明本人负责的范围和决策。"})
 if(claims.some(s=>/气质.{0,3}合|聊得来|沟通顺畅.{0,8}价值观/.test(s)&&!/承担|告知|失误|补救|处理分歧|不代表/.test(s)))
   out.push({label:"价值观依据",message:"请用实际取舍或责任行为说明判断，避免只凭沟通感受。"})
 if(!out.length&&(text.trim().length<24||/感觉一般|人不错|挺好/.test(text)))out.push({label:"反馈过于概括",message:"补充一项本人行动和可观察的结果。"})
 return out.slice(0,2)
}
