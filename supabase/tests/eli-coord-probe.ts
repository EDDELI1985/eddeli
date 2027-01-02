import {generate,topics} from "./qa-guest.ts";


const key=Deno.env.get("ELI_QA_COORD_20270102");
if(!key)throw Error("Falta la credencial");
const real=globalThis.fetch;
let count=0,search=false;
globalThis.fetch=async (url,opt={})=>{
 if(String(url)!=="https://api.groq.com/openai/v1/chat/completions"||++count>1)throw Error("QA límite");
 const body=JSON.parse(opt.body);
 const start=Date.now();
 const response=await real(url,{...opt,redirect:"error"}).catch(e=>{console.log("QA_FAIL",e.name,Date.now()-start);throw e});
 const data=response.ok?await response.clone().json():null;
 if(count===1)console.log("QA_BEAUTY",data?.choices?.[0]?.finish_reason,JSON.stringify(data?.choices?.[0]?.message?.content?.slice(0,800)));
 const tools=data?.choices?.[0]?.message?.executed_tools?.map(t=>t.name||t.type)||[];
 if(tools.some(t=>t==="browser.search"||t==="browser_search"))search=true;
 console.log("QA_HTTP",response.status,body.model,data?.usage?.total_tokens,tools.join(","),Date.now()-start);
 return response;
};
const labels=topics("Quiero unas uñas rojas sin brillo para una boda");
console.log("QA_TEMAS",JSON.stringify(labels));
if(!["manicura","rojo","acabado mate sin brillo","boda"].every(x=>labels.includes(x)))throw Error("Temas incorrectos");
const result=await generate(labels,key);
console.log("QA_CITAS",JSON.stringify(result));
if(!result||!(/roj[oa]/i.test(result)&&/mate/i.test(result))||/brill/i.test(result.replace(/sin brillo/ig,"")))throw Error("Revisar el acabado o el color");
