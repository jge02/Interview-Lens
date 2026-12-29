import {chromium} from "@playwright/test"
import assert from "node:assert/strict"
const browser=await chromium.launch({channel:"msedge",headless:true})
try{
 const p=await browser.newPage()
 p.setDefaultTimeout(12000)
 const url=process.env.LENS_TEST_URL||"http://127.0.0.1:3228"
 const token="test-only-"+"x".repeat(32)
 let calls=0
 await p.route("**/api",async route=>{
   const req=route.request()
   if(req.method()==="POST"){
     const payload=req.postDataJSON()
     assert(!req.postData().includes(token))
     if(payload.op==="verifyKey"){
       const valid=req.headers()["x-lens-key"]===token
       return route.fulfill({status:valid?200:401,json:valid?{ok:true}:{error:"验证失败"}})
     }
     if(payload.op==="create"){
       assert.equal(req.headers()["x-lens-key"],token)
       calls++
       // Exercise persistence with synthetic data without contacting the provider.
       const headers={...req.headers()}
       delete headers["x-lens-key"]
       return route.continue({headers,postData:JSON.stringify({...payload,useAI:false})})
     }
   }
   await route.continue()
 })
 await p.goto(url)
 const click=text=>p.getByText(text,{exact:true}).first().click()
 await click("工作偏好")
 const field=p.getByLabel("DeepSeek API Key")
 await field.fill("invalid-test-input")
 await click("验证并启用")
 await p.getByText("验证失败",{exact:true}).waitFor()
 await field.fill(token)
 await click("验证并启用")
 await p.getByText("验证成功，已启用个人密钥。").waitFor()
 assert.equal(await field.inputValue(),"")
 await p.reload()
 await click("工作台")
 await click("面试准备")
 await p.getByLabel("粘贴材料").fill("姓名：许宁\n项目经历：负责订单系统开发。")
 await click("生成速览与提纲")
 await p.locator(".prepCard").first().waitFor()
 assert.equal(calls,1)
 await p.reload()
 await p.locator(".historyLine").first().waitFor()
 await click("工作偏好")
 await p.locator(".keyConfig").getByText("清除",{exact:true}).click()
 await p.getByText("配置 DeepSeek",{exact:true}).waitFor()
 assert.equal(await p.evaluate(()=>sessionStorage.getItem("lens-deepseek-session")),null)
 assert(!(await (await p.request.get(url+"/api")).text()).includes(token))
 console.log("PASS key validation, refresh, request isolation, removal and SQLite persistence")
}finally{await browser.close()}
