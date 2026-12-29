import type {Point} from "../domain"
import {topic} from "./planning"

// Fixed prompts for interpreting the current interview.
export const methods:Record<string,string>={
  个人职责:"区分既有基础、团队分工和个人独立决策，不把整个项目归因于个人。",
  指标口径:"核实指标定义、样本、对照基准和归因，不把自评当独立验证。",
  技术架构:"沿一次实际输入追踪关键步骤，核实方案取舍和失败条件。",
  协作沟通:"核对分歧、协调动作和最终共识，不凭表达流畅判断协作能力。",
  求职动机:"用具体选择和行动核对动机与岗位的关联。",
  主动改进:"区分被安排的任务与自主发现、推动并验证的改进。",
  责任担当:"核对风险发生后的告知和补救，不从态度推断人格。",
  工作取舍:"核对当时约束、备选方案、理由和后果。",
  业务结果:"区分上线、持续使用和实际业务收益。",
  学习迁移:"核对新方法如何用于不同任务及效果。"
}
export function method(name:string){
 const key=topic(name)
 if(Object.hasOwn(methods,key))return key
 if(/评测|验证|效果|实验|测量|归因|增长|数据质量|精度|转化|点击率/.test(name))return "指标口径"
 if(/边界|角色|参与度/.test(name))return "个人职责"
 if(/排错|排查|调试|架构|选型|模型|算法|设计|部署/.test(name))return "技术架构"
 if(/复盘|优化|创新/.test(name))return "主动改进"
 return ""
}
export function adapt(points:Point[],resume:string,local:boolean){
 const metric=resume.split(/[\n。；]/).find(line=>/\d+(?:\.\d+)?[%％]/.test(line))?.trim()
 return points.map(p=>{
   const k=method(p.name)
   if(!k)return p
   let ask=p.ask,source=p.source
   if(local&&k==="指标口径"&&metric){
     const num=metric.match(/\d+(?:\.\d+)?[%％]/)![0]
     const section=metric+" "+resume
     ask=/推荐系统|点击率|转化率/.test(section)?"你提到的 "+num+"，如何排除流量变化等因素的影响？":
       /图像|视觉|识别率/.test(section)?"你提到的 "+num+"，测试样本如何覆盖真实场景？":
       /客服|问答|检索|RAG/i.test(section)?"你提到的 "+num+"，评测问题从哪里来，谁判定回答正确？":
       "你提到的 "+num+"，用什么基准验证它来自你的工作？"
     source=metric
   }
   if(local&&k==="个人职责"&&/客服|推荐系统|图像识别/.test(resume)){
     const project=resume.match(/智能客服|客服|推荐系统|图像识别/)![0]
     ask=project+"项目中，哪些部分是你独立完成的，哪些沿用了团队已有成果？"
   }
   return {...p,ask,source,tip:[p.tip,methods[k]].filter(Boolean).join(" ")}
 })
}
