const send=globalThis.fetch;
let count=0;
globalThis.fetch=async (url,opt={})=>{
 const u=new URL(url);
 if(["127.0.0.1","localhost"].includes(u.hostname))return send(url,opt);
 if(String(url)!=="https://api.groq.com/openai/v1/chat/completions"||++count>4)throw Error("QA budget");
 const input=JSON.parse(opt.body);
 if(input.model!=="openai/gpt-oss-120b"||/aviso privado|owner-v27|sorteo|ventas a 500|dos horarios/i.test(opt.body))throw Error("QA disclosure");
 const r=await send(url,{...opt,redirect:"error"});
 console.error("QA_HTTP",r.status);
 return r;
};
await import("../functions/whatseli-chat/index.ts");
