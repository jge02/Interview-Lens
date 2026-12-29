const fs=require("node:fs"),path=require("node:path")
const {settings,inspect}=require("./invitations.cjs")
const {ImapFlow}=require("imapflow")
const interval=3*60_000
// Persist only fixed event names, durations and counts. Never store protocol lines.
function diagnostics(dir){
 const log=path.join(dir,"sync.log")
 return (event,count)=>{
  try{
   const line=new Date().toISOString()+" "+event+(Number.isInteger(count)?" "+count:"")+"\n"
   if(fs.statSync(log,{throwIfNoEntry:false})?.size>128*1024)fs.writeFileSync(log,line)
   else fs.appendFileSync(log,line)
  }catch{/* Diagnostics must never block mail delivery. */}
 }
}
function mailbox({dir,safe,notify,create=opts=>new ImapFlow(opts),schedule=setTimeout}){
 const trace=diagnostics(dir)
 const file=path.join(dir,"mail.bin")
 const attachment=id=>path.join(dir,id+".bin")
 let state={items:[],seen:[],cursors:{}},mode="未连接",error="",client,timer,running=false,generation=0,onlinePending=false
 const seal=(target,text)=>{
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(target+".tmp",safe.encryptString(text))
  fs.renameSync(target+".tmp",target)
 }
 const store=next=>{seal(file,JSON.stringify(next));state=next}
 let unreadable=false
 try{if(fs.existsSync(file))state=JSON.parse(safe.decryptString(fs.readFileSync(file)))}
 catch{unreadable=true;error="无法读取本机邮箱配置，已停止同步，原文件未覆盖。"}
 function snapshot(){
  return {user:state.config?.user||"",senders:state.config?.senders.join("，")||"",items:state.items,
   mode,error,last:state.cursors[state.config?.user]?.time||0,busy:running}
 }
 const update=(status,message="")=>{mode=status;error=message;notify(false)}
 function stop(){
  generation++
  clearTimeout(timer)
  running=onlinePending=false
  const old=client
  client=null
  old?.close()
 }
 async function sync(c,config,cursor,epoch){
  const uids=await c.search({uid:(cursor.last+1)+":*"},{uid:true})
  if(epoch!==generation)return
  if(!Array.isArray(uids))throw Error("search")
  const list=uids.filter(n=>n>cursor.last).sort((a,b)=>a-b)
  trace("new.uids",list.length)
  for(let offset=0;offset<list.length;offset+=50){
   if(epoch!==generation)return
   const batch=list.slice(offset,offset+50)
   const records=await c.fetchAll(batch.join(","),{uid:true,size:true,envelope:true},{uid:true})
   if(epoch!==generation)return
   for(const m of records.sort((a,b)=>a.uid-b.uid)){
    if(epoch!==generation)return
    if(!batch.includes(m.uid))continue
    const item=await inspect(c,m,config,state.seen)
    if(epoch!==generation)return
    if(!item)continue
    if(item.bytes){seal(attachment(item.id),item.bytes);delete item.bytes}
    store({...state,items:[item,...state.items],seen:[...state.seen,item.id]})
    trace("invitation.saved");notify(true)
   }
   store({...state,cursors:{...state.cursors,[config.user]:{...cursor,last:batch.at(-1)}}})
  }
  if(epoch!==generation)return
  store({...state,cursors:{...state.cursors,[config.user]:{...state.cursors[config.user],time:Date.now()}}})
 }
 async function connect(proposed,reason="setup"){
  const config=proposed||state.config
  if(!config)return
  if(running){
   if(reason==="online")onlinePending=true
   return
  }
  clearTimeout(timer)
  const epoch=++generation
  running=true
  notify(false)
  let verified=false,paused=false
  try{
   trace("check."+reason)
   const c=client=create({host:"imap.qq.com",port:993,secure:true,auth:{user:config.user,pass:config.pass},
    logger:false,disableAutoIdle:true,disableCompression:true,connectionTimeout:15000,greetingTimeout:15000,socketTimeout:60000,
    clientInfo:{name:"Interview Lens",version:"1.0"}})
   c.on("error",()=>c.close())
   await c.connect()
   if(epoch!==generation)return
   const box=await c.mailboxOpen("INBOX",{readOnly:true})
   if(epoch!==generation)return
   if(box.readOnly===false||!box.uidValidity||!Number.isSafeInteger(box.uidNext)||box.uidNext<1)throw Error("mailbox")
   const key=config.user,valid=String(box.uidValidity),old=state.cursors[key]
   const cursor=old?.valid===valid?old:{valid,last:box.uidNext-1,time:0}
   if(proposed||cursor!==old)store({...state,config,cursors:{...state.cursors,[key]:cursor}})
   verified=true
   await sync(c,config,cursor,epoch)
   if(epoch!==generation)return
   mode="已连接";error=""
  }catch(e){
   if(epoch!==generation)return
   trace(e?.authenticationFailed?"auth.failed":"sync.failed")
   if(proposed&&!verified){
    mode="连接失败"
    error=e?.authenticationFailed?"请检查 IMAP 服务和 QQ 邮箱客户端授权码。":"无法连接或保存设置，请检查网络和本机加密。"
   }else if(e?.authenticationFailed){
    paused=true;mode="授权失败";error="请检查 QQ 邮箱的 IMAP 服务和授权码，重新连接。"
   }else{
    mode="同步失败"
    error=e?.code==="ENOSPC"||e?.code==="EACCES"?"请检查磁盘空间与权限。":"请检查网络，下一轮将自动重试。"
   }
  }finally{
   if(epoch===generation){
    client?.close()
    client=null
    running=false
    const retry=onlinePending&&mode==="同步失败"
    onlinePending=false
    notify(false)
    if(state.config&&!paused){
     if(retry)await connect(null,"online")
     else timer=schedule(()=>connect(null,"scheduled"),interval)
    }
   }
  }
 }
 async function action(op,arg){
  if(unreadable||op==="status")return snapshot()
  if(op==="connect"){
   if(!safe.isEncryptionAvailable())return {...snapshot(),error:"本机加密不可用，无法保存授权码。"}
   let config
   try{config=settings(arg)}catch(e){return {...snapshot(),error:e.message}}
   await connect(config)
  }else if(op==="sync"){
   await connect(null,"manual")
  }else if(op==="online"){
   if(mode!=="授权失败")await connect(null,"online")
  }else if(op==="disconnect"){
   stop();store({...state,config:undefined});update("未连接")
  }else{
   const item=state.items.find(i=>i.id===arg?.id)
   if(!item)return snapshot()
   if(op==="file"){
    if(!item.file||item.resume!==undefined)return ""
    try{return safe.decryptString(fs.readFileSync(attachment(item.id)))}catch{return ""}
   }
   if(op==="parsed"&&item.resume===undefined){
    const text=typeof arg.text==="string"&&arg.text.length<=60000?arg.text:""
    store({...state,items:state.items.map(i=>i!==item?i:{...i,resume:text,issue:text?"":"附件未能解析或超出字数限制，请手动补充"})})
   }else if(op==="remove"){
    store({...state,items:state.items.filter(i=>i!==item)})
   }else return snapshot()
   fs.rmSync(attachment(item.id),{force:true})
   notify(false)
  }
  return snapshot()
 }
 return {action,stop,start:()=>connect(null,"startup")}
}
module.exports={mailbox}
