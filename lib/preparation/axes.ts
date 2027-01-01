import type {Job,Point} from "../domain"

// Public examples for a fictional project team. Replace in local preferences.
export const behaviors=[
 ["故障定位","遇到一次偶发错误时，你怎样缩小排查范围？","可复现步骤和排查记录",/排查|瓶颈|定位|复现|日志/],
 ["工具学习","请举例说明你怎样学会使用一种新工具。","学习途径与实际应用",/工具|自学|文档|教程|练习/],
 ["实验设计","你怎样比较两个可行方案的效果？","对照条件与验证结果",/实验|对照|样本|基线/],
 ["任务拆分","你怎样把一个大需求拆成能逐步验收的小任务？","里程碑和任务依赖",/拆分|拆解|里程碑|依赖/],
 ["知识迁移","你在哪个新项目中复用了过去的经验？","复用条件与必要调整",/复用|迁移|借鉴|相似场景/],
 ["信息保护","分享样本数据前，你会怎样检查可见范围？","权限边界和脱敏措施",/脱敏|权限|隐私|匿名/],
 ["可访问性","你做过哪些改动，方便不同需求的用户使用产品？","用户差异与可用性验证",/无障碍|色盲|读屏|对比度|键盘操作/],
 ["尊重署名","引用其他团队的成果时，你如何标注贡献和来源？","引用来源与授权范围",/署名|引用|许可|版权/],
 ["资源节约","你如何减少项目中不必要的消耗？","资源使用量和具体节约措施",/资源|成本|开销|节约|浪费/]
] as const
export const splitNames=(s="")=>[...new Set(s.split(/[，,、；;\n]/).map(x=>x.trim()).filter(Boolean))]
export function jobTerms(jd:string){
 const terms=jd.match(/大模型应用|模型评测|检索增强|推荐算法|机器学习|自然语言处理|市场开拓|渠道管理|商务谈判|客户开发|销售策略|需求分析|产品设计|数据分析|用户研究|项目管理|运营策略|接口设计|性能优化|软件测试|自动化测试|系统设计|模型训练|数据库|[A-Za-z][A-Za-z0-9+#.]{1,20}/g)||[]
 return [...new Set(terms.filter(t=>!/^(jd|hr)$/i.test(t)))]
}
export function professional(j:Job){
 if(j.criteria?.[0]!==undefined)return splitNames(j.criteria[0])
 const topics=(j.topics||[]).filter(t=>!/主动|沟通|协作|责任|学习|价值观|抗压|团队精神/.test(t))
 const terms=jobTerms(j.jd)
 const names=[...new Set([...topics,...terms,"需求理解","方案实施","结果验证","个人职责"])]
 return names.slice(0,4)
}
export function targets(j:Job,custom?:string[][]){
 return [professional(j).join("，"),custom?.[1]?.join("，")||behaviors.slice(0,5).map(b=>b[0]).join("，"),custom?.[2]?.join("，")||behaviors.slice(5).map(b=>b[0]).join("，")]
}
const generic:Record<string,string>={
 需求理解:"请举例说明你怎样确认实际需求和验收条件？",方案实施:"上次落地方案时，你亲自完成了哪些关键步骤？",
 结果验证:"你用什么数据或反馈验证交付效果？",个人职责:"请举例说明团队和你个人各自负责了哪些工作？"
}
export function framework(j:Job,generated:Point[],labels:string[]=[],resume="",custom?:string[][]){
 const criteria=targets(j,custom)
 const excerpts=resume.split(/[。；\n]/).map(x=>x.trim()).filter(x=>x.length>=5&&x.length<=100)
 const points:Point[]=[]

 for(const [g,group] of ["专业能力","潜力素质","价值观"].entries()){
  for(const [k,axis] of splitNames(criteria[g]).entries()){
   const b=behaviors.findIndex(v=>v[0]===axis)
   const behavior=g&&b>=0&&(g===1)===(b<5)?behaviors[b]:undefined
   const name=behavior?labels[b]||axis:axis
   const q=generated.find(p=>p.group===group&&p.name===axis&&!p.fixed&&!points.some(x=>x.ask===p.ask))
   const excerpt=!g&&excerpts.find(t=>t.toLowerCase().includes(axis.toLowerCase()))||""
   const why=behavior?"观察"+behavior[2]:"核实岗位所需的「"+axis+"」"
   points.push({group,axis,name,criterion:true,priority:k<[3,2,1][g]?1:3,source:q?.source||excerpt,
    ask:q?.ask||behavior?.[1]||(excerpt?"简历提到「"+axis+"」，能讲讲你具体做了什么，怎样验证效果吗？":"")||generic[axis]||"请举一个实际运用「"+axis+"」的例子，你做了什么，效果如何？",
    tip:q?.tip||behavior?.[2]||"核对本人行动、方法和结果。",why:why+(q?.why?"。"+q.why:"")})
  }
 }
 let slot=0
 for(const fixed of generated.filter(p=>p.fixed)){
  const same=points.filter(p=>p.group===fixed.group&&p.criterion)
  const target=same.find(p=>p.axis===fixed.axis)||same.find(p=>fixed.ask.toLowerCase().includes(p.name.toLowerCase())||fixed.ask.toLowerCase().includes(p.axis!.toLowerCase()))||
    same.find(p=>behaviors.find(b=>b[0]===p.axis)?.[3].test(fixed.ask))
  if(!target){
   points.push({...fixed,axis:undefined,criterion:false,slot:slot++})
   continue
  }
  const item={...target,ask:fixed.ask,fixed:true,slot:slot++,priority:1,source:"",why:"岗位必问。"+target.why?.split("。")[0]}
  if(target.fixed)points.push({...item,criterion:false})
  else Object.assign(target,item)
 }
 for(const [g,quota] of [3,2,1].entries()){
  const same=points.filter(p=>p.group===["专业能力","潜力素质","价值观"][g])
  const count=Math.max(0,quota-same.filter(p=>p.fixed).length)
  for(const pt of same.filter(p=>!p.fixed).slice(0,count))if(slot<6)pt.slot=slot++
 }
 for(const pt of points.filter(p=>p.criterion&&p.slot===undefined))if(slot<6)pt.slot=slot++
 return points
}
