// Exercise the direct stop path with a labelled turn and the desktop capture guard.
import {build} from "esbuild"
import {chromium} from "playwright"
import assert from "node:assert/strict"
const bundle=await build({write:false,bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},plugins:[{
 name:"fake-audio",setup(b){
  b.onResolve({filter:/^\.\/capture$/},()=>({path:"capture",namespace:"test"}))
  b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:'export async function capture(mode,save,add){return async()=>add({role:"面试官",time:0,text:"我负责设计检索流程并做了对照测试。"})}'}))
 }
}],stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
 import {createRoot} from "react-dom/client"
 import Interview from "./app/interview/interview"
 import {local} from "./lib/review/evidence"
 import {empty} from "./lib/domain"
 const points=Array.from({length:6},(_,i)=>({name:"检索"+i,group:"专业能力",ask:"如何设计检索流程？"+i,tip:"",source:""}))
 const app={id:"demo",name:"测试",resume:"检索系统",profile:{name:"测试",email:"",phone:""},job:{title:"算法",jd:"检索",points},sessions:[{points,mode:"本地",imported:""}],rounds:[empty(),empty(),empty()]}
 window.calls=0
 window.lensDesktop={capture:v=>window.recording=v,active:()=>{},onKey:()=>()=>{}}
 async function send(op,b){
  if(!["records","analyze"].includes(op))throw Error(op)
  window.calls++
  await new Promise(resolve=>setTimeout(resolve,100))
  if(window.fail)return
  if(op==="records"){app.sessions[0]={...app.sessions[0],records:b.records,selectedRecord:b.selectedRecord};return {data:{apps:[app]}}}
  const review={...b,items:local(points,b.text),feedback:"",mode:"本地",confirmed:false}
  return {data:{apps:[{...app,sessions:[{points,review}]}]}}
 }
 createRoot(document.querySelector("main")).render(<Interview app={app} active={true} guard={{current:null}} send={send}/>)
`}})
const browser=await chromium.launch({channel:"msedge",headless:true})
try{
 for(const fail of [false,true]){
  const p=await browser.newPage()
  p.setDefaultTimeout(4000)
  p.on("pageerror",e=>console.log(e.message))
  await p.route("http://127.0.0.1:3329/",route=>route.fulfill({contentType:"text/html",body:"<main></main>"}))
  await p.goto("http://127.0.0.1:3329/")
  await p.evaluate(v=>window.fail=v,fail)
  await p.addScriptTag({content:bundle.outputFiles[0].text})
  await p.getByText(/进入实时面试/).first().click()
  assert.deepEqual((await p.locator(".workTabs button").allTextContents()).map(x=>x.trim()),["1　面试准备","2　面试记录","3　分析与评分","4　反馈确认"])
  assert.equal(await p.getByText(/已获同意|录制与追问设置|换个角度|面试笔记/).count(),0)
  await p.getByText("开始面试",{exact:true}).click()
  await p.waitForFunction(()=>window.recording===true)
  await p.getByText("结束面试",{exact:true}).click()
  await p.locator(fail?".liveLens [role=alert]":".recordSummary").waitFor()
  await p.waitForFunction(()=>window.recording===false)
  assert.equal(await p.evaluate(()=>window.calls),1)
  assert.equal(await p.evaluate(()=>!!localStorage.getItem("lens-live-demo-0")),fail)
  console.log(fail?"failed save keeps transcript and releases capture":"direct finish saves and releases capture without analyzing")
  if(!fail){
   await p.getByText("开始分析 →",{exact:true}).click()
   await p.locator(".reviewBoard").waitFor()
   assert.equal(await p.getByText("查看材料",{exact:true}).count(),0)
   await p.locator(".workTabs button").last().click()
   await p.locator(".feedbackLayout").waitFor()
   assert.equal(await p.locator(".workTabs .active").innerText(),"4　反馈确认")
   await p.locator(".workTabs button").nth(2).click()
   await p.locator(".reviewBoard").waitFor()
  }
  await p.close()
 }
}finally{await browser.close()}
