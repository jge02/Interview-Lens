// Runs under the bundled Node, without access to the renderer.
const {DatabaseSync}=require("node:sqlite")
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto")
const [action,dir,which,target]=process.argv.slice(2)
const file=path.join(dir,"interviews.sqlite")
const rows=db=>db.prepare("SELECT id,rev FROM workspace WHERE rev>0").all()
function inspect(name){
 const db=new DatabaseSync(name,{readOnly:true})
 try{
  db.exec("PRAGMA trusted_schema=OFF;PRAGMA busy_timeout=5000")
  if(db.prepare("PRAGMA quick_check").get().quick_check!=="ok")throw Error("invalid backup")
  const entries=rows(db)
  const id=which|| (entries.length===1?entries[0].id:entries.length?null:crypto.randomUUID())
  if(!id||!(/^[0-9a-f-]{36}$/i.test(id)))throw Error("ambiguous workspace")
  const record=db.prepare("SELECT data FROM workspace WHERE id=?").get(id)
  if(record){
   const d=JSON.parse(record.data)
   if(!Array.isArray(d.apps)||!Array.isArray(d.jobs))throw Error("invalid database")
  }else if(which&&entries.length)throw Error("workspace not found")
  if(action==="backup"||action==="restore")db.prepare("VACUUM INTO ?").run(target)
  console.log(id)
 }finally{db.close()}
}
if(action==="init"&&!fs.existsSync(file)){
 if(which)throw Error("database missing")
 fs.mkdirSync(dir,{recursive:true})
 console.log(crypto.randomUUID())
}else inspect(action==="restore"?dir:file)
