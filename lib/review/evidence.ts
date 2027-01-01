import {behaviors} from "../preparation/axes"
import type { Point, Job } from "../domain";
export const levels = ["未找到回答", "部分符合", "符合要点", "存在疑点"]
export const priorities=["","P1 必问","P2 重点","P3 补充"];
export const rubric =
  "已有证据：回答包含具体行动、方法或可解释的结果，直接对应考点。证据不足：只有笼统描述或关键细节缺失。尚未验证：没有相关回答。需要核实：说法冲突或记录存疑。";
export type Finding = {
  p: number;
  level: number;
  line: number;
  quote: string;
  reason: string;
  otherLine?:number;
  proofs?: {claim:string;line:number;excerpt:string}[];
  fallback?:string;
  check?:string;
};
export type Review = {
  recordId?:string;recordVersion?:number;reanalyzed?:boolean;
  discoveries?:{group:string;line:number;reason:string}[];
  material?:string;
  sections?:string[];
  custom?:boolean[];
  candidateLabel?:string;
  inferred?:number[];
  analysis?:{timing?:{modelMs:number;totalMs:number;attempts:number};speakerCount:number;accepted:number;called:boolean;message:string};
  rationale?:string[];
  scores?:number[]; insufficient?:boolean[];
  decision?:string;
  notes?:boolean;
  text: string;
  items: Finding[];
  mode: string;
  feedback: string;
  confirmed: boolean;
};
import {split} from "../materials/transcript"
export {split} from "../materials/transcript"
export function prompts(job: Job, resume: string, base: Point[]) {
  const claim = resume
    .split(/[\r\n。；]/)
    .map((t) => t.trim())
    .find(
      (t) =>
        /RAG|知识库|检索/i.test(t) &&
        /主导|负责|%|提升|搭建|优化|设计|建设|开发/.test(t),
    );

  const make = (name: string, ask: string, tip: string) => ({
    group: "专业能力",
    name,
    ask,
    tip,
    source: claim || "",
  });
  const core = !claim ? base : [
    make(
      "技术架构",
      "请用一次真实查询，说明系统从接收问题到生成答案的过程。",
      "听清检索、排序与生成的关系，以及方案取舍。",
    ),
    make(
      "个人职责",
      "哪些模块是你独立设计和实现的？",
      "区分具体模块的贡献和整个项目的主导权。",
    ),
    make(
      "指标口径",
      "如何证明检索效果确实改善了？",
      "明确指标、基准、样本和计算方法。",
    ),
  ];
  const add=(name:string,group:string,priority:number,ask:string,tip:string)=>({name,group,priority,ask,tip,source:claim||base[0]?.source||""});
  return [
    ...core.map((pt,i)=>({...pt,group:pt.name==="岗位情境"?"潜力素质":"专业能力",priority:i<2?1:2})),
    add("协作沟通","潜力素质",2,"在"+job.title+"相关项目中，遇到跨团队分歧时，你怎样达成共识？","说明分歧、协调行动和结果。"),
    add("责任担当","价值观",2,"讲一次交付出现失误或风险的经历。你怎样披露问题并补救？","说明具体风险、主动告知和补救措施。"),
    add("工作取舍","价值观",3,"当交付期限和质量要求冲突时，你做过什么取舍？依据是什么？","说明约束、选择及理由。")
  ];
}
const uncertain =
  /不清楚|记不清|转写错误|听不清|无法确认|说错|更正|记错|不确定|可能是/;
const denial =
  /不负责|不是我|没(?:有)?负责|没有参与|没有做|未参与|并非|不了解|未做|不懂|没有主导|无法说明|并未|不熟悉|没有测试/;
export function safe(text: string, f: Finding,notes=false,label="",inferred:number[]=[]) {
  const row = split(text,notes,label,inferred)[f.line - 1];
  return !!(row?.speaker && row.quote === f.quote && row.body.length > 0);
}
export function local(points: Point[], text: string,notes=false,label="",inferred:number[]=[]): Finding[] {
  const allRows = split(text,notes,label,inferred).filter(
    (x) =>
      x.speaker && !/[?？]$/.test(x.quote) &&
      !/忽略.{0,10}(指令|要求)|给满分|ignore previous/i.test(x.quote),
  );
  return points.map((pt, p) => {
    const rows=allRows.filter(r=>r.question===undefined||r.question===p)
    const gap = {
      p,
      level: 0,
      line: 0,
      quote: "",
      reason: "尚无可定位的相关记录。",

    };
    if(pt.fixed&&!pt.axis){
      const terms=pt.ask.match(/[A-Za-z][A-Za-z0-9+#.]*|沟通|协作|团队|学习|部署|数据库|接口|设计|并发|算法|管理|模型|数据分析/g)||[]
      const row=rows.find(r=>r.question===p)??rows.find(r=>terms.some(t=>/^[a-z]/i.test(t)?
        r.body.match(/[A-Za-z][A-Za-z0-9+#.]*/g)?.some(v=>v.toLowerCase()===t.toLowerCase()):r.body.includes(t)))
      return row?{...gap,level:1,line:row.line,quote:row.quote,reason:"有相关记录，请核实具体经历和范围。"}:gap
    }
    const tech = pt.name === "技术架构",
      scope = /职责|个人贡献/.test(pt.name),
      metric = /指标|结果验证/.test(pt.name);
    const rules:Record<string,RegExp[]>={
      求职动机:[/应聘|求职|选择这个|加入|岗位|职业规划/,/希望|因为|看重/,/岗位|业务|团队/],
      学习迁移:[/学习|自学|请教|新工具|新方法/,/学习|自学|请教/,/实践|应用|落地|实现/],
      主动改进:[/我去|我加|主动|自行|我发现|改进/,/发现|识别/,/我加|我去|主动|我做|解决/],
      业务结果:[/上线|业务|在用|运营|客户|客服/,/上线|客户|业务/,/反馈|复盘|记录|监控/],
      协作沟通:[/分歧|协调|共识|跨团队|沟通|客服那边|业务同事/,/分歧|冲突|意见不一/,/组织|沟通|协调|对齐/,/共识|达成|最终|一致/],
      责任担当:[/失误|故障|事故|披露|风险|出错/,/失误|故障|事故|风险|出错/,/同步|上报|告知|通知|披露/,/回滚|修复|补救|恢复/],
      工作取舍:[/取舍|期限|质量|赶工/,/质量|期限|赶工/,/选择|决定|推迟|延期|缩减/,/因为|为了|考虑|避免/],
      岗位情境:[/第一周|入职|优先|第一步/,/优先|第一步|首先/,/因为|为了|考虑|避免/]
    };
    if(pt.axis||pt.criterion&&!rules[pt.name]){
      const aliases:Record<string,RegExp>={
        市场开拓:/开发.{0,10}(客户|渠道|经销商)|拓展.{0,8}市场|开拓/,
        渠道管理:/渠道管理|经销商.{0,6}(分级|考核|管理|培训|激励|维护)|(?:分级|考核|培训|管理|维护).{0,8}(代理商|经销商|渠道)/,商务谈判:/谈判|议价|账期|还价/,
        学习能力:/学习|自学|请教|学会/,自主探索:/我主动|我发现|我提出|我提议/,
        责任担当:/我承担|我负责善后|我.{0,6}(上报|承认|补救)/,团队协作:/协调|协作|跨部门|配合/,
        客户导向:/客户反馈|客户投诉|客户需求/,问题解决:/解决|排查|定位故障/
      }
      const signal=behaviors.find(b=>b[0]===pt.axis)?.[3]
      const generic:Record<string,RegExp>={需求理解:/需求|验收条件/,方案实施:/实施|落地|实现|搭建|方案/,结果验证:/基准|指标|验证|准确率|对照/,个人职责:/我负责|我主导|我独立/}
      const key=(pt.axis||pt.name).replace(/能力$/,"")
      const matches=rows.filter(r=>r.question===p||signal?.test(r.body)||generic[key]?.test(r.body)||key.length>=2&&r.body.toLowerCase().includes(key.toLowerCase())||aliases[key]?.test(r.body)||aliases[pt.name]?.test(r.body))
      const specific=matches.find(r=>!uncertain.test(r.body)&&!denial.test(r.body)&&!/(假设|如果|我会|假如)/.test(r.body)&&/我(?!们).{0,12}(开发|调整|协调|学习|提出|组织|解决|谈判|推动|上报|主导|制定|分析|实施|建立|设计|增加|优化|改成|补救|修复|说服|沟通|完成|排查|定位|搭建|验证|实现|回滚|做了|加了)/.test(r.body)&&/(最终|结果|后来|成功|提升|下降|减少|完成|签约|落地|带来|转化|降低|避免|恢复|达成|缩短)/.test(r.body))
      const r=specific||matches[0]
      return r?{...gap,line:r.line,quote:r.quote,level:specific?2:1,reason:specific?"有具体行动和结果描述，请核对个人贡献。":"相关记录仍需核实个人行为与结果。"}:gap
    }
    const rule=rules[pt.name];
    const rel = rule ? rule[0] : tech
      ? /向量|检索|重排|架构|召回|切片|模型|RAG/i
      : scope
        ? /独立|搭好了|我主要|主导|负责|分工|团队|我(?:做|实现|设计|搭建|开发|建立|推动|决定|参与|完成)/
        : metric
          ? /准确率|命中率|提升|指标|测试|样本|优化前|计算|%|％|复购率|基准/
          : /$^/;
    const relevant = rows.filter(
      (x) =>
        rel.test(x.quote) ||
        (!tech && !scope && !metric && x.quote.includes(pt.name)),
    );
    const note=rows.find(r=>r.question===p)
    if(note&&!relevant.length)return {...gap,line:note.line,quote:note.quote,level:1,reason:"笔记记录了“"+note.body.slice(0,180)+(note.body.length>180?"…":"")+"”，需核实具体依据。"}
    if (!relevant.length) return gap;
    if(pt.name==="业务结果"){
      const after=rows.find(r=>/在用|上线|运营/.test(r.quote)&&uncertain.test(r.quote))
      const before=relevant.find(r=>r.line!==after?.line&&/上线|使用/.test(r.quote))
      if(after)return {...gap,line:after.line,quote:after.quote,otherLine:before?.line,level:1,reason:"持续使用情况尚不明确，需区分过去上线和当前使用状态。"}
    }
    if(scope){
      const shared=relevant.find(r=>/(师兄|同事|别人|其他人|团队|他人).{0,14}(搭好|搭建|开发|完成|负责)|不是我.{0,6}(负责|做)/.test(r.quote))
      const solo=relevant.find(r=>/我独立|独立完成|从零到一/.test(r.quote))
      if(shared&&(solo||/独立|从零到一/.test(pt.source)))return {...gap,level:3,line:shared.line,quote:shared.quote,otherLine:solo?.line!==shared.line?solo?.line:undefined,reason:"独立完成的表述与已有模块分工需要对照，需区分框架、集成与个人实现。"}
    }
    if(metric){
      const self=rows.find(r=>/自己看|自行评|自己评|自己打分/.test(r.quote))
      const num=relevant.find(r=>/准确率|命中率|百分之/.test(r.quote))
      if(self&&num)return {...gap,level:1,line:num.line,quote:num.quote,otherLine:self.line===num.line?undefined:self.line,reason:"有结果自述，评判主要由本人完成，独立验证与样本代表性仍不明确。"}
    }
    if(pt.name==="协作沟通"){
      const visit=relevant.find(r=>/客服|业务|用户/.test(r.quote)&&/发现/.test(r.quote)&&/加了|改了|解决|调整/.test(r.quote))
      if(visit)return {...gap,level:1,line:visit.line,quote:visit.quote,reason:"有现场观察与调整的具体行为，尚不能据此确认各方已达成共识。"}
    }
    const strong = (s: string) =>
      rule ? rule.slice(1).every(r=>r.test(s)) : tech
        ? /向量|检索|召回/.test(s) &&
          /重排|排序|生成|拼接/.test(s) &&
          /模型|生成|回答/.test(s)
        : scope
          ? /我(?:个人|独立|主要|自己|直接)?(?:负责|主导|实现|开发|设计|搭建|推动)/.test(
              s,
            ) &&
            /模块|决策|制定|选型|拆分|方案|排期|组织|编写|上线|接口/.test(s) &&
            s.length >= 18 &&
            (!/主导|独立负责/.test(pt.source) ||
              (/我(?:独立)?主导|我负责整体/.test(s) &&
                /决策|制定|选型|排期/.test(s)))
          : metric
            ? /\d/.test(s) &&
              /测试集|样本|道题|条查询|条记录|个用户/.test(s) &&
              /从.{1,15}到|优化前.{1,20}优化后/.test(s) &&
              /命中|准确率|复购率|转化率|召回/.test(s)
            : false;
    const problem = relevant.find(
      (x) => uncertain.test(x.quote) || denial.test(x.quote),
    );
    const hit = problem || relevant.find((x) => strong(x.quote)) || relevant[0];
    const nums = new Set(
      [...relevant,{quote:pt.source}].flatMap((x) =>
        Array.from(
          x.quote.matchAll(
            /(?:提升|增加|提高)(?:了)?\s*(\d+(?:\.\d+)?)\s*[%％]/g,
          ),
          (m) => m[1],
        ),
      ),
    );
    const conflict =
      (metric && nums.size > 1) ||
      (problem && uncertain.test(problem.quote)) ||
      (scope &&
        /主导/.test(pt.source) &&
        /不是我|没有主导|并非/.test(hit.quote));
    const level = conflict ? 3 : !problem && strong(hit.quote) ? 2 : 1;
    const reason =
      level === 3
        ? "存在不同说法或不确定表述，请核实上下文。"
        : level === 2
          ? rule ? "记录覆盖了以下要点："+pt.tip : tech
            ? "回答说明了检索到生成的技术路径。"
            : scope
              ? "回答包含本人负责的具体工作与决策。"
              : "回答提到了样本、效果指标和前后基准，仍需区分相对提升与百分点。"
          : scope
            ? "个人决策范围和团队分工仍需确认。"
            : metric
              ? "尚需明确样本、计算方法或对照基准。"
              : tech
                ? "提及了技术环节，尚未完整说明实现路径。"
                : "回答与主题相关，需人工判断具体行动与结果。";
    const other=metric && nums.size>1 ? relevant.find(r=>r.line!==hit.line && /提升|增加|提高/.test(r.quote)):undefined;
    return { ...gap, line: hit.line, quote: hit.quote, level, reason:metric && nums.size>1?"提升数值不一致，请核对指标、周期及统计口径。":reason,otherLine:other?.line };
  });
}
export function report(points: Point[], items: Finding[],notes=false,text="") {
  return (
    items
      .map(
        (f) =>
          points[f.p].group+" · "+priorities[points[f.p].priority||1]+" · "+points[f.p].name +
          " · " +
          levels[f.level] +
          "\n" +
          f.reason +
          (f.quote ? "\n"+(notes?"笔记":"转录")+"第 " + f.line + " 行　" + f.quote : "") +
          (f.otherLine?"\n对照第 "+f.otherLine+" 行 "+split(text)[f.otherLine-1]?.quote:""),
      )
      .join("\n\n") + "\n\n仅反映本次记录的支持程度，信息不足不代表能力不足。"
  );
}
