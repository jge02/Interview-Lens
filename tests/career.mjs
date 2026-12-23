import {chromium} from "@playwright/test"
import assert from "node:assert/strict"
if(process.env.LIVE_AI!=="1")throw Error("Run with LIVE_AI=1 for one synthetic preparation request.")
const browser=await chromium.launch({channel:"msedge",headless:true})
try{
 const p=await browser.newPage({viewport:{width:1440,height:980}})
 p.setDefaultTimeout(100000)
 const url="http://127.0.0.1:3211"
 await p.goto(url)
 await p.getByText("面试准备",{exact:true}).first().click()
 await p.getByLabel("粘贴材料").fill("测试候选人\n工作经历\n2024.01 - 至今 | 云杉科技 | 后端工程师\n负责订单系统的接口设计，使用 Java 和 Kafka 拆分订单处理流程，P99 从 300ms 降到 120ms。\n2021.07 - 2023.12 | 青岚网络 | 开发工程师\n负责会员平台缓存改造，使用 Redis 降低数据库压力，峰值读请求达到每秒 5000 次。")
 await p.getByPlaceholder("自动识别或输入").fill("后端开发工程师")
 await p.getByText("生成速览与提纲",{exact:true}).click()
 await p.locator(".careerStop").first().waitFor()
 const entry=(await (await p.request.get(url+"/api")).json()).data.apps[0]
 assert.equal(entry.mode,"DeepSeek")
 const e=entry.sessions[0].overview.experience
 assert.equal(e.length,2)
 assert(e.some(x=>x.questions.length))
 for(const [i,item] of e.entries()){
   for(const n of item.questions){
     await p.locator(".careerStop").nth(i).getByRole("button").filter({hasText:"Q"+String(n+1).padStart(2,"0")}).click()
     await p.locator("#prep-question-"+n+":focus").waitFor()
   }
 }
 console.log("PASS",e.map(x=>[x.org,x.questions]),entry.job.points.map(q=>q.name))
}finally{await browser.close()}
