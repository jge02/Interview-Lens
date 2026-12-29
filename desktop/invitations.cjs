const {simpleParser}=require("mailparser")
const {createHash}=require("node:crypto")
const hash=s=>createHash("sha256").update(s).digest("hex")
const maxBytes=12*1024*1024
const separators=/[,，;；\s]+/
function settings(raw){
 const user=String(raw?.user||"").trim().toLowerCase()
 const pass=String(raw?.pass||"").trim()
 const senders=String(raw?.senders||"").trim().toLowerCase().split(separators).filter(Boolean)
 if(!/^[\w.+-]{1,64}@qq\.com$/.test(user)||!/^[!-~]{6,128}$/.test(pass))throw Error("请输入完整的 @qq.com 地址和客户端授权码。")
 if(senders.length>30||senders.some(x=>!/^[^\s@]{1,64}@[a-z0-9.-]{1,150}\.[a-z]{2,}$/i.test(x)))throw Error("请填写完整的发件人邮箱，用逗号分隔。")
 return {user,pass,senders}
}
function qualifies(subject){
 return /面试(?:邀[请约]|安排|通知|预约)|邀请.{0,10}面试|interview\s*(?:invitation|schedule)/i.test(subject)
   && !/^(?:re|回复|答复)\s*[:：]|取消|改期|变更|调整|撤回|cancelled|rescheduled/i.test(subject)
}
function fields(subject,text){
 const value=key=>text.match(new RegExp("(?:^|[\\n\\t ｜|；;])(?:"+key+")[ \\t]*[:：][ \\t]*([^\\r\\n|｜;；]{1,140})","i"))?.[1].trim().split(/\s+(?=[\u4e00-\u9fffA-Za-z]{2,8}[:：])/)[0]||""
 const parts=subject.replace(/^.*?(?:面试邀[请约]|面试安排|面试通知|面试预约|interview invitation)[】\]：:\s_-]*/i,"").split(/\s+[-–—|]\s+|[｜|_]|(?<=[\u4e00-\u9fff])-(?=[^\d])/)
 const fallback=parts.length>=2&&/^[\u4e00-\u9fff·]{2,5}$/.test(parts[0])
 return {
   name:value("候选人(?:姓名)?|应聘者|姓名|candidate")||(fallback?parts[0]:""),
   title:value("应聘(?:岗位|职位)|面试(?:岗位|职位)|岗位(?:名称)?|招聘职位|职位(?:名称)?|position|role")||(fallback?parts[1].slice(0,120):""),
   when:value("面试时间|开始时间|时间|time"),
   round:value("面试轮次|面试阶段|轮次"),
   link:text.match(/https:\/\/(?:meeting\.tencent\.com|(?:[\w-]+\.)*feishu\.cn)\/[A-Za-z0-9_/.?=&%+#-]+/i)?.[0]?.slice(0,500)||""
 }
}
async function inspect(client,meta,config,seen){
 const env=meta.envelope
 const subject=env?.subject||""
 const from=env?.from?.[0]?.address?.toLowerCase()||""
 if(!qualifies(subject)||!from||(config.senders.length&&!config.senders.includes(from)))return
 const id=hash(config.user+"|"+from+"|"+(env.messageId||[subject,env.date,meta.size].join("|")))
 if(seen.includes(id))return
 const item={id,from,subject:subject.slice(0,180),...fields(subject,""),issue:"",created:Date.now()}
 if(!meta.size||meta.size>maxBytes)return {...item,issue:"邮件超过读取限制或大小未知，请手动补充简历"}
 const raw=await client.fetchOne(String(meta.uid),{source:{start:0,maxLength:maxBytes+1}},{uid:true})
 if(!raw)return
 if(!raw.source||raw.source.length>maxBytes)return {...item,issue:"请手动补充简历"}
 try{
  const mail=await simpleParser(raw.source,{skipImageLinks:true,skipTextToHtml:true,maxHtmlLengthToParse:500000})
  Object.assign(item,fields(subject,(mail.text||"").slice(0,30000)))
  const files=mail.attachments.filter(f=>/\.(pdf|docx|txt)$/i.test(f.filename||"")&&!/(岗位说明|职位描述|^jd[_. -])/i.test(f.filename))
  const marked=files.filter(f=>/简历|履历|resume|(?:^|[\s_-])cv[._-]/i.test(f.filename))
  const f=marked.length===1?marked[0]:files.length===1?files[0]:null
  if(f&&f.size>0&&f.size<=8*1024*1024){
   item.file=f.filename.split(/[\\/]/).pop().slice(-130)
   item.bytes=f.content.toString("base64")
  }else item.issue=files.length>1?"多份附件，请手动选择候选人简历":"未找到可读取的简历，请补充 PDF、DOCX 或 TXT"
 }catch{item.issue="邮件解析失败，请核对信息并补充简历"}
 return item
}
module.exports={settings,inspect,fields,qualifies}
