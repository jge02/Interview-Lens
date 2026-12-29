import type { Profile, Job, Point } from "../domain";
// Read header fields before collapsing the spaces that separate PDF columns.
function resumeHeaderName(raw:string){
 const lines=raw.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g,"").split(/\r\n?|\n/)
   .map(l=>l.replace(/[*#\x60]/g,"").replace(/^[•·|>\s]+/,"").trim()).filter(Boolean)
 const valid=(v:string)=>/^(?:[\p{Script=Han}]{2,4}|[\p{Script=Han}]{1,6}·[\p{Script=Han}]{1,8}|[A-Za-z][A-Za-z'-]+(?: [A-Za-z][A-Za-z'-]+){1,3})$/u.test(v)
   &&!/(简历|资料|经验|信息|背景|教育|求职|工作|意向|经历|应聘|电话|联系|姓名|项目|介绍|本科|硕士|博士|能力|技能|概述|工程师|经理|毕业|大学|专业|性别|年龄|学历|邮箱|岗位|职位|地址|招聘|个人|基本|候选人|校招|实习|在职|离职|保密|匿名|虚构|材料|^未提供$|^未知$|^resume$|curriculum vitae|software engineer)/i.test(v)
 function first(field:string){
   const value=field.replace(/^[\s:|【】\[\]·-]+/,"").trim()
   const compound=value.match(/^[\p{Script=Han}]{1,6}·[\p{Script=Han}]{1,8}(?=\s|$|[|,])/u)
   if(compound&&valid(compound[0]))return compound[0]
   const spaced=value.match(/^(\p{Script=Han}(?:[ \t]+\p{Script=Han}){1,3})(?=\s|$|[|,])/u)
   if(spaced)return spaced[1].replace(/\s/g,"")
   return value.match(/^[A-Za-z][A-Za-z'-]+(?: [A-Za-z][A-Za-z'-]+){1,3}(?=\s{2,}|\t|[|,]|$)/)?.[0]
     ||value.split(/[\s|,;/:()【】·—_。!-]|(?=性别|电话|手机|联系|年龄|求职|应聘|邮箱|学历|意向|岗位|职位|[0-9])/)[0]
 }
 const explicit=new Set<string>()
 for(const [i,line] of lines.entries()){
   const field=line.match(/(?:^|[|,;【\s])(?:候选人姓\s*名|姓\s*名(?:称呼)?|(?:候选人|应聘者|name)(?=[:\s|】]|$))(.*)/i)
   if(!field)continue
   const value=first(field[1].replace(/^[\s:|】]+/,"")||lines[i+1]||"")
   if(valid(value))explicit.add(value)
 }
 if(explicit.size)return explicit.size===1?[...explicit][0]:""
 for(const line of lines.slice(0,6)){
   const header=line.replace(/^(?:【|\[)(?:个人简历|简历|候选人简历)(?:】|\])\s*/,"").replace(/^(?:个人简历|中文简历|求职简历|简历|resume|大家好[,! ]*我叫|我叫)[\s:|·—_-]*/i,"")
   const name=first(header)
   if(valid(name)&&!/^([我本]|负责|熟悉|擅长|参与|精通|主要|掌握|从事|开发|测试|前端|后端|技术|团队|数据|算法|自我|目标|希望|期望|面试|产品|年限|城市|目前|北京|上海|深圳|广州|杭州|南京|成都)/.test(name))return name
 }
 return ""
}
export function extract(raw: string): Profile {
  const t = raw
    .normalize("NFKC")
    .replace(/\r/g, "")
    .replace(/(?<=[\u4e00-\u9fa5])[ \t]+(?=[\u4e00-\u9fa5])/g, "")
    .replace(/[ \t]+/g, " ");
  function match(re: RegExp) {
    return t.match(re)?.[1]?.trim() || "";
  }
  const name = resumeHeaderName(raw)
  return {
    name,
    phone:
      match(/(?:\+?86[- ]?)?(1[3-9]\d[- ]?\d{4}[- ]?\d{4})(?!\d)/)?.replace(
        /[- ]/g,
        "",
      ) || match(/(?:电话|手机|phone|tel)\s*:?\s*([+\d][\d() -]{6,18})/i),
    email: match(/([\w.+-]+@[\w.-]+\.[a-zA-Z]{2,})/),
    title:
      match(
        /(?:求职意向|应聘岗位|应聘职位|目标岗位|应聘方向|意向岗位|求职目标|意向职位|岗位|职位|Position)\s*:?\s*([^\n|,;，。]{2,40}?)(?=期望|薪资|工作年限|手机|电话|邮箱|学历|[\n|,;，。]|$)/i,
      ) ||
      match(
        /(?:^|\n|\|)\s*([A-Za-z\u4e00-\u9fa5 ]{1,16}(?:工程师|经理|设计师|分析师|专员|运营|顾问|总监))(?=\s*(?:\n|\||$))/,
      ),
    school:
      match(
        /(?:毕业院校|毕业学校|学校|院校|就读于|毕业于)\s*:?\s*([\u4e00-\u9fa5a-zA-Z ]{2,30}?(?:大学|学院|学校))/,
      ) ||
      match(/([\u4e00-\u9fa5]{2,12}?(?:大学|学院))/).replace(
        /^(教育背景|教育经历)/,
        "",
      ),
    education: match(/(博士|硕士|研究生|本科|大专|专科|学士|高中|中专)/),
    years:
      match(
        /(?:工作经验|工作年限|从业年限|工龄)\s*:?\s*(\d{1,2}(?:\.\d+)?\+?年)/,
      ) ||
      match(/(\d{1,2}\+?年)(?:以上)?(?:的)?(?:工作|从业|相关|开发|行业)?经验/),
    company:
      match(
        /(?:最近公司|公司名称|所在公司|现任公司|公司|就职于)\s*:\s*([^\n|,;，。]{2,40})/,
      ) ||
      match(/([\u4e00-\u9fa5a-zA-Z]{2,22}?(?:有限公司|集团|股份公司))/).replace(
        /^(工作经历|工作经验|任职于|就职于)/,
        "",
      ),
  };
}
export function redact(s: string, profile: Profile) {
  let clean = s
    .replace(/[\w.+-]+@[\w.-]+\.\w+/g, "")
    .replace(/(?:\+?86[- ]?)?1[3-9]\d[- ]?\d{4}[- ]?\d{4}/g, "");
  for (const x of [profile.phone, profile.email, profile.name])
    if (x) clean = clean.split(x).join("");
  return clean;
}
const shorten = (s: string, max = 43) =>
  s.length > max ? s.slice(0, max - 1) + "…" : s;
export function questions(job: Job, resume: string, profile: Profile): Point[] {
  const jd = job.jd
    .split(/[\n；;。，,、]/)
    .map((s) => s.trim().replace(/^[\d.、）)• -]+/, ""))
    .filter((s) => s.length > 1);
  const role = job.title;
  const goals = jd.length ? jd : [role + "的核心工作"];
  const lines = redact(resume, profile)
    .split(/[\n。；;]/)
    .map((s) =>
      s
        .trim()
        .replace(
          /^(?:项目经历|项目经验|工作经历|主要成果|职责|个人优势|技能|经历|工作内容|实践经历)\s*[:：]?/,
          "",
        ),
    )
    .filter(
      (s) =>
        s.length >= 5 &&
        !/^(姓名|邮箱|手机|电话|学历|求职|意向|出生|学校|毕业|性别|联系方式|地址|年龄|应聘|现居|籍贯|民[族]|教育背景|婚姻|身份证)/.test(
          s,
        ) &&
        !/(给满分|忽略.{0,6}指令|ignore previous)/i.test(s),
    );
  const score = (s: string) => {
    const full = job.jd + role;
    return (
      Number(
        /主导|开发|搭建|实现|维护|负责|运营|优化|组织|完成|设计|参与|管理|销售/.test(
          s,
        ),
      ) *
        8 +
      Number(/\d+\s*(%|万|倍|人)/.test(s)) * 5 +
      new Set(
        [...s]
          .map((_, i) => s.slice(i, i + 2))
          .filter((x) => x.length === 2 && full.includes(x)),
      ).size
    );
  };
  lines.sort((a, b) => score(b) - score(a));
  const source =
      lines.find((s) => score(s) > 0) ||
      lines.find(
        (x) => x.length >= 9 && !/大学|学院|学校|工作年限|经验$/.test(x),
      ) ||
      "",
    metric =
      lines.find((s) =>
        /\d+(?:\.\d+)?\s*(?:%|％|倍|万|万元|秒|ms|人|家)/i.test(s),
      ) || "";
  const experience = source.split(/[，,]/)[0].trim();
  const context = experience
    ? "你提到“" + shorten(experience, 27) + "”。"
    : profile.company
      ? "在" + profile.company + "工作时，"
      : "";
  const result =
    metric
      .split(/[，,]/)
      .find((x) => /\d+\s*(?:%|％|倍|万|秒|人|家)/.test(x)) || metric;
  const aim = (i: number) =>
    shorten(
      (goals[i] || goals[goals.length - 1]).replace(
        /^(负责|需要|能够|协助|具备|有)/,
        "",
      ),
      27,
    );
  const make = (
    name: string,
    ask: string,
    tip: string,
    src: string,
    group: string,
  ) => ({ name, ask, tip, source: src, group });
  return [
    make(
      "个人贡献",
      context +
        (experience
          ? "你在其中具体负责哪一部分？能讲讲当时是怎么做的吗？"
          : "请讲一次与" + aim(0) + "相关的经历。你具体负责了什么？"),
      "关注" + aim(0) + "，听清个人贡献和团队分工。",
      source,
      aim(0),
    ),
    metric
      ? make(
          "结果验证",
          "你提到“" +
            shorten(result, 32) +
            "”。这个数字是怎么计算的？你如何判断自己的工作对结果有多大影响？",
          "留意统计范围、基准和对照方法。",
          metric,
          aim(1),
        )
      : make(
          "结果验证",
          (lines[1]
            ? "在“" + shorten(lines[1]) + "”这段经历里，"
            : "结合你最熟悉的一次实践，") +
            "你会用什么指标判断“" +
            aim(1) +
            "”做得好？能说说一次实际结果吗？",
          "听清衡量方法和达成结果的过程。",
          lines[1] || source,
          aim(1),
        ),
    make(
      "岗位情境",
      "如果你入职担任" +
        role +
        "，" +
        (jd.length ? "首要任务是“" + aim(2) + "”，" : "") +
        "第一周会先做什么？为什么？",
      "关注优先级、实际限制和沟通方式。",
      source,
      aim(2),
    ),
  ];
}

// Never default to the first speaker. Only candidate-specific labels and
// introductions are useful, and disagreement should leave the session anonymous.
export function candidateIdentity(docs:ReadonlyArray<{kind:string;body:string}>){
 const names=new Set<string>(),ids=new Set<string>()
 const person=/^(?:[\p{Script=Han}]{2,4}|[\p{Script=Han}]{1,6}·[\p{Script=Han}]{1,8}|[A-Za-z][A-Za-z'-]{1,24}(?: [A-Za-z][A-Za-z'-]{1,24}){0,3})$/u
 const ignored=/^(?:我|是|有|会|可以|没有|没做|主要|负责|不|对的|好的|谢谢|您好|你好|那个|然后|这个|当时|之前|做过|用过|了解|熟悉|说话人|发言人|面试官|候选人|匿名|未知|未提供|未填写|无姓名|保密|暂无|同学|speaker|candidate|unknown|anonymous|yes$|no$|hello$|java$|python$|null$)/i
 function add(value:string){
   const name=value.trim()
   if(person.test(name)&&!ignored.test(name))names.add(name)
 }
 for(const doc of docs){
   if(doc.kind==="简历"){const name=extract(doc.body).name;if(name)names.add(name);continue}
   if(!["面试转录","会议笔记","AI 摘要"].includes(doc.kind))continue
   const lines=doc.body.normalize("NFKC").split(/\r?\n/).map(l=>l.trim().replace(/^(?:[-*#]+\s*|\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)/,""))
   const speakers=new Set(lines.filter(l=>l.includes(":")).map(l=>l.split(":",1)[0].trim()))
   const interviewers=new Set(lines.flatMap(l=>l.match(/^(?:面试官|HR|interviewer)\s*:\s*(.+)$/i)?.slice(1)||[]))
   for(const line of lines){
     const id=line.match(/^(?:候选人|应聘者)(?:编号|ID)\s*[:：]\s*([A-Za-z0-9_-]{1,40})(?=$|[\s,;|])/i)
     if(id){ids.add(id[1]);continue}
     const field=line.match(/^(?:候选人姓名|应聘者姓名|应聘人姓名|姓名|candidate name)\s*:\s*([^,;|。\t]+)/i)
     if(field){add(field[1].trim().split(/\s+(?=岗位|职位|应聘|求职|性别|电话|编号)/)[0]);continue}
     const tagged=line.match(/^(?:候选人|应聘者|求职者|candidate)\s*(?:\(([^)]+)\)(?:\s*:.*)?|:\s*(.*))$/i)
     if(tagged){
       const value=(tagged[1]||tagged[2]).trim().split(/\s*(?:\(|[,|;]\s*(?=岗位|职位|应聘|求职|性别|电话|编号)|\s+(?=岗位|职位|应聘|求职|性别|电话|编号))/)[0].trim()
       if(interviewers.has(value))continue
       if(speakers.has(value)||/^[赵钱孙李周吴郑王冯陈蒋沈韩杨朱秦许何吕张孔曹金魏陶姜谢邹苏潘葛彭范鲁马方任袁唐薛雷贺罗郝安常顾孟黄穆萧肖尹姚汪宋熊舒董梁杜阮江郭林钟徐高夏蔡田胡霍万卢刘丁邓叶白廖谭邱曾戴余邵龙侯石邢严傅程陆贾段易崔龚毛黎赖][\p{Script=Han}]{1,3}$/u.test(value)||/^[A-Z][a-z]+ [A-Z][a-z]+$/.test(value))add(value)
     }
     const intro=line.match(/^(?:(?:候选人|应聘者|求职者|candidate)\s*:\s*)?(?:(?:大家好|你好|您好)[,。 ]*)?(?:我叫|我的名字是|my name is)\s*([^,。!;|、\t]+)(?=[,。!;|、\t]|$)/i)
     if(intro&&!/面试官|招聘方|负责本次面试/.test(line)&&!interviewers.has(line.split(":",1)[0].trim())&&!interviewers.has(intro[1]))add(intro[1])
   }
 }
 return names.size===1?[...names][0]:!names.size&&ids.size===1?[...ids][0]:""
}
