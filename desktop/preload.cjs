const {contextBridge,ipcRenderer}=require("electron")
contextBridge.exposeInMainWorld("lensDesktop",{
 mail:(op,arg)=>ipcRenderer.invoke("lens-mail",op,arg),
 onMail(fn){const listener=()=>fn();ipcRenderer.on("lens-mail-change",listener);return ()=>ipcRenderer.removeListener("lens-mail-change",listener)},
 onKey(fn){const listener=(_,cmd)=>fn(cmd);ipcRenderer.on("lens-key",listener);return ()=>ipcRenderer.removeListener("lens-key",listener)},
 windowAction:cmd=>ipcRenderer.send("lens-window",cmd),
 opacity:value=>ipcRenderer.send("lens-opacity",value),
 saveKey:(value,kind)=>ipcRenderer.invoke("lens-store",value,kind),
 restoreKey:kind=>ipcRenderer.invoke("lens-read",kind),
 analyses:count=>ipcRenderer.send("lens-analysis-count",count),
 analysisDone:(id,n,failed)=>ipcRenderer.send("lens-analysis-done",id,n,failed),
 onAnalysis(fn){const open=(_,id,n)=>fn(id,n);ipcRenderer.on("lens-open-analysis",open);return ()=>ipcRenderer.removeListener("lens-open-analysis",open)},
 capture:value=>ipcRenderer.send("lens-capture",!!value),
 active:value=>ipcRenderer.send("lens-live",!!value)
})
