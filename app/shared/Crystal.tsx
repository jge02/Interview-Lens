import {memo,useCallback,useContext,useEffect,useId,useRef} from "react"
import {MotionContext} from "./motion"

type Props={place:"home"|"panel"|"overlay"|"status";mood?:"idle"|"thinking"|"listening"|"done"|"error";invitations?:number}

// Scope paint servers per instance, including the floating document.
export const Crystal=memo(function Crystal({place,mood="idle",invitations=0}:Props){
 const uid="cr"+useId().replace(/[^a-zA-Z0-9_-]/g,"")+"-"
 const ref=useRef<SVGSVGElement>(null)
 const motion=useContext(MotionContext)
 const small=place!=="home"&&place!=="panel"
 const last=useRef(invitations)
 const bounce=useCallback(()=>{
  const node=ref.current?.querySelector(".cr-bounce")
  if(!node||motion!=="standard")return
  node.getAnimations().forEach(a=>a.cancel())
  node.animate([{transform:"translateY(0)"},{transform:"translateY(-32px)",offset:.3},
   {transform:"translateY(2px)",offset:.62},{transform:"translateY(-7px)",offset:.8},{transform:"translateY(0)"}],
   {duration:610,easing:"ease-out"})
 },[motion])
 useEffect(()=>{
  if(invitations>last.current)bounce()
  last.current=invitations
 },[invitations,bounce])
 useEffect(()=>{
  const node=ref.current
  if(!node)return
  if(motion!=="standard"){
   node.querySelector(".cr-bounce")?.getAnimations().forEach(a=>a.cancel())
   return
  }
  if(place!=="home"||mood!=="idle")return
  const doc=node.ownerDocument
  const set=(x:number,y:number)=>{
   node.style.setProperty("--eye-x",x+"px")
   node.style.setProperty("--eye-y",y+"px")
  }
  const move=(e:PointerEvent)=>{
   const r=node.getBoundingClientRect()
   set(21*Math.tanh((e.clientX-r.x-r.width/2)/200),14*Math.tanh((e.clientY-r.y-r.height/2)/170))
  }
  const reset=()=>set(0,0)
  doc.addEventListener("pointermove",move)
  doc.addEventListener("pointerleave",reset)
  return ()=>{doc.removeEventListener("pointermove",move);doc.removeEventListener("pointerleave",reset);reset()}
 },[motion,place,mood])
 const art=<svg ref={ref} className={"crystal cr-"+place} data-mood={mood} aria-hidden="true"
   viewBox={small?"40 25 420 380":"0 0 500 440"} focusable="false">
<defs>
<path id={uid+"dome"} d="M250 46C362 46 446 140 446 251C446 355 353 372 250 372C147 372 54 355 54 251C54 140 138 46 250 46Z"/>
<clipPath id={uid+"mask"}><use href={"#"+uid+"dome"}/></clipPath>
<radialGradient id={uid+"shadow"}><stop stopColor="#085846" stopOpacity=".42"/><stop offset="1" stopColor="#378778" stopOpacity="0"/></radialGradient>
<radialGradient id={uid+"glass"} cx=".5" cy=".49" r=".54" fx=".53" fy=".59">
<stop stopColor="#dbffed"/><stop offset=".47" stopColor="#b8f4d2"/><stop offset=".72" stopColor="#a1e5c2"/><stop offset=".84" stopColor="#65c8a8"/><stop offset=".92" stopColor="#d4f9df"/><stop offset=".98" stopColor="#58aa8a"/><stop offset="1" stopColor="#3e987a"/></radialGradient>
<linearGradient id={uid+"wall"} x2=".18" y2="1"><stop stopColor="#117b60" stopOpacity=".54"/><stop offset=".31" stopColor="#f3fffa" stopOpacity=".14"/><stop offset=".65" stopColor="#fff" stopOpacity="0"/><stop offset=".9" stopColor="#10c478" stopOpacity=".38"/><stop offset="1" stopColor="#deff9d" stopOpacity=".72"/></linearGradient>
<linearGradient id={uid+"edge"} x2="0" y2="1"><stop stopColor="#3c9979"/><stop offset=".33" stopColor="#cffff6"/><stop offset=".65" stopColor="#128a62"/><stop offset=".88" stopColor="#83dfb5"/><stop offset="1" stopColor="#52bb93"/></linearGradient>
<linearGradient id={uid+"ray"} x2="1" y2="0"><stop stopColor="#fff" stopOpacity="0"/><stop offset=".42" stopColor="white"/><stop offset=".57" stopColor="#ffffc2"/><stop offset="1" stopColor="white" stopOpacity="0"/></linearGradient>
<linearGradient id={uid+"glint"} x2=".4" y2="1"><stop stopColor="#fff"/><stop offset=".55" stopColor="#faffff" stopOpacity=".92"/><stop offset="1" stopColor="#fff" stopOpacity=".03"/></linearGradient>
<radialGradient id={uid+"sun"}><stop stopColor="#fff"/><stop offset=".23" stopColor="#ffffc6" stopOpacity=".93"/><stop offset="1" stopColor="#daff73" stopOpacity="0"/></radialGradient>
<filter id={uid+"fog"} x="-60%" y="-90%" width="220%" height="280%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id={uid+"soft"}><feGaussianBlur stdDeviation="2.6"/></filter>
<path id={uid+"wave"} d="M47 223C91 372 158 274 248 333S432 319 452 205"/>
<path id={uid+"star"} d="M0-14Q1-1 12 0Q1 1 0 14Q-1 1-12 0Q-1-1 0-14"/>
</defs>
<ellipse className="cr-ground" cx="250" cy="410" rx="163" ry="17" fill={"url(#"+uid+"shadow)"}/>
<g className="cr-bounce"><g className="cr-body">
<use href={"#"+uid+"dome"} fill={"url(#"+uid+"glass)"} stroke={"url(#"+uid+"edge)"} strokeWidth="2"/>
<g clipPath={"url(#"+uid+"mask)"}>
<use href={"#"+uid+"dome"} fill={"url(#"+uid+"wall)"}/>
<path d="M71 278C86 358 137 362 222 359C137 329 118 307 71 278M434 267Q420 371 250 362Q384 329 434 267" fill="#088c61" opacity=".65" filter={"url(#"+uid+"fog)"}/>
<path d="M64 255Q69 318 97 320Q121 327 126 339Q74 349 64 255M433 257Q434 332 383 345Q391 330 413 314Z" fill="#078854" opacity=".8" filter={"url(#"+uid+"soft)"}/>
<g className="cr-light">
<ellipse cx="255" cy="349" rx="180" ry="32" fill="#e1ff94" opacity=".65" filter={"url(#"+uid+"fog)"}/>
<g fill="none" stroke={"url(#"+uid+"ray)"}>
<g strokeWidth="17" filter={"url(#"+uid+"fog)"}><use href={"#"+uid+"wave"}/><use href={"#"+uid+"wave"} transform="translate(500 -6) scale(-1 1)"/></g>
<g strokeWidth="5" filter={"url(#"+uid+"soft)"}><use href={"#"+uid+"wave"}/><use href={"#"+uid+"wave"} transform="translate(500 -6) scale(-1 1)"/></g>
<g strokeWidth="1.7"><use href={"#"+uid+"wave"}/><use href={"#"+uid+"wave"} transform="translate(500 -6) scale(-1 1)"/>
<path d="M72 262Q116 357 196 341T313 349T432 264M105 337Q272 383 390 334M64 222Q103 297 168 310Q193 314 234 352"/></g>
</g>
<ellipse cx="181" cy="334" rx="51" ry="22" fill={"url(#"+uid+"sun)"}/><ellipse cx="339" cy="332" rx="63" ry="28" fill={"url(#"+uid+"sun)"}/>
</g>
<g className="cr-orbit" opacity="0"><ellipse cx="250" cy="210" rx="167" ry="145" stroke={"url(#"+uid+"ray)"} strokeWidth="11" fill="none" filter={"url(#"+uid+"soft)"} strokeDasharray="198 295"/><circle cx="417" cy="210" r="12"/></g>
<g className="cr-shine" fill={"url(#"+uid+"glint)"}>
<path d="M118 115C188 26 318 29 388 112Q292 27 166 86Z"/>
<path d="M94 156C122 110 143 93 166 91Q183 93 153 112L113 147Q83 178 94 156"/>
<ellipse cx="134" cy="118" rx="35" ry="10" fill="white" transform="rotate(-39 134 118)"/>
<ellipse cx="93" cy="168" rx="15" ry="6" transform="rotate(-62 93 168)"/>
<path d="M311 85C357 83 424 153 420 200Q392 130 311 85" opacity=".91"/>
<ellipse cx="402" cy="157" rx="22" ry="8" transform="rotate(57 402 157)" filter={"url(#"+uid+"soft)"}/>
<path d="M69 282C50 140 162 54 246 59C136 72 68 161 76 250ZM425 297Q464 173 333 78Q445 179 425 297" opacity=".78"/>
</g>
<path d="M74 294Q80 370 252 365Q423 369 431 272Q413 358 251 357Q107 362 74 294" fill="#fff" opacity=".8" filter={"url(#"+uid+"soft)"}/>
<g transform={small?"translate(250 200) scale(1.3)":"translate(250 200)"}><g className="cr-face" fill="#003f30">
<g className="cr-eyes"><rect x="-51" y="-21" width="27" height="42" rx="13.5"/><rect x="24" y="-21" width="27" height="42" rx="13.5"/></g>
<path className="cr-smile" d="M-52 5Q-38-21-24 5 M24 5Q38-21 52 5" fill="none" stroke="#003f30" strokeWidth="10" strokeLinecap="round"/>
</g>
</g></g>
</g></g><g className="cr-stars" fill="#16ae85"><use href={"#"+uid+"star"} x="53" y="112"/><use href={"#"+uid+"star"} x="415" y="74"/><use href={"#"+uid+"star"} x="469" y="179"/></g>
</svg>
 return place==="home"&&motion==="standard"
  ?<button type="button" className="cr-pet" aria-label="轻碰水晶精灵" onClick={bounce}>{art}</button>:art
})
