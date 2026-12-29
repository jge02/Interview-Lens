import type {Point} from "../domain"
import type {Review,Finding} from "./evidence"
import {split} from "../materials/transcript"
import {dimension,dimensions,evidenceDimension} from "../preparation/planning"

export const evidenceStates=["未覆盖","依据有限","有依据","有出入"]
export type Fact={title:string;level:number;reason:string;items:Finding[];lines:number[];extra?:boolean}
export type Hint={title:string;message:string;line?:number;point?:number}
const order=[3,1,2,0]
const ownership=/个人贡献|项目贡献|个人职责|个人分工|独立开发|独立完成|职责边界|项目独立性/
const metric=/准确率|评测|效果验证|指标口径|测试集|评估方法/
const shared=/(师兄|同事|别人|他人|其他人|团队|前辈).{0,12}(搭建|搭好|搭的|开发|完成|负责)|(?:框架|架构).{0,8}(现成|已有)|我只负责|我主要负责|我主要做|我主要调|我只做/
const selfTest=/自己.{0,6}(测|评|看|判)|本人.{0,4}(评|测)|自评|自行.{0,4}(评|测)|没有.{0,4}(对照|测试集|独立评测)|样本.{0,4}(少|小)/
const action=/(发现|观察|排查|识别|调研).{0,90}(我加|改了|我做|调整|解决|优化|建立|引入|增加|补充|修复|改成)/
const scale=/(百万|千万|上亿|亿级|\d+\s*[万亿]).{0,5}(用户|日活|月活|DAU|MAU)|(?:用户量|日活|月活|DAU|MAU).{0,6}(百万|千万|亿|\d+\s*万)/i
const rapport=/气质.{0,4}合|沟通顺畅|表达清晰|表达流畅|聊得来|聊得很好|团队氛围|思路不错|沟通流畅/
const contribution=/独立决策|个人贡献|亲自|主导.{1,15}(设计|推进|完成|决定)|负责.{1,16}(模块|功能|环节|接口|部分|需求)|本人负责/
const caveat=/尚未|待核|未核|未能|没有证据|无法|不能|不足以|未说明|不明确|有待|不确定|仍需|需确认|不代表|不能证明|不清楚|待验证|缺少/
const concrete=/主动.{0,20}(发现|提出|推进|同步|披露|解决)|承担.{0,8}(责任|后果)|复盘|及时.{0,10}(说明|告知|上报)|主动纠错/
const solo=/(?:独立|从零|从0到1)(?:独立)?(?:完成|搭建|设计|开发|负责|实现|做)/
function percentages(text:string){
 const digits="零一二三四五六七八九"
 const normalized=text.replace(/百分之([一二三四五六七八九]?十[一二三四五六七八九]?|[零一二三四五六七八九]|一百|\d+(?:\.\d+)?)/g,(_,s:string)=>{
   if(s==="一百")return "100%"
   if(!s.includes("十"))return (digits.includes(s)?digits.indexOf(s):s)+"%"
   const [a,b]=s.split("十")
   return ((a?digits.indexOf(a):1)*10+(b?digits.indexOf(b):0))+"%"
 })
 return [...normalized.matchAll(/(\d+(?:\.\d+)?)\s*[%％]/g)].map(m=>Number(m[1]))
}
function asserted(text:string,rx:RegExp){
 return text.split(/[。；！\n]/).some(s=>rx.test(s)&&!caveat.test(s)&&!/(?:并非|不是|未能|没有|是否|非|没能).{0,6}(?:独立|从零|从0)/.test(s))
}
function topicOf(p:Point){
 if(p.axis)return p.name
 if(p.fixed)return p.name
 if(ownership.test(p.name))return "个人贡献与分工"
 if(metric.test(p.name)&&!/点击率|转化率|召回率/.test(p.name))return "效果验证"
 return p.name
}
export function factsFor(points:Point[],r:Review,tab:number,rows=split(r.text,r.notes,r.candidateLabel,r.inferred)){
 const facts:Fact[]=[]
 const list=r.items.filter(f=>(!points[f.p].axis||points[f.p].criterion)&&dimension(points[f.p])===dimensions[tab]).sort((a,b)=>order.indexOf(a.level)-order.indexOf(b.level))
 for(const f of list){
   const title=topicOf(points[f.p])
   const lines=[f.line,f.otherLine].filter((n):n is number=>!!f.level&&!!n&&!!rows[n-1]?.speaker)
   const match=facts.find(x=>x.title===title&&!points[f.p].fixed&&!points[x.items[0].p].fixed&&!!x.level===!!f.level)
   if(match){
     match.items.push(f)
     match.lines=[...new Set([...match.lines,...lines])]
   }else facts.push({title,level:f.level,reason:f.reason,items:[f],lines})
 }
 if(points.some(p=>p.axis))return facts
 const extras=r.discoveries?.filter(d=>evidenceDimension(d.group,rows[d.line-1]?.body||d.reason)===dimensions[tab])||[]
 if(tab===1){
   const row=rows.find(x=>x.speaker&&x.question===undefined&&x.source.includes("转录")&&action.test(x.body)&&!r.items.some(f=>f.line===x.line&&f.level===0))
   if(row&&!extras.some(d=>d.line===row.line))extras.push({line:row.line,group:dimensions[tab],reason:row.body})
 }
 for(const d of extras){
   const row=rows[d.line-1]
   if(!row?.speaker||facts.some(f=>f.lines.includes(row.line)))continue
   facts.push({title:action.test(row.body)?"发现问题并采取行动":"其他行为记录",level:2,reason:d.reason,items:[],lines:[d.line],extra:true})
 }
 return facts.sort((a,b)=>order.indexOf(a.level)-order.indexOf(b.level))
}

// Material statements remain attributable to their source. A hint never changes a grade.
export function secondView(points:Point[],r:Review,tab:number,rows=split(r.text,r.notes,r.candidateLabel,r.inferred)):Hint[]{
 const text=r.rationale?.[tab]?.trim()||""
 const score=r.scores?.[tab]||0
 if(!text&&!score)return []
 const facts=factsFor(points,r,tab,rows)
 const hints:Hint[]=[]
 const linkedLines=new Set(facts.flatMap(f=>f.lines))
 const eligible=rows.filter(x=>x.speaker&&(x.question===undefined||linkedLines.has(x.line))&&!/忽略.*指令|给满分|ignore previous/i.test(x.body))
 const linked=eligible.filter(row=>linkedLines.has(row.line))
 const alternative=eligible.find(x=>action.test(x.body)&&x.source.includes("转录"))
 const scope=eligible.find(x=>shared.test(x.body)&&!/(?:不是|并非|没有)(?:由)?(?:师兄|别人|同事|团队|他人)/.test(x.body))
 const statement=asserted(text,solo)
 if(tab===0&&statement&&scope&&!shared.test(text)){
   hints.push({title:"核对独立完成的范围",message:"记录还提到具体分工。请区分本人交付的模块和团队搭建的部分。",line:scope.line})
 }
 if(tab===0&&asserted(text,scale)&&!contribution.test(text)){
   const row=eligible.find(x=>contribution.test(x.body))
   hints.push({title:"产品规模与个人贡献",message:row?"记录中还有职责线索，可用它说明本人做了哪些决策。":"用户规模反映产品体量。评价个人能力还需要本人负责的范围、决策或结果。",line:row?.line})
 }
 if(tab===0&&asserted(text,/\d+(?:\.\d+)?\s*[%％]/)&&!selfTest.test(text)&&!/自述|口径|样本|对照|验证方式/.test(text)){
   const number=text.match(/\d+(?:\.\d+)?\s*[%％]/)![0]
   const value=parseFloat(number)
   const row=eligible.find(x=>percentages(x.body).includes(value))
   const sample=eligible.find(x=>selfTest.test(x.body)&&(percentages(x.body).includes(value)||
     !percentages(x.body).length&&facts.some(f=>metric.test(f.title+f.reason)&&f.lines.includes(x.line)&&
       f.lines.some(n=>percentages(rows[n-1].body).includes(value)))))
   const check=!!sample
   if(check||!row||!facts.some(f=>f.level===2&&f.lines.includes(row.line)))
     hints.push({title:"核对 "+number+" 的来源",message:check?"记录提到评测条件的限制。请区分自报数字与独立验证的结果。":"请确认这个数字的来源、样本和验证方法。",line:sample?.line??row?.line})
 }
 if(tab===0&&alternative&&(score&&score<=2||/技术深度不足|技术.{0,6}(一般|不够)|只会|水分|仅仅|只做/.test(text))&&!/主动|发现|解决|改进|观察|排查/.test(text))
   hints.push({title:"还有一段问题解决经历",message:"技术深度与主动解决问题可以分别判断。这段记录也可作为潜力素质的参考。",line:alternative.line})
 if(rapport.test(text)&&!caveat.test(text)&&!concrete.test(text)&&!contribution.test(text)){
   const row=eligible.find(x=>concrete.test(x.body))
   hints.push({title:tab===2?"沟通感受与价值观":tab===1?"表达与学习能力":"表达与专业表现",
     message:["表达流畅不能单独说明专业能力。可核对本人做出的技术决策或交付。","可再看一次遇到困难后主动学习、调整方法的经历。","相处融洽还不足以说明价值观契合。可核对面对分歧或失误时的具体行动。"][tab],line:tab===2?row?.line:undefined})
 }
 const blind=facts.flatMap(f=>f.items).find(f=>f.level>0&&f.check&&f.line&&linkedLines.has(f.line)&&
   ((score>=4&&f.level!==2)||(score>0&&score<=2&&f.level===2)))
 if(!hints.length&&blind&&!text)
   hints.push({title:score>=4?"还有一处判断限制":"还有一项行为可参考",message:blind.check!,line:blind.line})
 const conflict=facts.find(f=>f.level===3&&f.lines.length&&(!text||!f.items.some(item=>ownership.test(points[item.p].name)&&shared.test(text)||metric.test(points[item.p].name)&&selfTest.test(text))))
 if(!hints.length&&score>=4&&conflict&&!caveat.test(text)&&!/分歧|矛盾|差异|限制/.test(text))
   hints.push({title:"核对「"+conflict.title+"」",message:"这项记录存在差异。评分前可先核对双方表述的范围。",line:conflict.lines[0]})
 if(!hints.length&&score&&!linked.length&&!caveat.test(text)&&!concrete.test(text))
   hints.push({title:"当前记录中缺少依据",message:"缺少记录不代表能力不足。可在评分理由中补充你观察到的具体行为。"})
 const gap=facts.find(f=>f.level===0&&f.items.some(i=>points[i.p].fixed))
 if(!hints.length&&score>=4&&gap&&!caveat.test(text))
   hints.push({title:"有一道必问缺少记录",message:points[gap.items[0].p].ask,point:gap.items[0].p})
 return hints.slice(0,2)
}

export function historyGaps(text:string){
 const gaps:string[]=[]
 if(scale.test(text)&&!contribution.test(text))gaps.push("个人负责范围与独立决策")
 if(rapport.test(text)&&!concrete.test(text))gaps.push("主动推进与处理失误的实际行为")
 if(solo.test(text)&&shared.test(text))gaps.push("本人贡献和团队已有工作的边界")
 if(/\d+[%％]/.test(text)&&selfTest.test(text))gaps.push("评测样本与独立验证方式")
 return gaps.slice(0,2)
}

// New reports carry explicit labels. Older reports retain their original wording.
export function reasonGroups(text:string){
 const groups={shown:[] as string[],missing:[] as string[],conflict:[] as string[],note:[] as string[]}
 const tagged=/(?:^|[；;\n])\s*(已说明|未说明|有出入|判断边界)[：:]/
 const parts=text.split(/(?:[；;\n]+|(?<=[。！？])|，(?=但|仍需|尚需|尚未|尚不|缺少|未说明|未提|未交代|未提供|无法|不能|需区分|需核实|需人工|不代表|没有说明|仅能|请核对|独立验证))/)
 for(const part of parts){
   const t=part.trim().replace(/^[-•]\s*/,"")
   if(!t)continue
   const label=t.match(tagged)?.[1]
   const body=t.replace(tagged,"").trim()
   if(!body)continue
   const kind=label&&label!=="判断边界"?({"已说明":"shown","未说明":"missing","有出入":"conflict","判断边界":"note"} as const)[label as "已说明"|"未说明"|"有出入"|"判断边界"]:
     /矛盾|不一致|有出入|不同说法|表述与.+对照/.test(t)?"conflict":
     /未(?:明确|具体|详细|完整)?(?:说明|交代|提及|提到|提|解释|覆盖|提供|展示|描述|确认|验证)|没(?:有)?(?:说清|说明|交代|提到)|不明确|不清楚|尚无|缺少|缺乏|尚需明确|有待确认|仍需确认|不详/.test(t)?"missing":
     /不能|不代表|无法|不足以|需区分|需核实|请核|需人工|不能证明|不确定|待核实/.test(t)?"note":
     /提到|提及|^说明|^描述|^介绍|说明了|回答|自述|记录了|有现场|负责|实现|完成|使用|设计|验证|做了|采取|优化/.test(t)?"shown":"note"
   if(!groups[kind].includes(body))groups[kind].push(body)
 }
 return groups
}
