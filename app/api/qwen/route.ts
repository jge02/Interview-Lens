import {NextRequest} from "next/server"
import {randomUUID} from "node:crypto"
import {Qwen,endpoint,openQwen} from "../../../lib/providers/qwen"
export const runtime="nodejs"
const sessions=new Map<string,{socket:Qwen;user:string;timer:ReturnType<typeof setTimeout>}>()
function release(id:string){
 const s=sessions.get(id)
 if(s){sessions.delete(id);clearTimeout(s.timer);s.socket.finish()}
}
export async function POST(req:NextRequest){
 const h=req.headers,user=req.cookies.get("lens")?.value,host=h.get("host")||""
 if(!user||!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)||h.get("origin")!=="http://"+host||h.get("x-lens")!=="1"||
    (!process.env.LENS_APP_TOKEN||h.get("x-lens-app")!==process.env.LENS_APP_TOKEN))return new Response(null,{status:403})
 const op=h.get("x-op"),id=h.get("x-session")||""
 const fail=(error:string)=>Response.json({error},{status:400})
 if(op==="open"||op==="test"){
  const key=h.get("x-bailian-key")||""
  if(!/^[!-~]{12,256}$/.test(key))return fail("请输入完整的百炼 API Key。")
  if(sessions.size>=12)return fail("当前连接数过多，请稍后重试。")
  let socket:Qwen|undefined
  try{
   const url=endpoint(h.get("x-region")||"",h.get("x-workspace")||"")
   const connected=await openQwen(url,key)
   socket=connected.value
   if(op==="test"){socket.finish();return Response.json({ok:true})}
   const sid=randomUUID()
   sessions.set(sid,{socket,user,timer:setTimeout(()=>release(sid),30000)})
   return Response.json({sid,line:connected.line})
  }catch(e){socket?.close();return fail(e instanceof Error&&/^[\u4e00-\u9fff]/.test(e.message)?e.message:"千问连接失败。")}
 }
 const s=sessions.get(id)
 if(!s||s.user!==user)return fail("连接已过期。")
 if(op==="close"){release(id);return Response.json({ok:true})}
 const size=Number(h.get("content-length")||0)
 if(!["push","commit"].includes(op||"")||size<0||size>350000||size%2)return fail("音频格式不正确。")
 try{
  const data=Buffer.from(await req.arrayBuffer())
  if(data.length!==size)throw Error()
  s.timer.refresh()
  const text=await s.socket.push(data,op==="commit")
  return Response.json({text})
 }catch(e){release(id);return fail(e instanceof Error&&/^[一-龥]/.test(e.message)?e.message:"千问转写中断。")}
}
