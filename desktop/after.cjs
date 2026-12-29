const fs=require("node:fs"),path=require("node:path")
module.exports=async context=>{
 const resources=path.join(context.appOutDir,"resources"),web=path.join(resources,"web")
 fs.cpSync(path.resolve(__dirname,"../.desktop-next/standalone/node_modules"),path.join(web,"node_modules"),{recursive:true,dereference:true})
 fs.appendFileSync(path.join(web,"server.js"),'\nif(process.connected)process.on("disconnect",()=>process.exit(0))\n')
 for(const file of ["web/node_modules/next/package.json","web/public/pcm-worklet.js","web/.local/asr/model.int8.onnx","runtime/node.exe","python/python.exe"]){
  if(!fs.existsSync(path.join(resources,file)))throw Error("Missing runtime file: "+file)
 }
 for(const f of fs.readdirSync(resources,{recursive:true})){
  if(/(^|[\\/])(\.env($|\.)|.*\.sqlite|.*\.pem|.*\.webm|.*\.log|workspace\.json|(personal|speech)\.bin)/i.test(f))throw Error("Unexpected file: "+f)
 }
}
