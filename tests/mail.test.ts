import test from "node:test"
import assert from "node:assert/strict"
import {EventEmitter} from "node:events"
import {mkdtempSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
const {mailbox}=require("../desktop/mailbox.cjs")
const {fields,qualifies,settings,inspect}=require("../desktop/invitations.cjs")
const config={user:"fake@qq.com",pass:"not-a-real-code",senders:"hr@example.org"}
function meta(uid:number){
 return {uid,size:700,envelope:{subject:"【面试邀请】张三 - 产品经理",messageId:"<"+uid+"@example.org>",from:[{address:"hr@example.org"}]}}
}
class Fake extends EventEmitter{
 offline=false
 ids=[1,2]
 fetched:number[]=[]
 valid=9n
 bad=false
 async connect(){if(this.offline)throw Error("offline");if(this.bad)throw Object.assign(Error(),{authenticationFailed:true})}
 async mailboxOpen(name:string,opts:{readOnly:boolean}){
  assert.equal(name,"INBOX");assert(opts.readOnly)
  return {readOnly:true,uidNext:this.ids.at(-1)!+1,uidValidity:this.valid}
 }
 async search(){return this.ids}
 async fetchAll(list:string){return list.split(",").map(n=>meta(Number(n)))}
 async fetchOne(uid:string){
  this.fetched.push(Number(uid))
  return {source:Buffer.from("Content-Type: text/plain; charset=utf-8\r\n\r\n面试时间：周五 14:00\r\n")}
 }
 close(){this.emit("close")}
}
function setup(){
 const dir=mkdtempSync(join(tmpdir(),"lens-mail-"))
 const c=new Fake()
 const timers:{ms:number;fn:()=>Promise<void>}[]=[]
 const make=()=>mailbox({dir,create:()=>c,notify:()=>{},safe:{isEncryptionAvailable:()=>true,
   encryptString:(x:string)=>Buffer.from(x),decryptString:(b:Buffer)=>b.toString()},
   schedule:(fn:()=>Promise<void>,ms:number)=>{timers.push({fn,ms})}})
 return {make,c,timers}
}
test("mail: fields, domain, sender and subject screening before reading body",async()=>{
 assert.throws(()=>settings({...config,user:"fake@example.org"}))
 assert.equal(fields("【面试邀请】张三 - 产品经理","面试时间：周五 14:00").when,"周五 14:00")
 assert.equal(fields("面试通知","候选人：李四 应聘职位：前端开发").name,"李四")
 assert(!qualifies("面试邀请取消"));assert(!qualifies("回复：面试邀请"))
 const c=new Fake(),m=meta(2)
 m.envelope.from[0].address="other@example.org"
 assert.equal(await inspect(c,m,settings(config),[]),undefined)
 m.envelope.subject="周报"
 assert.equal(await inspect(c,m,settings({...config,senders:""}),[]),undefined)
 assert.deepEqual(c.fetched,[])
})
test("mail: first connection skips history, scheduled check and restart catch up, dedup, ignore",async()=>{
 const {make,c,timers}=setup()
 const m=make()
 const initial=await m.action("connect",config)
 assert.equal(initial.mode,"已连接")
 assert(!JSON.stringify(initial).includes(config.pass))
 assert.deepEqual(c.fetched,[])
 c.ids.push(3)
 assert.equal(timers.at(-1)?.ms,180000)
 await timers.at(-1)?.fn()
 const item=(await m.action("status")).items[0]
 assert.equal(item.title,"产品经理")
 assert(item.issue)
 await m.action("remove",{id:item.id})
 m.stop()
 c.ids.push(4)
 const restarted=make()
 await restarted.start()
 assert.deepEqual(c.fetched,[3,4])
 const next=await restarted.action("sync")
 assert.equal(next.items.length,1)
 assert.deepEqual(c.fetched,[3,4])
 await restarted.action("disconnect")
 assert.equal((await restarted.action("status")).user,"")
 assert.equal((await restarted.action("status")).items.length,1)
})
test("mail: single timer, network recovery, mailbox reset and invalid replacement",async()=>{
 const {make,c,timers}=setup()

 const m=make()
 assert.equal((await m.action("connect",config)).mode,"已连接")
 assert.equal(timers.at(-1)?.ms,180000)
 c.ids.push(3)
 await timers.at(-1)?.fn()
 c.offline=true
 assert.equal((await m.action("sync")).mode,"同步失败")
 assert(timers.every(t=>t.ms===180000))
 c.ids.push(4)
 c.offline=false
 assert.equal((await m.action("online")).mode,"已连接")
 assert.deepEqual(c.fetched,[3,4])
 c.valid=10n;c.ids.push(5)
 await m.start()
 assert.deepEqual(c.fetched,[3,4])
 c.bad=true
 const status=await m.action("connect",{...config,user:"other@qq.com"})
 assert.equal(status.user,config.user)
 assert.equal(status.mode,"连接失败")
 m.stop()
})

test("mail: network restored during a failed request retries once without a parallel check",async()=>{
 const {make,c,timers}=setup()
 const m=make()
 await m.action("connect",config)
 c.ids.push(3)
 c.offline=true
 const pending=m.action("sync")
 const online=m.action("online")
 c.offline=false
 await Promise.all([pending,online])
 assert.deepEqual(c.fetched,[3])
 assert.equal(timers.length,2)
 assert.equal((await m.action("status")).mode,"已连接")
 m.stop()
})
test("mail: invalid credentials pause automatic checks and disconnect prevents network sync",async()=>{
 const {make,c,timers}=setup()
 const m=make()
 await m.action("connect",config)
 c.bad=true
 await timers[0].fn()
 assert.equal((await m.action("status")).mode,"授权失败")
 c.bad=false
 c.ids.push(3)
 await m.action("online")
 assert.equal(timers.length,1)
 assert.deepEqual(c.fetched,[])
 await m.action("connect",config)
 assert.deepEqual(c.fetched,[3])
 await m.action("disconnect")
 c.ids.push(4)
 await m.action("online")
 assert.deepEqual(c.fetched,[3])
})
