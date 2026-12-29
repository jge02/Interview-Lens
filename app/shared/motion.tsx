import {createContext,useContext,useLayoutEffect,useRef,useState,type Ref} from "react"

export const motionModes={standard:"标准",light:"轻量",off:"关闭"}
type Mode=keyof typeof motionModes
export const MotionContext=createContext<Mode>("standard")
export function useMotion(){
 const [mode,set]=useState<Mode>("standard"),[reduce,sync]=useState(false)
 useLayoutEffect(()=>{
  const saved=localStorage.getItem("lens-motion")
  if(saved==="light"||saved==="off")set(saved)
  const media=matchMedia("(prefers-reduced-motion: reduce)")
  const change=()=>sync(media.matches)
  change();media.addEventListener("change",change)
  return ()=>media.removeEventListener("change",change)
 },[])
 function choose(value:Mode){localStorage.setItem("lens-motion",value);set(value)}
 return {mode,choose,reduce,effective:reduce?"off" as const:mode}
}

// Use the live button bounds, including wrapped tabs and resized windows.
export function useIndicator(active:string|number){
 const mode=useContext(MotionContext)
 const [node,attach]=useState<HTMLDivElement|null>(null)
 useLayoutEffect(()=>{
  if(!node)return
  const selected=node.querySelector<HTMLElement>("button:is([aria-current],.active,[aria-pressed=true])")
  if(!selected)return
  function measure(){
   if(!node||!selected||!selected.offsetWidth)return
   const {offsetLeft:x,offsetTop:y,offsetWidth:w,offsetHeight:h}=selected
   const line=node.classList.contains("workTabs")
   const style=node.style
   style.setProperty("--rail-x",x+"px")
   style.setProperty("--rail-y",(line?y+h-3:y)+"px")
   style.setProperty("--rail-w",w+"px")
   style.setProperty("--rail-h",line?"3px":h+"px")
   node.dataset.rail="ready"
  }
  measure()
  const observer=new ResizeObserver(measure)
  observer.observe(node)
  for(const button of node.querySelectorAll("button"))observer.observe(button)
  return ()=>observer.disconnect()
 },[node,active,mode])
 return attach
}

export function ProgressCount({value,total}:{value:number;total:number}){
 const ref=useRef<HTMLElement>(null)
 const previous=useRef(value)
 useLayoutEffect(()=>{
  const el=ref.current
  if(!el||previous.current===value)return
  previous.current=value
  el.classList.add("motionChange")
  const timer=setTimeout(()=>el.classList.remove("motionChange"),650)
  return ()=>{clearTimeout(timer);el.classList.remove("motionChange")}
 },[value])
 return <em ref={ref} className="progressCount">{value}/{total}</em>
}

// The bars are a short history of detected levels. No React update per frame.
export function Wave({meter}:{meter:Ref<HTMLSpanElement>}){
 return <span className="soundMeter" ref={meter} aria-hidden="true"><i/><i/><i/><i/><i/></span>
}
export function useMeter(){
 const main=useRef<HTMLSpanElement>(null),popup=useRef<HTMLSpanElement>(null)
 const mode=useContext(MotionContext),enabled=useRef(false)
 useLayoutEffect(()=>{enabled.current=mode==="standard"},[mode])
 const level=useRef(new Map<string,number>())
 const history=useRef([0,0,0,0,0])
 function sample(role:string,rms:number){
  if(!enabled.current)return
  level.current.set(role,rms)
  const peak=Math.max(...level.current.values())
  const height=Math.min(1,Math.sqrt(peak*9))
  history.current=[...history.current.slice(1),height]
  for(const meter of [main.current,popup.current]){
   if(!meter)continue
   if(meter===popup.current)meter.closest("header")?.style.setProperty("--voice",String(height))
   history.current.forEach((n,i)=>meter.style.setProperty("--v"+i,String(Math.max(.14,n))))
  }
 }
 return {main,popup,sample,reset(){level.current.clear();history.current.fill(0)}}
}
