import {execFileSync} from "node:child_process"
import {request} from "node:https"
import {readFileSync,writeFileSync} from "node:fs"
import {join} from "node:path"

// Only the providers use this path. Never proxy local desktop traffic.
export function localProxy(settings:string){
 if(!/ProxyEnable\s+REG_DWORD\s+0x1\b/i.test(settings))return
 const server=settings.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i)?.[1].trim()
 if(!server)return
 const address=server.includes("=")?server.match(/(?:^|;)\s*https=([^;]+)/i)?.[1]:server
 if(!address||!/^(?:http:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\]):\d{1,5}$/i.test(address))return
 const port=Number(address.split(":").at(-1))
 if(port<1||port>65535)return
 return new URL(address.includes("://")?address:"http://"+address).origin
}
let cached:{time:number;url?:string}|undefined
function windowsProxy(){
 if(process.platform!=="win32")return
 if(!cached||Date.now()-cached.time>5000){
  let url:string|undefined
  try{
   const settings=execFileSync(join(process.env.SystemRoot||"C:\\Windows","System32","reg.exe"),
    ["query","HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings","/f","Proxy*","/v"],
    {encoding:"utf8",windowsHide:true,timeout:1500})
   url=localProxy(settings)
  }catch{}
  cached={time:Date.now(),url}
 }
 return cached.url
}
export type Mode="auto"|"direct"|"system"
type Route={proxy?:string;timeout:number}
const file=()=>join(process.env.LENS_LOCAL_DIR||".local","connection-mode.txt")
export function readMode():Mode{
 try{
  const v=readFileSync(file(),"utf8").trim()
  if(v==="direct"||v==="system")return v
 }catch{}
 return "auto"
}
export function saveMode(mode:Mode){
 writeFileSync(file(),mode)
 cached=undefined
}
export function routes(mode:Mode,proxy?:string):Route[]{
 if(mode==="direct"||!proxy)return [{timeout:6500}]
 if(mode==="system")return [{proxy,timeout:6500}]
 return [{timeout:2500},{proxy,timeout:5500}]
}
export function providerAgent(route:Route){
 if(!route.proxy)return
 const {HttpsProxyAgent}=require("next/dist/compiled/https-proxy-agent")
 return new HttpsProxyAgent(route.proxy)
}
export class NoRetry extends Error {}
export async function connectProvider<T>(dial:(route:Route)=>Promise<T>,mode=readMode(),proxy=mode==="direct"?undefined:windowsProxy()){
 const choices=routes(mode,proxy)
 for(const route of choices){
  try{
   return {value:await dial(route),line:route.proxy?"系统代理":"直连"}
  }catch(e){
   if(e instanceof NoRetry||route===choices.at(-1))throw e
  }
 }
 throw Error("连接失败")
}
type Options={method?:string;headers:Record<string,string>;signal:AbortSignal;body?:string}
function send(path:string,options:Options,route:Route){
 return new Promise<Response>((resolve,reject)=>{
  let connected=false
  const req=request("https://api.deepseek.com"+path,{
   agent:providerAgent(route),method:options.method||"GET",headers:options.headers,signal:options.signal,
   // Some Windows networks hand Node only the AAAA record while IPv6 has no working route; IPv4 avoids the hang.
   family:4
  },res=>{
   const data:Buffer[]=[]
   res.on("error",fail)
   res.on("data",chunk=>data.push(chunk))
   res.on("end",()=>{
    const status=res.statusCode||502
    resolve(new Response(status===204||status===205||status===304?null:Buffer.concat(data),{status}))
   })
  })
  const timer=setTimeout(()=>req.destroy(Object.assign(Error("连接超时"),{code:"ETIMEDOUT"})),route.timeout)
  function fail(e:Error){
   clearTimeout(timer)
   // A submitted completion can incur charges even if the response was lost.
   reject(options.signal.aborted||connected&&options.body?new NoRetry("请求已中断，请重试。",{cause:e}):e)
  }
  req.on("error",fail)
  req.on("socket",socket=>{
   const ready=()=>{connected=true;clearTimeout(timer)}
   if(req.reusedSocket)ready()
   else socket.once("secureConnect",ready)
  })
  req.end(options.body)
 })
}
export async function deepseek(path:"/models"|"/chat/completions",options:Options){
 return (await connectProvider(route=>send(path,options,route))).value
}
export async function checkDeepseek(){
 const result=await connectProvider(route=>send("/models",{headers:{},signal:AbortSignal.timeout(route.timeout+1200)},route))
 if(![200,401,403].includes(result.value.status))throw Error("接口异常")
 return result.line
}
export function networkMessage(provider:string,e:unknown){
 const err=e as {code?:string;name?:string;cause?:{code?:string}}
 const code=err?.cause?.code||err?.code||err?.name
 if(code==="ECONNREFUSED")return provider+" 连接被拒绝，请检查本机代理是否运行。"
 if(code==="ENOTFOUND"||code==="EAI_AGAIN")return provider+" 地址解析失败，请检查网络和域名设置。"
 if(/CERT|SSL|TLS/.test(code||""))return provider+" 证书验证失败，请检查系统时间或代理证书。"
 if(/TIMEOUT|TIMEDOUT|AbortError|TimeoutError/.test(code||""))return provider+" 连接超时，请检查网络和系统代理。"
 return "无法连接"+provider+"，请检查网络和系统代理。"
}
