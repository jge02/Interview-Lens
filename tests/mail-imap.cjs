// Exercise the real IMAP client against a loopback-only server with synthetic mail.
const net=require("node:net"),fs=require("node:fs"),path=require("node:path"),os=require("node:os")
const assert=require("node:assert/strict")
const {mailbox}=require("../desktop/mailbox.cjs")
const {ImapFlow}=require("node:module").createRequire(path.resolve("desktop/main.cjs"))("imapflow")
const {once}=require("node:events")
const subject="=?UTF-8?B?"+Buffer.from("面试邀请").toString("base64")+"?="
const raw=Buffer.from("Content-Type: text/plain; charset=utf-8\r\n\r\n候选人：王五\r\n应聘岗位：数据分析师\r\n")
let sock,arrived=false,peek=false,examined=false,connections=0
const server=net.createServer(s=>{
 connections++
 sock=s
 const send=x=>s.write(x+"\r\n")
 send("* OK test")
 let buf=""
 s.on("data",d=>{
  buf+=d.toString()
  while(buf.includes("\r\n")){
   const idx=buf.indexOf("\r\n"),line=buf.slice(0,idx)
   buf=buf.slice(idx+2)
   const tag=line.split(" ")[0],cmd=line.slice(tag.length+1).toUpperCase()
   assert(!["IDLE","NOOP"].includes(cmd)&&!cmd.startsWith("STATUS "))
   if(cmd==="CAPABILITY")send("* CAPABILITY IMAP4rev1 IDLE")
   else if(cmd.startsWith("LIST "))send('* LIST (\\HasNoChildren) "/" "INBOX"')
   else if(cmd.startsWith("EXAMINE ")){
    examined=true
    send("* FLAGS (\\Seen)")
    send(arrived?"* 1 EXISTS":"* 0 EXISTS")
    send("* OK [UIDVALIDITY 42] valid")
    send("* OK [UIDNEXT "+(arrived?2:1)+"] next")
    send(tag+" OK [READ-ONLY] selected")
    continue
   }else if(cmd.startsWith("UID SEARCH"))send(arrived?"* SEARCH 1":"* SEARCH")
   else if(cmd.startsWith("UID FETCH")&&cmd.includes("ENVELOPE")){
    send('* 1 FETCH (UID 1 RFC822.SIZE '+raw.length+' ENVELOPE (NIL "'+subject+'" ((NIL NIL "hr" "example.org")) NIL NIL NIL NIL NIL NIL "<sample@example.org>"))')
   }else if(cmd.startsWith("UID FETCH")&&cmd.includes("BODY.PEEK")){
    peek=true
    send("* 1 FETCH (UID 1 BODY[]<0> {"+raw.length+"}")
    s.write(raw);send(")")
   }else if(!cmd.startsWith("LOGIN ")&&cmd!=="NOOP"){
    send(tag+" BAD unexpected");continue
   }
   send(tag+" OK success")
  }
 })
})
async function exercise(){
 let tick
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"LensImap-"))
 const m=mailbox({dir,schedule:(fn,ms)=>{assert.equal(ms,180000);tick=fn},notify:()=>{},safe:{isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()},
  create:opts=>new ImapFlow({...opts,host:"127.0.0.1",port:server.address().port,secure:false,doSTARTTLS:false,connectionTimeout:3000})})
 try{
  const started=await m.action("connect",{user:"isolated@qq.com",pass:"mock-password"})
  assert.equal(started.mode,"已连接")
  assert.equal(connections,1)
  arrived=true
  await tick()
  assert.equal(connections,2)
  await m.action("sync")
  assert.equal(connections,3)
  const status=await m.action("status")
  assert(examined&&arrived&&peek,JSON.stringify({examined,arrived,peek,mode:status.mode}))
  assert.equal(status.items[0]?.title,"数据分析师")
  assert.equal(status.items[0].name,"王五")
  const log=fs.readFileSync(path.join(dir,"sync.log"),"utf8")
  assert.equal(status.items.length,1)
  assert.match(log,/check\.scheduled/)
  assert.match(log,/check\.manual/)
  assert.doesNotMatch(log,/idle\.|status\.|check\.push/)
  assert.match(log,/invitation\.saved/)
  for(const token of ["王五","数据分析师","example.org","mock-password","@qq.com",subject])assert(!log.includes(token))
  console.log("short-lived read-only connections, scheduled and manual sync, UID SEARCH, BODY.PEEK, redacted log passed")
 }finally{m.stop();sock?.destroy()}
}
async function run(){
 server.listen(0,"127.0.0.1");await once(server,"listening")
 try{await exercise()}
 finally{server.close()}
}
run().catch(err=>{console.error(err);process.exitCode=1})
