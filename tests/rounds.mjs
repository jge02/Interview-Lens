import {chromium} from "@playwright/test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
const folder=process.env.MATERIALS
const sample=(prefix,fallback)=>folder?fs.readFileSync(path.join(folder,fs.readdirSync(folder).find(x=>x.startsWith(prefix+"_")&&x.endsWith(".txt"))),"utf8"):fallback
const text=sample("B","[00:02:18] 候选人：我独立完成了检索系统，准确率95%。\n[00:06:27] 候选人：框架是师兄搭好的，我主要调提示词。\n候选人：准确率主要是自己看。")
const opinions=sample("F","面试官：甲\n专业能力5 潜力素质4 价值观4 结论：通过\n反馈：独立完成开发。\n面试官：乙\n专业能力2 潜力素质3 价值观4 结论：不通过\n反馈：个人职责需核实。")
const url="http://127.0.0.1:3211"
const browser=await chromium.launch({channel:"msedge",headless:true})
try{
const p=await browser.newPage({viewport:{width:1360,height:950}})
p.setDefaultTimeout(7000)
p.on("pageerror",e=>console.log("err",e.message))
const click=t=>p.getByText(t,{exact:true}).first().click()
const shot=async n=>{if(process.env.SHOT)await p.screenshot({path:process.env.SHOT.replace('.png',n+'.png'),fullPage:true})}
const data=async()=> (await (await p.request.get(url+"/api")).json()).data.apps[0]
const local=async el=>{if(await el.count())await el.uncheck()}
await p.goto(url)
await click("分析面试")
await p.getByLabel("面试轮次").selectOption("1")
await p.locator(".quick textarea").fill(text)
await p.locator('.quick input[list]').fill('算法工程师（校招）')
await click("进入本轮记录")
await p.locator('.transcript').waitFor()
await local(p.locator('.recorder input[type=checkbox]'))
await click("逐题分析")
await p.locator(".dashboard").waitFor()
const v=(await data()).sessions[1].review
console.log('direct',v.mode,v.items.map(f=>[f.level,f.line,f.otherLine]))
assert(v.items.some(f=>f.level===3&&f.otherLine))
assert(!v.items.some(f=>f.quote.includes("最后听谁的")))
await click('历史与评价')
await p.getByLabel('反馈所属轮次').selectOption('1')
await p.getByLabel('历史反馈').fill(opinions)
await click("保存历史反馈")
await p.getByText('已更新复面历史反馈').waitFor()
for(const d of ['专业能力','潜力素质','价值观']){await p.locator('.dimTabs button').filter({hasText:d}).click();await p.locator('.anchors button').nth(2).click()}
await p.getByLabel("结论",{exact:true}).selectOption("待定")
await click("确认反馈")
await click('查看评价对照');await p.locator('.doneBox .accent').first().waitFor()
await p.evaluate(()=>scrollTo(0,0))
await shot('compare')
await p.getByLabel('关闭').click();await click('进入终面')
await p.locator('.planBox[open]').waitFor()
assert.equal(await p.locator('.matrix:visible').count(),0)
await local(p.locator('.planBox input[type=checkbox]'))
await click('生成本轮问题')
await p.locator('.question').first().waitFor()
await shot('final')
assert.equal((await data()).sessions[1].review.confirmed,true)
await p.locator('.transcript').fill('候选人：我组织讨论了项目风险。')
await click('保存记录')
await p.getByText('已保存',{exact:true}).waitFor()
await p.locator('.rounds button').first().click()
await click('直接导入本轮记录')
await p.locator('.transcript').waitFor()
assert.equal(await p.locator('.transcript').inputValue(),'')
await p.locator('.rounds button').nth(1).click()
await p.locator('.roundDone').waitFor()
await p.setViewportSize({width:390,height:844})
assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
const a=await data()
assert(a.sessions[1].review.text===text.replace(/\r\n/g,"\n"))
assert(a.sessions[2].review.text.includes("组织讨论"))
console.log("PASS direct transcript, multi-source, comparison, 3 rounds, mobile")
}finally{await browser.close()}
