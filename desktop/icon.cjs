const sharp=require("sharp"),fs=require("node:fs")
async function frame(size){
 const src=sharp("app/icon.svg",{density:600}).resize(size,size).ensureAlpha()
 if(size===256)return src.png().toBuffer()
 const rgba=await src.raw().toBuffer()
 const stride=Math.ceil(size/32)*4
 const dib=Buffer.alloc(40+rgba.length+size*stride)
 dib.writeUInt32LE(40,0)
 dib.writeUInt32LE(size,4)
 dib.writeUInt32LE(size*2,8)
 dib.writeUInt16LE(1,12)
 dib.writeUInt16LE(32,14)
 dib.writeUInt32LE(rgba.length,20)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=4*((size-y-1)*size+x),j=40+4*(y*size+x)
  dib[j]=rgba[i+2];dib[j+1]=rgba[i+1];dib[j+2]=rgba[i];dib[j+3]=rgba[i+3]
  if(!rgba[i+3])dib[40+rgba.length+y*stride+(x>>3)]|=128>>(x%8)
 }
 return dib
}
async function icon(){
 const sizes=[16,20,24,32,40,48,64,96,128,256]
 const images=await Promise.all(sizes.map(frame))
 const h=Buffer.alloc(6+16*sizes.length)
 h.writeUInt16LE(1,2);h.writeUInt16LE(sizes.length,4)
 let offset=h.length
 images.forEach((b,i)=>{
  const pos=6+i*16
  h[pos]=h[pos+1]=sizes[i]%256
  h.writeUInt16LE(1,pos+4);h.writeUInt16LE(32,pos+6)
  h.writeUInt32LE(b.length,pos+8);h.writeUInt32LE(offset,pos+12)
  offset+=b.length
 })
 fs.writeFileSync("desktop/icon.ico",Buffer.concat([h,...images]))
}
icon()
