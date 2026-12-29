import {behaviors,splitNames} from "./axes"
export const groups=["专业能力","潜力素质","价值观"]
export type Standard={name:string;definition:string;levels:string;method:string}
export type Standards=Standard[][]
export const item=(name:string):Standard=>({name,definition:"",levels:"",method:""})
export function defaults(labels:string[]=[],legacy=""):Standards{
 const soft=behaviors.map(([axis],i)=>item(labels[i]||axis))
 return [splitNames(legacy).map(item),soft.slice(0,5),soft.slice(5)]
}
export function axisFor(name:string,g:number,labels:string[]=[]){
 const i=labels.indexOf(name)
 return i>=0&&g===(i<5?1:2)?behaviors[i][0]:name
}
export function validate(v:Standards,labels:string[]=[]){
 if(!Array.isArray(v)||v.length!==3)return "请检查三个维度的格式"
 for(const [g,list] of v.entries()){
  if(!Array.isArray(list)||list.length>(g?10:5)||g&&!list.length)return groups[g]+(g?"需保留 1～10 项":"最多设置 5 项")
  if(list.some(x=>!x||typeof x.name!=="string"||!x.name.trim()||x.name.length>40||/[，,、；;\n]/.test(x.name)||[x.definition,x.levels,x.method].some(t=>typeof t!=="string"||t.length>5000)))return "考点名称需为 1～40 字且不含分隔符，每个描述栏最多 5000 字"
  if(new Set(list.map(x=>axisFor(x.name.trim(),g,labels))).size!==list.length)return groups[g]+"中存在重复考点"
 }
 return ""
}
export function standardText(v:Standards){
 return v.map((list,g)=>list.map((x,i)=>[ (i+1)+". "+x.name+" · "+groups[g],x.definition,x.levels,x.method&&"建议问法："+x.method].filter(Boolean).join("\n")).join("\n")).filter(Boolean).join("\n")
}
// Supports short lists, dimension headings and numbered rubrics with multiline levels.
export function parseStandards(raw:string,fallback:number){
 const out:Standards=[[],[],[]]
 let g=fallback,active:Standard|undefined
 const lines=raw.replace(/\r/g,"").split("\n").map(s=>s.trim().replace(/^#+\s*|^\s*[-•]\s+/,"")).filter(Boolean)
 let numbered=false
 const hasHeading=lines.some(l=>/^(?:[一二三四五\d]+[、.．]\s*)?(专业能力|潜力素质|价值观)(?:考察点|标准)?\s*(?:[:：]|$)/.test(l))
 let reached=!hasHeading
 for(let line of lines){
  const heading=line.match(/^(?:[一二三四五\d]+[、.．]\s*)?(专业能力|潜力素质|价值观)(?:考察点|标准)?\s*(?:[:：]\s*|$)(.*)$/)
  if(heading){
   reached=true;numbered=false;g=groups.indexOf(heading[1]);active=undefined;line=heading[2].trim()
   if(!line||/^(?:[A-Z]\d{1,2}|每项|[（(])/.test(line))continue
  }
  if(!reached)continue
  const title=line.match(/^\d+[.、．)）]\s*(.+)$/)
  if(!title&&active){
   const key=/^(?:等级|评分|[0-9０-９]+\s*[级分])/.test(line)?"levels":/^(?:建议问法|考察方式|提问|问题)[:：]/.test(line)?"method":/^(?:定义|说明)[:：]/.test(line)||numbered?"definition":undefined
   if(key){active[key]=[active[key],line.replace(/^(定义|说明|等级|建议问法|考察方式|提问|问题)[:：]\s*/,"")].filter(Boolean).join("\n");continue}
  }
  if(title)numbered=true
  const [head,...rest]=(title?.[1]||line).split(/[:：\t]/)
  for(const name of title?[head.trim()]:splitNames(head)){
   active={...item(name),definition:rest.join("：")}
   out[g].push(active)
  }
 }
 return out
}
