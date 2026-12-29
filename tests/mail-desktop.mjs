import {expect} from "@playwright/test"
import {_electron} from "playwright"
import assert from "node:assert/strict"
import path from "node:path"
import fs from "node:fs"

const test=fs.mkdtempSync(path.resolve(".local/LensMailQA-"))
const executablePath=path.resolve("../../../../LensElectron-45.8.2/electron.exe")
const browser=await _electron.launch({executablePath,args:[path.resolve("desktop"),"--user-data-dir="+test],env:{...process.env,APPDATA:test,LOCALAPPDATA:test,DEEPSEEK_API_KEY:"",LIVE_AI:"0"},timeout:85000})
try{
 const p=await browser.firstWindow({timeout:85000})
 await p.waitForURL("http://127.0.0.1:3214/",{timeout:85000})
 p.setDefaultTimeout(12000)
 p.on("pageerror",e=>console.error(e.message))
 await p.locator(".startPage").waitFor()
 assert((await browser.evaluate(({app})=>app.getPath("userData"))).startsWith(test))
 const seed=await p.evaluate(async()=>{
  localStorage.setItem("lens-local-only","1")
  const {rev}=await (await fetch("/api")).json()
  return (await fetch("/api",{method:"POST",headers:{"content-type":"application/json","x-lens":"1"},body:JSON.stringify({op:"job",rev,job:{title:"算法工程师",jd:"负责算法研发，熟悉检索和评估方法。"}})})).ok
 })
 assert(seed)
 await p.reload()
 await browser.evaluate(({app})=>{
  const require=process.getBuiltinModule("module").createRequire(app.getAppPath()+"/main.cjs")
  const proto=require("imapflow").ImapFlow.prototype
  proto.connect=async function(){if(!this.options.disableAutoIdle)throw Error("auto idle enabled")}
  proto.mailboxOpen=async (name,opts)=>({uidValidity:1n,uidNext:3,readOnly:name==="INBOX"&&opts.readOnly})
  proto.search=async function(){return globalThis.arrived?[3,4]:[2]}
  proto.fetchAll=async()=>[3,4].map(uid=>({uid,size:800,envelope:{subject:"面试邀请",messageId:"<test@example.org>",from:[{address:"hr@example.org"}]}}))
  proto.fetchOne=async()=>({source:Buffer.from([
   "Content-Type: multipart/mixed; boundary=test","","--test","Content-Type: text/plain; charset=utf-8","",
   "候选人：张三","应聘岗位：算法工程师","面试时间：周五 14:00","--test","Content-Type: text/plain; charset=utf-8",
   'Content-Disposition: attachment; filename="resume.txt"',"","姓名：张三","项目经历：开发检索系统并优化 SQL 查询。","--test--",""
  ].join("\r\n"))})
  proto.close=()=>{}
 })
 const click=t=>p.getByText(t,{exact:true}).first().click()
 await click("工作偏好");await click("邮箱同步")
 await p.locator('.mailSetup input[type=email]').fill("lens-test@qq.com")
 await p.locator('.mailSetup input[type=password]').fill("dummy-not-real")
 await click("验证并开启同步")
 await p.locator(".mailOnline").waitFor()
 assert(!JSON.stringify(await p.evaluate(()=>window.lensDesktop.mail("status"))).includes("dummy-not-real"))
 await click("立即同步")
 await p.getByText(/每 3 分钟自动同步/).waitFor()
 await p.waitForTimeout(400)
 await p.screenshot({path:".local/mail-settings.png"})
 await click("工作台")
 await p.locator(".launch button").first().click()
 await p.locator(".intake textarea").first().fill("未完成的手动草稿")
 await browser.evaluate(()=>{globalThis.arrived=true})
 await p.evaluate(()=>window.dispatchEvent(new Event("online")))
 await expect.poll(()=>p.evaluate(async()=>!!(await window.lensDesktop.mail("status")).items[0]?.resume),{timeout:12000}).toBe(true)
 assert.equal(await p.locator(".intake textarea").first().inputValue(),"未完成的手动草稿")
 const apps=()=>p.evaluate(async()=>(await (await fetch("/api")).json()).data.apps)
 assert.equal((await apps()).length,0)
 await click("工作台")
 await expect(p.locator(".mailRow")).toHaveCount(1)
 await p.locator(".mailRow").getByText(/周五 14:00.*已匹配常用岗位/).waitFor()
 await p.waitForTimeout(400)
 await p.screenshot({path:".local/mail-home.png"})
 await click("核对材料")
 assert.equal(await p.locator(".fields select").first().inputValue(),"算法工程师")
 assert.equal((await apps()).length,0)
 await click("确认并生成面试提纲")
 await p.locator(".prepCard").first().waitFor()
 const records=await apps()
 assert.equal(records.length,1)
 assert(records[0].resume.includes("检索系统"))
 assert(records[0].job.jd.includes("评估方法"))
 assert.equal(records[0].name,"张三")
 await click("工作台")
 assert.equal(await p.locator(".mailRow").count(),0)
 await p.locator(".launch button").first().click()
 assert.equal(await p.locator(".intake textarea").first().inputValue(),"未完成的手动草稿")
 await p.evaluate(()=>window.lensDesktop.mail("disconnect"))
 console.log("mail desktop passed: settings, network recovery, duplicate, draft, attachment, template, confirmation")
}finally{
 await browser.evaluate(({BrowserWindow,app})=>{for(const w of BrowserWindow.getAllWindows())w.destroy();app.quit()}).catch(()=>{})
 await browser.close().catch(()=>{})
}
