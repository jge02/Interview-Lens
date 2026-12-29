import test from "node:test";
import assert from "node:assert/strict";
import {
  seed,
  empty,
  upgrade,
  Entry,
  visible,
  forNext,
  checklist,
} from "../lib/domain";
import { questions, extract, redact } from "../lib/materials/resume";
const raw =
  "姓名：许宁\n手机号：138 0000 0000\n邮箱：test@example.invalid\n毕业院校：测试大学\n学历：本科\n3年工作经验\n求职意向：产品经理\n负责搭建会员系统，复购率提升15%。";
const profile = extract(raw);
const job = { title: "产品经理", jd: "负责用户增长，优化留存率" };
const points = questions(job, raw, profile);
const item = (): Entry => ({
  id: "x",
  profile,
  name: profile.name,
  resume: raw,
  job: { ...job, points },
  rounds: [empty(), empty(), empty()],
  mode: "本地生成",
});
test("空工作台与旧档案保留", () => {
  assert.equal(seed().apps.length, 0);
  assert.deepEqual(
    upgrade({ ...seed(), apps: [{ ...item(), id: "demo" }, item()] }).apps.map(
      (x) => x.id,
    ),
    ["x"],
  );
});
test("提取中文简历", () =>
  assert.deepEqual(profile, {
    name: "许宁",
    phone: "13800000000",
    email: "test@example.invalid",
    school: "测试大学",
    education: "本科",
    years: "3年",
    title: "产品经理",
    company: "",
  }));
test("空字段留白", () => {
  assert.equal(extract("个人简历\n项目经历\n负责前端开发").name, "");
  assert.equal(extract("简历").phone, "");
});
test("生成三道与简历和岗位有关的问题", () => {
  assert.equal(points.length, 3);
  assert.match(points[0].ask, /会员系统/);
  assert.match(points[1].ask, /15%/);
  assert.match(points[2].ask, /产品经理/);
  assert.match(points[0].tip, /用户增长/);
  assert(!redact(raw, profile).includes("@"));
  assert(!redact(raw, profile).includes("许宁"));
});
test("无项目时不虚构经历", () => {
  const p = questions(job, "姓名：许宁", profile);
  assert(!p.some((x) => x.ask.includes("简历中提到")));
});
test("跨轮跳过已问清项，保留改写的追问", () => {
  const a = item();
  a.rounds[0].marks = { 0: "answered", 2: "follow" };
  a.rounds[0].edits = { 2: "如何推进？" };
  const qs = forNext(a, 0);
  assert.deepEqual(
    qs.map((x) => x.p),
    [2, 1],
  );
  a.rounds[0].handoff = qs;
  assert.equal(checklist(a, 1)[0].q, "如何推进？");
  assert.equal(checklist(a, 1)[2].state, "answered");
});
test("独立提交之前隐藏前轮记录", () => {
  const a = item();
  a.rounds[0].done = true;
  a.rounds[0].notes = "内部记录";
  a.rounds[0].opinion = "评价";
  const d = { ...seed(), role: 1, apps: [a] };
  assert(!visible(d).apps[0].rounds[0].notes);
  assert(!visible(d).apps[0].rounds[0].opinion);
  a.rounds[1].done = true;
  assert.equal(visible(d).apps[0].rounds[0].notes, "内部记录");
});

test("粘贴简历保留姓名与职位之间的列分隔",()=>{
 for(const [raw,name] of [
   ["陈一鸣  Java 开发工程师 | 3年经验\n项目经历：订单服务","陈一鸣"],
   ["李晓敏 产品经理 应聘岗位：产品经理","李晓敏"],
   ["# 个人简历 — 张三（校招）\n教育背景：本科","张三"],
   ["**姓 名**：王 小 明    性别：男","王小明"],
   ["候选人：陈乙\n岗位：算法工程师\n项目经历：问答系统","陈乙"],
   ["姓名\n许宁\n应聘职位：软件工程师","许宁"],
   ["姓名：张三\n姓名：李四",""],
   ["个人简历\n教育背景\n项目经历：订单系统",""]
 ])assert.equal(extract(raw).name,name,raw)
})
