// Observe real provider responses. Never log messages, headers, identifiers or tool output.
const send=globalThis.fetch;
let calls=0;
globalThis.fetch=async (input,init)=>{
 const url=new URL(input instanceof Request?input.url:input);
 if(url.origin!=="https://api.groq.com")return send(input,init);
 if(++calls>2)throw Error("QA ceiling");
 const response=await send(input,init);
 const result=await response.clone().json().catch(()=>({}));
 const choice=result.choices?.[0], msg=choice?.message;
 const tools=msg?.executed_tools||[];
 const py=tools.filter(t=>t.name==="python"||t.type==="code_interpreter").at(-1);
 const out=py?.output||py?.code_results?.at(-1)?.text;
 const count=name=>Number(response.headers.get("x-ratelimit-remaining-"+name)??-1);
 const sent=JSON.parse(init.body);
 const event={privateQuery:sent.tools?.[0]?.type==="browser_search"&&/serie|guardada|control|13,27,41/i.test(JSON.stringify(sent.messages)),http:response.status,model:["openai/gpt-oss-20b","openai/gpt-oss-120b"].includes(result.model)?result.model:null,
  tokens:Number(result.usage?.total_tokens)||0,remaining:count("tokens"),requests:count("requests"),
  stop:choice?.finish_reason==="stop",length:choice?.finish_reason==="length",
  python:tools.some(t=>t.name==="python"||t.type==="code_interpreter"),
  ...(py?{stdout:typeof out==="string"?(out.trim().startsWith("{")?"record":Number.isFinite(Number(out.trim()))?"numeric":"other"):"absent"}:{}),
  search:tools.some(t=>t.name==="browser.search"||t.type==="browser_search"),
  open:tools.some(t=>t.name==="browser.open"),lines:msg?.content?.trim().split(/\n+/).length,
  cited:/https:\/\/console\.groq\.com\/docs\//.test(msg?.content||""),language:/python/i.test(msg?.content||"")};
 console.log("QA_USAGE "+JSON.stringify(event));
 return response;
};
await import("../functions/whatseli-chat/index.ts");
// Final outage check only. Withdraw actual network permission, never supply a response.
Deno.addSignalListener("SIGUSR2",async()=>{
 const state=await Deno.permissions.revoke({name:"net",host:"api.groq.com:443"});
 if(state.state!=="granted")console.log("QA_OFFLINE");
});
