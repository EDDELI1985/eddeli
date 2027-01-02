const send=globalThis.fetch;
let count=0;
globalThis.fetch=async (url,opt={})=>{
 const u=new URL(url);
 if(["127.0.0.1","localhost"].includes(u.hostname))return send(url,{...opt,redirect:"error"});
 if(String(url)!=="https://api.groq.com/openai/v1/chat/completions"||++count>6)throw Error("QA budget");
 const input=JSON.parse(opt.body);
 if(!["openai/gpt-oss-120b","openai/gpt-oss-20b"].includes(input.model)||/owner-v27|guest-v27|example\.test|Bearer |gsk_/i.test(opt.body))throw Error("QA disclosure");
 const r=await send(url,{...opt,redirect:"error"});
 console.error("QA_HTTP",r.status,r.headers.get("retry-after"),r.headers.get("x-ratelimit-remaining-tokens"));
 return r;
};
await import("../functions/whatseli-chat/index.ts");
