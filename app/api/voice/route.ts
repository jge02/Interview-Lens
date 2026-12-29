import {spawn} from "node:child_process"
import {createInterface} from "node:readline"
import {NextRequest} from "next/server"
import {join} from "node:path"

function worker(){
  const p=spawn(process.env.LENS_PYTHON||"python",["-I",join(process.cwd(),"lib","voice.py")],{windowsHide:true})
  p.stderr.resume()
  const pending=new Set<(s:string|null)=>void>()
  const stop=()=>{if(current===api)current=undefined;p.kill();for(const done of pending)done(null)}
  const api={run(buf:Buffer){
    return new Promise<string|null>(resolve=>{
      const timer=setTimeout(stop,30000)
      const done=(s:string|null)=>{clearTimeout(timer);pending.delete(done);resolve(s)}
      pending.add(done)
      p.stdin.write(buf.toString("base64")+"\n")
    })
  },pending}
  p.once("error",stop);p.once("close",stop);p.stdin.on("error",stop)
  createInterface({input:p.stdout}).on("line",s=>{
    try{pending.values().next().value?.(JSON.parse(s))}catch{stop()}
  })
  const idle=setInterval(()=>{if(!pending.size){clearInterval(idle);stop()}},180000)
  return api
}
let current:ReturnType<typeof worker>|undefined
export async function POST(req:NextRequest){
  if(!process.env.LENS_APP_TOKEN||req.headers.get("x-lens-app")!==process.env.LENS_APP_TOKEN)return new Response(null,{status:403})
  if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get("host")||"")||
     req.headers.get("x-lens")!=="1"||!req.cookies.get("lens")||
     req.headers.get("origin")?.split("//")[1]!==req.headers.get("host"))return new Response(null,{status:403})
  const size=Number(req.headers.get("content-length")??-1)
  if(size<0||size>900000||size%4)return new Response(null,{status:413})
  const buf=Buffer.from(await req.arrayBuffer())
  if(buf.length!==size)return new Response(null,{status:400})
  const w=current??=worker()
  if(w.pending.size>8)return new Response(null,{status:429})
  const text=await w.run(buf)
  return Response.json({text},{status:text===null?503:200})
}
