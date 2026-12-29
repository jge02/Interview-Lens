// One detector per source. Input frames are 100 ms at 16 kHz.
export function audioGate(microphone:boolean,level?:(rms:number)=>void){
 const minimum=microphone?0.004:0.003
 const ratio=microphone?2.8:1.8
 const recent:number[]=[]
 let floor=0
 return (pcm:Float32Array)=>{
  let sum=0
  for(const sample of pcm)sum+=sample*sample
  const rms=Math.sqrt(sum/(pcm.length||1))
  const voice=rms>Math.max(minimum,floor*ratio)
  recent.push(rms)
  if(recent.length>30)recent.shift()
  // Learn quiet frames, and steady background hum even when above the initial
  // threshold. Never raise the floor just because someone speaks continuously.
  if(!voice){
   floor=0.8*floor+0.2*rms
  }else if(recent.length>=8){
   const tail=recent.slice(-8)
   const low=Math.min(...tail)
   if(Math.max(...tail)<low*1.16)floor=Math.max(floor,low)
  }
  floor=Math.min(floor,microphone?0.009:0.005)
  level?.(voice?rms:0)
  return voice
 }
}
