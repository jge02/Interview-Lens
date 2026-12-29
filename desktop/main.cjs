const {screen,app,Notification,BrowserWindow,Tray,Menu,dialog,globalShortcut,ipcMain,session,desktopCapturer,safeStorage,shell}=require("electron")
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto")
const {spawn,execFileSync}=require("node:child_process")
const dev=!app.isPackaged
const project=path.resolve(__dirname,"..")
const port=dev?3214:3213
const original=path.join(app.getPath("appData"),"Interview Lens")
if(dev&&!app.commandLine.hasSwitch("user-data-dir"))app.setPath("userData",path.join(app.getPath("appData"),"Interview Lens Dev"))
const root=dev?path.join(project,".local"):process.resourcesPath, runtime=path.join(root,dev?"runtime-desktop":"runtime"), node=path.join(runtime,"node.exe")
const appId=dev?"local.interviewlens.workspace":"local.interviewlens.desktop"
const icon=path.join(__dirname,"icon.ico")
const taskIcon=dev?path.join(path.dirname(process.execPath),"InterviewLens.ico"):process.execPath
function brandWindow(win){
 win.setIcon(icon)
 if(process.platform==="win32")win.setAppDetails({
  appId,appIconPath:fs.existsSync(taskIcon)?taskIcon:icon,appIconIndex:0,
  relaunchCommand:'"'+process.execPath+'"'+(dev?' "'+__dirname+'"':""),
  relaunchDisplayName:"Interview Lens"
 })
}
const profile=app.getPath("userData"), binding=path.join(profile,"workspace.json"),vault=path.join(profile,"personal.bin")
const token=crypto.randomBytes(32).toString("hex")
const origin="http://127.0.0.1:"+port
let analyzing=0
let main,overlay,tray,service,quitting=false,live=false,recording=false,dir,id
const show=()=>{if(!main||main.isDestroyed())return;if(main.isMinimized())main.restore();main.show();main.focus()}
function store(...args){
 return execFileSync(node,["--experimental-sqlite","--no-warnings",path.join(dev?__dirname:runtime,"store.cjs"),...args],{windowsHide:true,encoding:"utf8",timeout:30000}).trim()
}
function bind(folder,workspace){
 fs.writeFileSync(binding+".tmp",JSON.stringify({folder,workspace}))
 fs.renameSync(binding+".tmp",binding)
}
async function backup(){
 const result=await dialog.showSaveDialog(main,{title:"备份面试数据库（不含密钥、录音和未提交草稿）",defaultPath:"Interview-Lens-"+Date.now()+".sqlite"})
 if(result.canceled)return
 try{
  if(fs.existsSync(result.filePath))throw Error()
  store("backup",dir,id,result.filePath)
  shell.showItemInFolder(result.filePath)
 }catch{dialog.showErrorBox("备份失败","请选择新的文件名，并检查存储空间。")}
}
async function restore(){
 if(analyzing){dialog.showMessageBox(main,{message:"后台分析完成后再恢复数据库。"});return}
 if(live){dialog.showMessageBox(main,{message:"请先离开实时面试页面再恢复。"});return}
 const r=await dialog.showOpenDialog(main,{title:"选择可信的本机面试数据库备份",filters:[{name:"Interview Lens",extensions:["sqlite"]}]})
 if(r.canceled||live)return
 if(dialog.showMessageBoxSync(main,{message:"恢复为独立副本并重新启动？",detail:"当前数据库保留在原位置。请先保存未提交的更改。恢复后将不再与原数据库同步。",buttons:["取消","恢复"],cancelId:0})!==1)return
 try{
  const folder=path.join(profile,"restored-"+Date.now())
  fs.mkdirSync(folder)
  const key=store("restore",r.filePaths[0],"",path.join(folder,"interviews.sqlite"))
  bind(folder,key);quitting=true;app.relaunch();app.quit()
 }catch{dialog.showErrorBox("未切换数据库","请确认备份有效且只有一个使用中的工作区。")}
}
function keys(enabled){
 globalShortcut.unregisterAll()
 if(!enabled)return
 const conflicts=[]
 for(const [key,cmd] of Object.entries({Q:"toggle","Shift+Q":"follow","Shift+N":"next"})){
  if(!globalShortcut.register("Alt+"+key,()=>{
   if(cmd==="toggle"&&overlay&&!overlay.isDestroyed()){
    if(overlay.isMinimized())overlay.restore();else if(overlay.isVisible())overlay.hide();else overlay.showInactive()
   }else main.webContents.send("lens-key",cmd)
  }))conflicts.push("Alt+"+key)
 }
 if(conflicts.length)tray.displayBalloon({title:"部分快捷键被占用",content:conflicts.join("、")+" 不可用，可直接点击按钮。"})
}
function protect(w){
 w.webContents.on("will-navigate",e=>e.preventDefault())
 w.webContents.on("will-attach-webview",e=>e.preventDefault())
}
function quit(){
 if(recording){
  show()
  dialog.showMessageBox(main,{message:"请先结束面试并等待转写完成。"})
  return
 }
 if(analyzing&&dialog.showMessageBoxSync(main,{type:"warning",message:"还有 "+analyzing+" 场面试正在分析",detail:"完全退出会中断分析。关闭窗口可在后台继续。",buttons:["继续分析","仍然退出"],defaultId:0,cancelId:0})!==1)return
 quitting=true;app.quit()
}
async function launch(){
 app.setAppUserModelId(appId)
 const source=dev&&!fs.existsSync(binding)&&!app.commandLine.hasSwitch("user-data-dir")?path.join(original,"workspace.json"):binding
 const config=fs.existsSync(source)?JSON.parse(fs.readFileSync(source,"utf8").replace(/^\uFEFF/,"")):{}
 dir=config.folder||path.join(profile,"data")
 if(config.folder&&!config.workspace&&!fs.existsSync(path.join(dir,"interviews.sqlite")))throw Error("数据库路径无效")
 id=store("init",dir,config.workspace||"")
 const net=require("node:net")
 await new Promise((resolve,reject)=>{
  const probe=net.createServer()
  probe.once("error",()=>reject(Error("启动服务失败，端口 "+port+" 已被占用。")))
  probe.listen(port,"127.0.0.1",()=>probe.close(resolve))
 })
 const env={...process.env,PORT:String(port),HOSTNAME:"127.0.0.1",NODE_ENV:dev?"development":"production",NEXT_TELEMETRY_DISABLED:"1",LENS_APP_TOKEN:token,LENS_LOCAL_DIR:dir,LENS_WORKSPACE_ID:id,LENS_PYTHON:path.join(root,"python","python.exe")}
 delete env.NODE_OPTIONS
 service=spawn(node,["--experimental-sqlite",dev?"desktop/dev-server.cjs":"server.js"],{env,cwd:dev?project:path.join(root,"web"),windowsHide:true,stdio:["ignore","ignore","pipe","ipc"]})
 if(dev)service.stderr.pipe(fs.createWriteStream(path.join(profile,"dev.log")))
 else service.stderr.resume()
 service.on("exit",()=>{if(!quitting&&main){dialog.showErrorBox("服务中断","请重新打开软件，未提交的转录可在原面试中恢复。");quitting=true;app.quit()}})
 let up=false
 for(let attempt=0;attempt<(dev?250:100);attempt++){
  if(service.exitCode!==null)break
  try{
   const res=await fetch(origin+"/api",{headers:{"x-lens-app":token},signal:AbortSignal.timeout(3000),redirect:"error"})
   if(res.ok&&res.headers.get("set-cookie")?.includes("lens="+id)){up=true;break}
  }catch{}
  await new Promise(r=>setTimeout(r,180))
 }
 if(!up)throw Error("启动服务失败，请检查端口 "+port+" 和数据库。")
 bind(dir,id)
 const ses=session.defaultSession
 ses.webRequest.onBeforeSendHeaders({urls:[origin+"/*"]},(d,cb)=>{
  d.requestHeaders["x-lens-app"]=token;cb({requestHeaders:d.requestHeaders})
 })
 const prefs={nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:false}
 main=new BrowserWindow({width:1380,height:910,minWidth:850,minHeight:630,show:false,icon,backgroundColor:"#f5f8fa",webPreferences:{...prefs,preload:path.join(__dirname,"preload.cjs")}})
 brandWindow(main)
 protect(main)
 const trusted=e=>!main.isDestroyed()&&e.sender===main.webContents&&e.senderFrame===main.webContents.mainFrame&&e.senderFrame.url.startsWith(origin+"/")
 ses.setPermissionRequestHandler((w,perm,cb,info)=>cb(w===main.webContents&&w.getURL().startsWith(origin+"/")&&(perm==="display-capture"||perm==="media"&&!info.mediaTypes?.includes("video"))))
 ses.setPermissionCheckHandler((w,perm,url,d)=>w===main.webContents&&(perm==="display-capture"||perm==="media"&&d.mediaType!=="video"))
 ses.setDisplayMediaRequestHandler(async (req,cb)=>{
  if(req.frame!==main.webContents.mainFrame||!req.userGesture||!req.audioRequested||!req.frame.url.startsWith(origin+"/"))return cb({})
  try{
   const screens=await desktopCapturer.getSources({types:["screen"],thumbnailSize:{width:0,height:0}})
   cb(screens.length?{video:screens[0],audio:"loopback"}:{})
  }catch{cb({})}
 })
 const recordings=path.join(app.getPath("music"),"Interview Lens")
 ses.on("will-download",(_,item)=>{
  if(/^Interview-Lens-\d+\.(webm|m4a)$/.test(item.getFilename())){
   fs.mkdirSync(recordings,{recursive:true})
   item.setSavePath(path.join(recordings,item.getFilename()))
   item.once("done",(_,st)=>{if(st!=="completed")dialog.showErrorBox("录音未保存","请检查音乐文件夹写入权限。")})
  }
 })
 function positionOverlay(w){
  const a=screen.getDisplayMatching(main.getBounds()).workArea
  const width=Math.min(700,a.width),height=Math.min(350,a.height)
  w.setBounds({width,height,x:a.x+Math.round((a.width-width)/2),y:a.y+Math.max(0,a.height-height-24)})
 }
 const mail=require("./mailbox.cjs").mailbox({
  dir:path.join(profile,"mail",crypto.createHash("sha256").update(String(id)).digest("hex")),
  safe:safeStorage,
  notify(fresh){
   if(quitting||main.isDestroyed())return
   main.webContents.send("lens-mail-change")
   if(!fresh)return
   try{
    const notice=new Notification({title:"收到面试邀请",body:"请到工作台核对材料，确认后再生成提纲。",icon,silent:true})
    notice.once("click",()=>{if(!main.isDestroyed())show()})
    notice.show()
   }catch{main.flashFrame(true)}
  }
 })
 ipcMain.handle("lens-mail",async(e,op,arg)=>{
  if(!trusted(e))return
  try{return await mail.action(op,arg)}catch{throw Error("本机邮箱存储不可用，请检查权限与可用空间。")}
 })
 app.once("before-quit",mail.stop)
 void mail.start()
 ipcMain.on("lens-window",(e,cmd)=>{
  if(!trusted(e)||!overlay||overlay.isDestroyed())return
  if(cmd==="minimize")overlay.minimize()
  if(cmd==="focus"){if(overlay.isMinimized())overlay.restore();overlay.show();overlay.focus()}
 })
 main.webContents.setWindowOpenHandler(d=>d.url==="about:blank"&&d.frameName==="lens-prompts"?{action:"allow",overrideBrowserWindowOptions:{width:700,height:350,minWidth:470,minHeight:285,frame:false,backgroundColor:"#171e29",opacity:0.92,alwaysOnTop:true,skipTaskbar:false,autoHideMenuBar:true,icon,webPreferences:prefs}}:{action:"deny"})
 main.webContents.on("did-create-window",w=>{
  positionOverlay(w);w.setOpacity(.92)
  overlay=w;brandWindow(w);protect(w);w.setMenu(null);w.setAlwaysOnTop(true,"pop-up-menu")
  function pin(){
   if(w.isDestroyed()||w.isMinimized()||w.isAlwaysOnTop())return
   w.setAlwaysOnTop(false)
   w.setAlwaysOnTop(true,"pop-up-menu")
  }
  w.on("restore",()=>setTimeout(pin,100))
  w.on("show",()=>setTimeout(pin,100))
  pin()
  w.webContents.setWindowOpenHandler(()=>({action:"deny"}))
  w.once("closed",()=>{if(overlay===w)overlay=null})
 })
 ipcMain.on("lens-opacity",(e,v)=>{if(trusted(e)&&Number.isFinite(v))overlay?.setOpacity(Math.max(.45,Math.min(1,v)))})
 ipcMain.on("lens-analysis-count",(e,count)=>{if(trusted(e)&&Number.isSafeInteger(count)&&count>=0)analyzing=count})
 ipcMain.on("lens-analysis-done",(e,candidate,n,failed)=>{
  if(!trusted(e)||typeof candidate!=="string"||!Number.isInteger(n)||main.isVisible()&&!main.isMinimized()&&main.isFocused())return
  const title=failed?"面试分析需要核对":"面试分析已完成"
  const body="打开 Interview Lens 查看详情"
  try{
   if(!Notification.isSupported())return tray.displayBalloon({title,content:body})
   const notice=new Notification({title,body,icon,silent:true})
   notice.once("click",()=>{if(!main.isDestroyed()){show();main.webContents.send("lens-open-analysis",candidate,n)}})
   notice.once("failed",()=>{if(!tray.isDestroyed())tray.displayBalloon({title,content:body})})
   notice.show()
  }catch{main.flashFrame(true)}
 })
 ipcMain.on("lens-capture",(e,v)=>{if(trusted(e))recording=!!v})
 ipcMain.on("lens-live",(e,v)=>{if(trusted(e)){live=!!v;keys(live)}})
 ipcMain.handle("lens-store",(e,k,kind)=>{
  const file=kind==="qwen"?path.join(profile,"speech.bin"):vault
  if(!trusted(e))return false
  if(!k){fs.rmSync(file,{force:true});return true}
  if(typeof k!=="string"||k.length>600||(kind!=="qwen"&&!/^[!-~]{12,256}$/.test(k))||!safeStorage.isEncryptionAvailable())return false
  fs.writeFileSync(file+".new",safeStorage.encryptString(k));fs.renameSync(file+".new",file);return true
 })
 ipcMain.handle("lens-read",(e,kind)=>{
  const file=kind==="qwen"?path.join(profile,"speech.bin"):vault
  if(!trusted(e))return ""
  try{return safeStorage.decryptString(fs.readFileSync(file))}catch{return ""}
 })
 const openFolder=()=>{fs.mkdirSync(recordings,{recursive:true});shell.openPath(recordings)}
 const items=[{label:"显示工作台",click:show},{label:"打开录音文件夹",click:openFolder},{type:"separator"},{label:"备份数据库…",click:backup},{label:"从备份恢复…",click:restore},{label:"查看数据目录",click:()=>shell.openPath(dir)},{type:"separator"},{label:"退出 Interview Lens",click:quit}]
 tray=new Tray(icon);tray.setToolTip("Interview Lens");tray.setContextMenu(Menu.buildFromTemplate(items));tray.on("click",show)
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:"工作台",submenu:items},{label:"编辑",submenu:[{role:"undo"},{role:"redo"},{role:"cut"},{role:"copy"},{role:"paste"},{role:"selectAll"}]},{label:"视图",submenu:[{role:"zoomIn"},{role:"zoomOut"},{role:"resetZoom"},{role:"togglefullscreen"}]}]))
 main.on("close",e=>{if(!quitting){e.preventDefault();main.hide();tray.displayBalloon({title:"Interview Lens 仍在运行",content:"单击托盘图标恢复，右键可完全退出。"})}})
 main.webContents.on("will-prevent-unload",e=>{if(quitting)e.preventDefault()})
 main.webContents.on("render-process-gone",()=>{live=false;recording=false;keys(false);main.reload()})
 main.once("ready-to-show",show)
 main.on("page-title-updated",e=>{e.preventDefault();main.setTitle("Interview Lens")})
 await main.loadURL(origin)
}
if(!app.requestSingleInstanceLock())app.quit()
else{
 app.on("second-instance",show)
 app.on("before-quit",()=>{quitting=true;globalShortcut.unregisterAll();if(service?.exitCode===null)service.kill()})
 app.whenReady().then(launch).catch(e=>{dialog.showErrorBox("Interview Lens 无法启动",e.message.startsWith("启动服务")?e.message:"请检查本机工作区、数据文件和运行环境。原始记录未作覆盖。");app.quit()})
}
