import {chromium} from "@playwright/test"
import assert from "node:assert/strict"
if(process.env.LIVE_AI!=="1")throw Error("Set LIVE_AI=1 to run the two synthetic DeepSeek requests.")
const browser=await chromium.launch({channel:"msedge",headless:true})
try{
 const p=await browser.newPage({viewport:{width:1440,height:980}})
 p.setDefaultTimeout(65000)
 const url="http://127.0.0.1:3211"
 const click=t=>p.getByText(t,{exact:true}).first().click()
 const state=async()=> (await (await p.request.get(url+"/api")).json()).data.apps[0].review
 await p.goto(url)
 await click("面试评价")
 const raw="WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n请介绍你在推荐项目里负责哪些模块？\n\n00:00:06.000 --> 00:00:12.000\n我主要负责排序模块的接口设计和实现，召回框架由同事搭建。\n\n00:00:13.000 --> 00:00:15.000\n你怎么验证项目效果？\n\n00:00:16.000 --> 00:00:22.000\n我设计了对照实验，使用一千条样本做测试，点击率从百分之五提升到百分之六。"
 await p.locator(".intake input[type=file]").setInputFiles({name:"meeting.vtt",mimeType:"text/vtt",buffer:Buffer.from(raw)})
 await p.locator('.docItem [data-kind="面试转录"]').waitFor()
 await p.getByPlaceholder("自动识别或输入").fill("算法工程师")
 const check=async(text,allowed)=>{
   const response=p.waitForResponse(r=>r.url().endsWith("/api")&&r.request().postDataJSON()?.op==="analyze")
   await click("生成面试评价")
   const res=await response
   if(!res.ok())throw Error((await res.json()).error)
   await p.locator(".reviewBoard").waitFor()
   const r=await state()
   assert(r.inferred?.length)
   assert(r.inferred.every(n=>allowed.includes(n)))
   assert(r.items.some(f=>r.inferred.includes(f.line)&&f.quote===text.split("\n")[f.line-1]))
   console.log("PASS",r.mode,r.inferred,r.analysis.timing)
 }
 await check(raw,[7,13])
 await p.locator(".analysisTrace > summary").click()
 await p.getByText("核对记录并重新分析",{exact:true}).click()
 const anon="说话人 A：请问哪些是你亲自做的？\n说话人 B：我负责推荐系统的排序模块和接口设计，召回是同事完成的。\n说话人 A：你如何验证效果？\n说话人 B：我按用户做了随机分组，对比上线前后的点击率。"
 await p.getByLabel("面试材料",{exact:true}).fill(anon)
 assert.equal(await p.locator(".materials select,.materials input[type=checkbox]").count(),0)
 await check(anon,[2,4])
 await p.locator(".anchors button").nth(2).click()
 const save=p.waitForResponse(r=>r.url().endsWith("/api")&&r.request().postDataJSON()?.op==="save")
 await click("保存草稿")
 assert((await save).ok())
 await p.reload()
 await p.locator(".historyLine").first().click()
 await p.locator(".reviewBoard").waitFor()
 assert((await state()).inferred.length>0)
 console.log("PASS save and reopen")
}finally{await browser.close()}
