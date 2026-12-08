// Solo redirige el transporte al proveedor real; el punto de entrada y el ejecutor son los de la candidata.
const endpoint="https://ywkqfmxtceyktovyzhbt.supabase.co/functions/v1/whatseli-v25-diagnostic-qa";
const anon="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl3a3FmbXh0Y2V5a3Rvdnl6aGJ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQyNjIwODIsImV4cCI6MjEwOTgzODA4Mn0.jHlQoSyxeVzz9cj4_xz-iMRYOA2pW9XQ9j7dOdZDhOQ";
const nativeFetch=globalThis.fetch;
if(new URL(Deno.env.get("SUPABASE_URL")!).hostname!=="127.0.0.1")throw Error("La prueba requiere Supabase local");
let proof:string|undefined;
async function getProof(){
 if(!proof){
  const url=new URL(Deno.env.get("ACTIONS_ID_TOKEN_REQUEST_URL")!);
  url.searchParams.set("audience","eddeli-whatseli-eli37-scheduled");
  const response=await nativeFetch(url,{headers:{Authorization:"Bearer "+Deno.env.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN")}});
  if(!response.ok)throw Error("OIDC HTTP "+response.status);
  proof=(await response.json()).value;
 }
 return proof;
}
globalThis.fetch=async (input,init)=>{
 if(input!=="https://api.groq.com/openai/v1/chat/completions")return nativeFetch(input,init);
 const response=await nativeFetch(endpoint,{method:"POST",headers:{Authorization:"Bearer "+anon,
  apikey:anon,"X-ELI-CI-Proof":await getProof()||"","Content-Type":"application/json"},
  body:init?.body,signal:init?.signal});
 if(!response.ok)console.error("Groq relay HTTP",response.status,(await response.clone().text()).slice(0,200));
 else{
  const result=await response.clone().json();
  console.log(JSON.stringify({groq_real:response.status,tokens:result.usage?.total_tokens}));
 }
 return response;
};
await import("../functions/whatseli-chat/index.ts");
