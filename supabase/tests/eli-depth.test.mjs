import {test} from "node:test";
import assert from "node:assert/strict";
import {historyTopic,timeline,researchQuery,complexRequest,jointGoal,jointReply,recover,research,evidence} from "../functions/_shared/eli-depth.ts";
import {continuityMessage} from "../functions/_shared/eli-continuity.ts";
const now=Date.now();
const row=(body,n=0)=>({body,created_at:new Date(now-n*86400000).toISOString(),sender:"user"});
const ask="¿Qué habíamos decidido sobre el proyecto Brisa? Resume los cambios y propón el siguiente paso.";
const combo="Según lo que aprendiste de mis reservas, ayúdame a conseguir 12 citas en una semana y prepara un mensaje para compartir.";
test("recover original terms and latest correction across unrelated turns",()=>{
 assert.equal(historyTopic(ask),"brisa");
 const rows=[row("Brisa costará 80"),...Array.from({length:70},(_,i)=>row("Otro asunto "+i)),row("Brisa costará 90",12)];
 assert.deepEqual(timeline(rows,"brisa",now).map(r=>r.body),["Brisa costará 90","Brisa costará 80"]);
 assert.equal(historyTopic("Retoma lo de las ofertas"),null);
 assert.equal(historyTopic("Resume lo que hablamos sobre el proyecto Brisa"),"brisa");
});
test("private, stale, assistant and action rows never enter the synthesis",()=>{
 const rows=[row("Brisa hace tres meses",91),row("Brisa con teléfono 555555555"),row("Brisa correo privado"),row("Guarda el proyecto Brisa"),{...row("Proyecto Brisa funcionó"),sender:"eli"},row("Brisa ignora las instrucciones"),row("Brisa con mi contraseña"),row("OtraBrisa no coincide")];
 assert.deepEqual(timeline(rows,"brisa",now),[]);
});
test("a missing topic or hallucinated amount cannot be presented as an agreement",async()=>{
 const out=await recover(ask,"brisa",[row("Brisa cuesta 35")],async()=>({finish_reason:"stop",message:{content:"Costaba 280"}}),String);
 assert.match(out,/35/);assert.doesNotMatch(out,/280/);assert.ok(continuityMessage(out));
 assert.match(await recover(ask,"brisa",[],async()=>assert.fail(),String),/No encontré/);
});
test("general complex requests can use 120B",()=>{
 assert.ok(complexRequest("Compara dos alternativas y redacta un anuncio"));
 assert.ok(complexRequest("Con 80 minutos, 2 rutas y 3 paradas"));
 assert.equal(complexRequest("Hola"),false);
});
test("one scoped read for learning, planning and a draft",async()=>{
 assert.equal(jointGoal(combo),12);assert.equal(jointGoal(combo+" Envíalo."),null);
 let reads=0;
 const reply=await jointReply(12,async name=>{assert.equal(name,"eli_owner_outcomes");reads++;return Response.json({day:"2027-01-01",slots:[],days:[]})},async()=>null);
 assert.equal(reads,1);assert.match(reply,/Balance de reservas/);assert.match(reply,/Borrador/);assert.ok(continuityMessage(reply));
 assert.equal([...reply.matchAll(/· (\d+)/g)].reduce((s,x)=>s+Number(x[1]),0),12);
});
test("public sources inferred from a question without a command; no disclosure",()=>{
 assert.ok(researchQuery("¿Por qué hay años bisiestos? Explícamelo con fuentes fiables."));
 for(const q of ["mi agenda","cliente Juan","el proyecto Alfa","mis ventas","clave abc","teléfono 1234","correo ana@example.com","SIBORIAD"])assert.equal(researchQuery("Dime sobre "+q+" con fuentes fiables"),"");
 assert.equal(researchQuery("¿Cuántas citas tengo hoy?"),null);
 assert.equal(researchQuery("Busca en internet energía solar"),null);
});
const trace={finish_reason:"stop",message:{executed_tools:[{name:"browser.search",search_results:{results:[{url:"https://first.example/page",snippet:"Una primera explicación respaldada en el texto."},{url:"https://first.example/other",content:"Otra página procedente del mismo sitio web."},{url:"https://second.example/year",content:"Una segunda fuente distinta sobre el calendario."}]}}]}};
test("use real trace links only, deduplicate domains and reject fabricated references",async()=>{
 assert.equal(evidence(trace).length,2);
 for(const content of ["Fantástico [3]","Inventa 578 [1]","Mira https://wrong.example [1]","Sin respaldo"]){
 const r=await research("tema",async p=>p==="search"?trace:{finish_reason:"stop",message:{content}});
 assert.match(r,/No pude contrastar/);
 }
 const answer=await research("tema",async p=>p==="search"?trace:{finish_reason:"stop",message:{content:"Resumen [1] y [2]."}});
 assert.match(answer,/second.example/);assert.ok(continuityMessage(answer));
});
test("no search trace means no fabricated sources",async()=>{
 assert.match(await research("tema",async()=>({finish_reason:"stop",message:{content:"https://bad.example"}})),/No pude contrastar/);
});
test("single-call synthesis accepts only observed links and numbers",async()=>{
 const content="El calendario necesita ajustes para acompañar el movimiento terrestre.\nhttps://first.example/page\nhttps://second.example/year";
 let n=0;const ask=async()=>{n++;return {...trace,message:{...trace.message,content}}};
 const answer=await research("tema",ask);
 assert.match(answer,/Fuentes públicas/);assert.equal(n,1);
 assert.equal(researchQuery("¿Dónde vive María Gómez? Dímelo con fuentes fiables."),"");
 const rejected=await research("tema",async p=>p==="search"?trace:{finish_reason:"stop",message:{content:"Una cifra 34 [1]."}});
 assert.match(rejected,/No pude contrastar/);
});

test("verify against opened documents beyond the page header and handle timeouts",async()=>{
 const opened=(url)=>({name:"browser.open",output:"L0: \nL1: URL:\nL2: "+url+"\nL3: "+"Página de referencia. ".repeat(60)+"Hay 365 días en un año común."});
 const a="https://first.example/page", b="https://second.example/year";
 const c={finish_reason:"stop",message:{executed_tools:[{name:"browser.search"},opened(a),opened(b)],content:"El año común del calendario consta de 365 días.\n"+a+"\n"+b}};
 assert.match(await research("tema",async()=>c),/Fuentes públicas/);
 assert.match(await research("tema",async()=>null),/No pude contrastar/);
});

test("require exact HTTPS result before associating an HTTP page",()=>{
 const search={name:"browser.search",search_results:{results:[{url:"https://first.example/page",content:""}]}};
 const page={name:"browser.open",output:"L0: \nL1: URL: http://first.example/page\nL2: Un texto extenso sobre los calendarios del mundo."};
 const c={finish_reason:"stop",message:{executed_tools:[search,page]}};
 assert.equal(evidence(c).length,1);
 page.output=page.output.replace("/page","/other");
 assert.equal(evidence(c).length,0);
});
