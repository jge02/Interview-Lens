const {ProxyAgent}=require("undici")
const proxy=new ProxyAgent(process.env.LENS_PROXY)
const original=globalThis.fetch
globalThis.fetch=(url,opts)=>original(url,String(url).startsWith("https://api.deepseek.com/")?{...opts,dispatcher:proxy}:opts)
