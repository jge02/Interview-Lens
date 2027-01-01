// No live audio, network services or persistent profile.
import { build } from "esbuild"
import { chromium } from "playwright"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const result = await build({
  write: false,
  bundle: true,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "fake-audio",
      setup(b) {
        b.onResolve({ filter: /^\.\/capture$/ }, () => ({ path: "capture", namespace: "test" }))
        b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents: "export async function capture(mode,save,add){window.addTurn=add;return async()=>{}}",
        }))
      },
    },
  ],
  stdin: {
    resolveDir: process.cwd(),
    loader: "jsx",
    contents: `
import {createRoot} from "react-dom/client"
import Live from "./app/features/live/live"
import {JobLibrary,useJobDraft} from "./app/features/jobs/JobLibrary"
const root=createRoot(document.querySelector("main"))
const points=Array.from({length:13},(_,i)=>({name:"检索"+i,group:i<4?"专业能力":i<9?"潜力素质":"价值观",ask:"如何设计检索流程？"+i,tip:"",source:""}))
const app={id:"stress",name:"模拟",resume:"",job:{title:"测试",jd:"测试",points},sessions:[{points}]}
const jobs=[{title:"岗位甲",jd:"原始内容"},{title:"岗位乙",jd:"其他内容",standard:["专业能力 · 实现","潜力素质 · 复盘","价值观 · 沟通","验证依据 · 数据"].join("\\n")}]
function MockExtraction(){
 const draft=useJobDraft()
 return <JobLibrary draft={draft} aiReady rules={[[],[],[]]} data={{jobs:[]}} workspace={{note:()=>{},start:()=>{},send:async(op,b)=>{
 window.operations.push(op)
 const item={name:"系统集成",detail:"验证接口",quote:"负责系统集成"}
 if(op==="describe")return {msg:"已过滤重复考察点",extra:JSON.stringify({title:"交付工程师",jd:b.job.jd,topics:[item.name],skillNotes:[item]})}
 if(op==="extractSkills")return {extra:JSON.stringify({topics:[item.name],skillNotes:[item]})}
 }}}/>
}
window.checkExtraction=()=>{window.operations=[];root.render(<MockExtraction/>)}
function Jobs(){
 const draft=useJobDraft()
 return <JobLibrary draft={draft} rules={[[],[],[]]} data={{jobs}} workspace={{note:()=>{},send:async(op,b)=>{if(window.fail)return;window.saved=b.job;return {}}}}/>
}
window.live=()=>root.render(<div className="jointDesk"><Live app={app} order={points.map((_,i)=>i)} onBusy={()=>{}} finish={async()=>false}/></div>)
root.render(<Jobs/>)
`,
  },
})
const browser = await chromium.launch({ channel: "msedge", headless: true })
try {
  const p = await browser.newPage()
  p.setDefaultTimeout(5000)
  p.on("pageerror", (e) => console.error(e.message))
  await p.route("**/*", (r) => r.fulfill({ contentType: "text/html", body: "<main></main>" }))
  await p.goto("http://127.0.0.1:3329/")
  for (const file of [
    "shared/styles/tokens",
    "shared/styles/global",
    "features/live/live",
    "shared/styles/controls",
    "features/jobs/jobs",
  ]) {
    await p.addStyleTag({ content: readFileSync("app/" + file + ".css", "utf8") })
  }
  await p.addScriptTag({ content: result.outputFiles[0].text })
  const click = (name) => p.getByRole("button", { name, exact: true }).click()
  const jd = p.getByPlaceholder("粘贴岗位职责", { exact: false })
  // Confirmations should not discard drafts when cancelled by button or Escape.
  await p.getByLabel("岗位原文", { exact: true }).fill("原岗位内容")
  const upload = () =>
    p
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "模拟岗位.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("模拟岗位要求"),
      })
  await upload()
  const modal = p.getByRole("dialog", { name: "替换岗位原文？" })
  await modal.waitFor()
  assert(await modal.getByRole("button", { name: "取消" }).evaluate((el) => document.activeElement === el))
  assert.equal(
    await modal.locator(".danger").evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(180, 35, 50)",
  )
  await p.keyboard.press("Escape")
  await modal.waitFor({ state: "detached" })
  await upload()
  await click("取消")
  await modal.waitFor({ state: "detached" })
  assert.equal(await p.getByLabel("岗位原文", { exact: true }).inputValue(), "原岗位内容")
  await p.getByLabel("岗位原文", { exact: true }).fill("")
  await click("岗位甲")
  await jd.fill("修改后的要求")
  await click("岗位乙")
  await click("继续编辑")
  assert.equal(await jd.inputValue(), "修改后的要求")
  await click("新增岗位")
  await p.evaluate(() => (window.fail = true))
  await click("保存并切换")
  assert.equal(await jd.inputValue(), "修改后的要求")
  await p.evaluate(() => (window.fail = false))
  await click("岗位乙")
  await click("保存并切换")
  assert.equal(await jd.inputValue(), "其他内容")
  assert.equal(await p.evaluate(() => window.saved.jd), "修改后的要求")
  await click("新增岗位")
  await p.getByLabel("岗位原文", { exact: true }).fill("未应用原文")
  await click("岗位甲")
  assert(await p.getByText("保存并切换").isDisabled())
  await click("放弃修改")
  assert.equal(await jd.inputValue(), "原始内容")
  await click("导入岗位原文")
  await p.getByLabel("岗位原文", { exact: true }).fill("离线导入的岗位要求")
  await click("填入岗位要求")
  await click("岗位乙")
  await click("保存并切换")
  assert.equal(await p.evaluate(() => window.saved.jd), "离线导入的岗位要求")
  assert.equal(await p.locator(".jobStandard").count(), 0)
  assert.equal(await p.getByText("岗位评估标准", { exact: false }).count(), 0)
  await p.getByLabel("添加专业能力考察点", { exact: true }).fill("接口设计，联调、结果验证，接口设计")
  await jd.focus()
  assert.equal(await p.locator(".editTag").count(), 3)
  await p.getByLabel("专业能力考察点 2", { exact: true }).fill("数据联调")
  await jd.focus()
  await click("移除专业能力考察点 结果验证")
  assert.equal(await p.locator(".editTag").count(), 2)
  assert.equal(await p.locator(".jobFields").count(), 1)
  await p.getByLabel("专业能力考察点 1", { exact: true }).fill("系统设计")
  await jd.focus()
  await p.getByPlaceholder("请输入面试岗位").fill("新岗位")
  assert.ok(await p.locator(".jobSave .btn.primary").isEnabled())
  await click("加入岗位库")
  const template = await p.evaluate(() => window.saved)
  assert.deepEqual(template.topics, ["系统设计", "数据联调"])
  assert.match(template.criteria[0], /^系统设计/)
  assert.equal("standard" in template, false)
  console.log("Job tags saved without legacy standards")
  console.log("job switch, cancel, failed save, save, raw draft and discard passed")
  await p.evaluate(() => window.checkExtraction())
  await p.getByLabel("岗位原文", { exact: true }).fill("交付工程师，负责系统集成")
  await click("AI 提取岗位信息")
  await p.getByText("已过滤重复考察点").waitFor()
  const tag = p.getByLabel("专业能力考察点 1", { exact: true })
  const card = p.getByRole("tooltip")
  await tag.hover()
  await card.waitFor()
  assert.match(await card.innerText(), /考察内容/)
  assert.match(await card.innerText(), /负责系统集成/)
  await p.keyboard.press("Escape")
  await card.waitFor({ state: "hidden" })
  await click("确认填入表单")
  await click("AI 提取考察点")
  await click("重新提取")
  await p.waitForFunction(() => window.operations.length === 2)
  await p.getByRole("button", { name: "移除专业能力考察点 系统集成" }).waitFor()
  assert.deepEqual(await p.evaluate(() => window.operations), ["describe", "extractSkills"])
  assert.equal(await p.getByLabel("专业能力考察点 1", { exact: true }).inputValue(), "系统集成")
  assert.equal(await jd.inputValue(), "交付工程师，负责系统集成")
  await p.setViewportSize({ width: 850, height: 640 })
  await tag.hover()
  await card.waitFor()
  assert.ok(
    await card.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return r.left >= 0 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth
    }),
  )
  await tag.click()
  await card.waitFor({ state: "hidden" })
  await tag.fill("接口验证")
  await jd.focus()
  await tag.hover()
  assert.equal(await card.count(), 0)
  await click("移除专业能力考察点 接口验证")
  await p.setViewportSize({ width: 1280, height: 720 })
  console.log("Partial preview, independent tags and original fields passed")
  await p.evaluate(() => window.live())
  await click("开始面试")
  await p.waitForFunction(() => window.addTurn !== undefined)
  const stats = await p.evaluate(async () => {
    const list = document.querySelector(".liveGrid section")
    const timings = []
    for (let i = 0; i < 1200; i++) {
      const time = performance.now()
      const changed = new Promise((resolve) => {
        const observer = new MutationObserver(() => {
          if (list.lastElementChild?.textContent.includes("#" + i + "#")) {
            observer.disconnect()
            resolve()
          }
        })
        observer.observe(list, { childList: true, subtree: true, characterData: true })
      })
      window.addTurn({
        time: i * 6000,
        role: i % 2 ? "候选人" : "面试官",
        text: "请说明具体的检索流程，如何验证准确率和响应时间，如何复盘改进。#" + i + "#",
      })
      await changed
      const gap = list.scrollHeight - list.clientHeight - list.scrollTop
      timings.push(performance.now() - time)
      if (i === 30) {
        if (gap > 2) throw Error("not following")
        list.scrollTop = 0
        await new Promise((resolve) => setTimeout(resolve, 80))
      }
      if (i === 36) {
        const btn = document.querySelector(".resumeTranscript")
        if (list.scrollTop > 2 || !btn?.textContent.includes("6 条"))
          throw Error("lost scroll position or count " + btn?.textContent)
        btn.click()
        await new Promise((resolve) => setTimeout(resolve, 80))
      }
      if (i > 36 && gap > 2) throw Error("resume failed")
    }
    return {
      saved: JSON.parse(localStorage.getItem("lens-live-stress-0")).length,
      articles: list.querySelectorAll("article").length,
      ms: [0, 500, 1100].map((start) => {
        const sorted = timings.slice(start, start + 100).sort((a, b) => a - b)
        return { start, median: sorted[49], p95: sorted[94], max: sorted[99] }
      }),
    }
  })
  console.log(JSON.stringify(stats))
  assert.equal(stats.saved, 1200)
  assert.equal(stats.articles, 1200)
} finally {
  await browser.close()
}
