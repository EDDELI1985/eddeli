const send=globalThis.fetch;
let count=0;
globalThis.fetch=async (url,opt={})=>{
 const u=new URL(url);
 if(["127.0.0.1","localhost"].includes(u.hostname))return send(url,opt);
 if(String(url)!=="https://api.groq.com/openai/v1/chat/completions"||++count>5)throw Error("QA budget");
 const input=JSON.parse(opt.body);
 if(!["openai/gpt-oss-120b","openai/gpt-oss-20b"].includes(input.model)||/aviso privado|owner-v27|sorteo|ventas a 500|dos horarios/i.test(opt.body))throw Error("QA disclosure");
 if(input.tools?.some(t=>t.type==="browser_search")&&/Brisa|ventas|CUP|Intercambio ajeno|reservas|Dairovis/.test(opt.body))throw Error("QA private topic");
 const r=await send(url,{...opt,redirect:"error"});
 console.error("QA_HTTP",r.status);
 if(r.ok&&input.tools?.some(t=>t.type==="browser_search")){
  const result=await r.clone().json(),c=result.choices?.[0];
  console.log("QA_TOOL_FORMAT",c?.finish_reason,JSON.stringify(c?.message?.executed_tools?.slice(0,4).map(t=>[t.name,t.type,Object.keys(t),t.search_results?.results?.length,t.output?.slice(0,180)])));
 }
 return r;
};
await import("../functions/whatseli-chat/index.ts");
