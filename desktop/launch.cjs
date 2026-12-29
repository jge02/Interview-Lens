const path=require("node:path")
const fs=require("node:fs")
const {spawn,execFileSync}=require("node:child_process")
const root=path.resolve(__dirname,"..")
const runtime=path.resolve(root,"../../../..","LensElectron-45.8.2")
const exe=path.join(runtime,"electron.exe")
if(!fs.existsSync(exe)){
 fs.mkdirSync(runtime,{recursive:true})
 execFileSync("tar.exe",["-xf",path.join(root,".local/electron-v45.8.2-win32-x64.zip"),"-C",runtime],{windowsHide:true})
}
const target=path.join(runtime,"InterviewLens.ico"),source=path.join(__dirname,"icon.ico")
if(!fs.existsSync(target)||!fs.readFileSync(target).equals(fs.readFileSync(source)))fs.copyFileSync(source,target)
if(process.argv.includes("--smoke")){
 execFileSync(process.execPath,["tests/desktop.mjs"],{cwd:root,stdio:"inherit",env:{...process.env,LENS_TEST_EXE:exe,LENS_DEV_TEST:"1",LIVE_AI:"0",DEEPSEEK_API_KEY:"mock-test-no-credentials"}})
}else{
 const app=spawn(exe,[__dirname],{cwd:root,detached:true,stdio:"ignore"})
 app.unref()
}
