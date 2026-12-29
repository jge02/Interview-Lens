const http=require("node:http")
const next=require("next")
const hostname="127.0.0.1", port=Number(process.env.PORT)
if(!process.env.LENS_APP_TOKEN)throw Error("Start from desktop")
process.on("disconnect",()=>process.exit(0))
const app=next({dev:true,webpack:true,hostname,port,dir:process.cwd()})
async function start(){
 await app.prepare()
 const handle=app.getRequestHandler(), upgrade=app.getUpgradeHandler()
 const server=http.createServer((req,res)=>{
  if(req.headers.host!==hostname+":"+port||req.headers["x-lens-app"]!==process.env.LENS_APP_TOKEN){
   res.writeHead(403);res.end();return
  }
  handle(req,res)
 })
 server.on("upgrade",(req,socket,head)=>{
  if(req.headers.origin!=="http://"+hostname+":"+port||req.headers.host!==hostname+":"+port)return socket.destroy()
  upgrade(req,socket,head)
 })
 server.listen(port,hostname)
}
start().catch(e=>{console.error(e);process.exit(1)})
