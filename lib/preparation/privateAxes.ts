import {readFileSync} from "node:fs"
import {join} from "node:path"
import {behaviors} from "./axes"
export function localLabels():string[]{
 try{
  const labels=JSON.parse(readFileSync(join(process.cwd(),".local","lens-labels.json"),"utf8"))
  if(Array.isArray(labels)&&labels.length===9&&labels.every(k=>typeof k==="string"&&k.trim()))return labels
 }catch{}
 return []
}
export function modelInput(input:unknown){
 const labels=localLabels()
 let data=JSON.stringify(input)
 if(/[A-Z]\d{1,2}.{0,40}(?:标准|潜力素质|价值观)|(?:潜力素质|价值观).{0,20}[A-Z]\d{1,2}|[0０]\s*级.{1,150}[1１]\s*级/i.test(data))throw Error("请移除内部标准，仅在本机查看。")
 labels.forEach((name,i)=>{
  data=data.replaceAll(name,behaviors[i][0]).replaceAll(name.split("（")[0],behaviors[i][0])
 })
 return data
}
