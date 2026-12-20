// Disposable integration. Node 24, Python 3, ELI_V27_TEST_DEPS with @electric-sql/pglite 0.3.15.
// Synthetic identities, local Club, simulated provider interface. No cloud API keys.
// Optional real public catalog reader: ELI_QA_PUBLIC_DOCS=1 (Groq documentation only).
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {randomUUID as uuid} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {brainBudget,large,small} from '../functions/_shared/eli-brain.ts';
const req=createRequire(process.env.ELI_V27_TEST_DEPS+'/package.json');
const {PGlite}=req('@electric-sql/pglite');
const {pgcrypto}=req('@electric-sql/pglite/contrib/pgcrypto');
const db=new PGlite({extensions:{pgcrypto}});
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const q=async(s,...args)=>(await db.query(s,args)).rows;
const val=async(s,...args)=>Object.values((await q(s,...args))[0])[0];
const pass=x=>console.log('PASS',x);
const timer=setInterval(()=>{},1000);
let browser;
try {
 const raw=execFileSync('python3',[fileURLToPath(new URL('v30-fixture.py',import.meta.url))],{encoding:'utf8'});
 // Freeze Havana business time in the disposable fixture. Lease and authorization TTLs stay real.
 const setup=raw.split('do $checks$')[0].replace(/(?:now|statement_timestamp)\(\) at time zone 'America\/Havana'/gi,
  "timestamp '2026-12-15 09:00'");
 assert.ok(setup.includes('do $attach$')&&!setup.includes('rollback;'));
 await db.exec(setup);
 await db.exec(`create role service_role;
 alter table private.eli_admin_memory alter kind set default 'note';
 create table auth.audit_log_entries(created_at timestamptz);
 create table net.qa_dispatch(body jsonb,headers jsonb);
 create function net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds integer)
 returns bigint language sql as $$insert into net.qa_dispatch values(body,headers) returning 1::bigint$$;
 insert into vault.decrypted_secrets values ('eli_recovery_worker_signing_key',gen_random_uuid()::text),
 ('eli_recovery_worker_url','https://fixture.supabase.co/functions/v1/whatseli-chat'),('eli_recovery_worker_gateway_key','fixture');`);
 for(const [path,start] of [['20261206231500_eli_admin_memory','create function public.eli_memory_save'],['20261206235000_eli_memory_tasks','create function public.eli_memory_manage'],['20261206235900_eli_diagnostic_tasks','create function private.eli_diagnostic_snapshot']]){
  const src=file('migrations/'+path+'.sql');let part=src.slice(src.indexOf(start));
  if(path.includes('diagnostic'))part=part.split('revoke all on function private.eli_diagnostic_snapshot')[0];
  await db.exec(part);
 }
 await db.exec(file('patches/eli_consolidated_recovery.sql'));
 const jobs=await val('select count(*) from cron.job');
 const owner=await val('select auth.uid()');
 const users=await q('select id,email,email_confirmed_at::text from auth.users');
 const date='2026-12-15';
 const board=(action='read',args={})=>val('select public.eli_v30_board($1,$2)',action,{day:date,...args});
 const target=4;
 const horizon='day';
 const chromium=req('playwright-core').chromium;
 browser=await chromium.launch({executablePath:process.env.ELI_V27_BROWSER,args:['--disable-background-networking']});
 await db.exec('select private.eli_control_collect()');
 const boardContext=await browser.newContext({serviceWorkers:'block'});
 const dashboard=await boardContext.newPage();dashboard.setDefaultTimeout(6000);
 const ownerPanel='https://qa.invalid/whatseli/control-eli.html';
 const panel=file('../whatseli/control-eli.html').replace(/<script defer src="[^"]+"><\/script>/,`<script>
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:"${owner}"}}}}),onAuthStateChange:()=>{}},
 rpc:(name,args)=>window.qaRPC(name,args)})};
 </script>`).replace(/const chatSource=.*?;/,'const chatSource="about:blank";');
 await dashboard.exposeFunction('qaRPC',async(name,args)=>{
  if(name==='eli_control_read')return {data:await val('select public.eli_control_read()')};
  assert.equal(name,'eli_v30_board');
  return {data:await val('select public.eli_v30_board($1,$2)',args.p_action,args.p_args)};
 });
 await boardContext.route('**/*',r=>r.request().url()===ownerPanel?r.fulfill({contentType:'text/html',body:panel}):r.abort());
 await dashboard.goto(ownerPanel);
 await dashboard.locator('#v30-form select[name=horizon]').selectOption(horizon);
 await dashboard.locator('#v30-form input[name=target]').fill(String(target));
 await dashboard.locator('#v30-form button').click();
 await dashboard.locator('#v30-goals button').waitFor();
 assert.equal((await board()).goals[0].target,target);
 const day=date;
 await q(`with sample as (select private.eli_booking_evidence($1::date,$1::date,$1::date+time '09:00',true) snap)
 select private.eli_v29_scan(snap,$1::date+time '09:00') from sample`,day);
 await q("select private.eli_v30_cycle(private.eli_booking_evidence($1::date,$1::date,$1::date+time '09:00',true),$1::date+time '09:00')",day);
 const plan=await val("select evidence from private.eli_v29_decisions where kind='v30:plan' and day=$1",day);
 assert.ok(plan.tasks.length>0&&plan.tasks.length<=3);
 assert.match(plan.goal,/Faltan 4/);
 dashboard.once('dialog',dialog=>dialog.accept());
 await dashboard.locator('#v30-report').click();
 await dashboard.locator('#v30-report').waitFor({state:'hidden'});
 const task=(await board()).report;
 assert.ok((await dashboard.locator('#v30-job').innerText()).includes(task.id));
 await boardContext.close();
 assert.equal(task.state,'queued'); assert.equal((await board('report')).report.id,task.id);
 assert.equal(await val("select count(*) from public.whatseli_messages where user_id=$1 and body like 'ELI V30%'",owner),1);
 pass('V29 review, V30 goal and bounded plan, unique owner request');
 const env={WHATSELI_REPRESENTATIVE_USER_ID:users.find(u=>u.email.startsWith('representative')).id,SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture',WHATSELI_OWNER_EMAIL:'owner@example.invalid',ELI_BRAIN_ENABLED:'true',ELI_V27_ENABLED:'true',ELI_V27_WORKER_SECRET:uuid(),ELI_RECOVERY_ENABLED:'true',WHATSELI_GROQ_API_KEY:'synthetic'};
 let handler,actor=users.find(u=>u.id===owner),calls=[],docs=[],selected;
 globalThis.Deno={serve:fn=>handler=fn,env:{get:k=>env[k]}};
 const {elianneUserId,verifiedEliIdentity}=await import('../functions/_shared/eli-v25-engine.ts');
 const realFetch=globalThis.fetch;
 const url=env.SUPABASE_URL+'/functions/v1/whatseli-chat';
 const ok=data=>Response.json(data);
 const worker=a=>val('select public.eli_v27_worker($1,$2,$3,$4)',a.p_action,a.p_id??null,a.p_lease??null,a.p_data==null?null:JSON.stringify(a.p_data));
 globalThis.fetch=async (input,init={})=>{
  const u=new URL(input),path=u.pathname,a=init.body?JSON.parse(init.body):{};
  if(u.origin==='https://console.groq.com'&&process.env.ELI_QA_PUBLIC_DOCS==='1'&&
    (path==='/llms.txt'||path.startsWith('/docs/'))&&!u.search){
    docs.push(path);return realFetch(input,init);
  }
  if(u.origin==='https://api.groq.com'){
   const tool=a.tools?.[0]?.type; calls.push(tool||'selector');
   if(tool==='code_interpreter'){
    const xs=JSON.parse(a.messages[0].content.match(/xs = (\[.*\])/)[1]);
    assert.deepEqual(xs,[13,27,41,53,91]);
    const output=execFileSync('python3',['-I','-c','import json,statistics,sys; print(statistics.median(json.load(sys.stdin)))'],{input:JSON.stringify(xs),encoding:'utf8'});
    return ok({choices:[{finish_reason:'stop',message:{executed_tools:[{name:'python',output}]}}]});
   }
   if(tool==='browser_search'){
    assert.doesNotMatch(JSON.stringify(a.messages),/serie|guardada|control|13,27|41,53/i);
    throw Error('Deliberate provider outage: use catalog');
   }
   if(selected&&a.response_format?.type==='json_object')return ok({choices:[{finish_reason:'stop',message:{content:JSON.stringify({id:selected})}}]});
   throw Error('unplanned provider request');
  }
  assert.equal(u.origin,env.SUPABASE_URL);
  if(path==='/auth/v1/user')return ok({...actor,id:actor.email.startsWith('representative')?elianneUserId:actor.id});
  if(path.endsWith('/whatseli_contacts'))return ok([{user_id:actor.id}]);
  if(path.endsWith('/whatseli_admin_role'))return ok(actor.id===owner?'admin':actor.email.split('@')[0]);
  if(path.endsWith('/whatseli_messages')){
   if(init.method==='POST'){
    for(const m of a)await q('insert into public.whatseli_messages(user_id,request_id,sender,body) values($1,$2,$3,$4) on conflict do nothing',m.user_id,m.request_id,m.sender,m.body);
    return ok(true);
   }
   const filter=k=>u.searchParams.get(k)?.slice(3)??null;
   return ok(await q('select sender,body,created_at from public.whatseli_messages where user_id=$1 and ($2::uuid is null or request_id=$2) and ($3::text is null or sender=$3) order by id desc limit 8',filter('user_id'),filter('request_id'),filter('sender')));
  }
  if(path.endsWith('/eli_v30_board')){
   assert.deepEqual(a,{p_action:'read',p_args:{}});return ok(await board());
  }
  if(path.endsWith('/eli_memory_save'))return ok(await val('select public.eli_memory_save($1,$2)',a.p_request,a.p_note));
  if(path.endsWith('/eli_memory_manage'))return ok(await val('select public.eli_memory_manage($1,$2,$3)',a.p_action,a.p_id,a.p_text));
  if(path.endsWith('/eli_v27_worker'))return ok(await worker(a));
  if(path.endsWith('/eli_v27_chat'))return ok(await val('select public.eli_v27_chat($1,$2,$3,$4,$5)',a.p_actor,a.p_action,a.p_id,a.p_objective,a.p_notify));
  if(path.endsWith('/eli_recovery_exchange'))return ok(await val('select public.eli_recovery_exchange($1,$2,$3,$4,$5,$6)',a.p_phase,a.p_incident,a.p_ticket,a.p_expires,a.p_proof,a.p_solution??null));
  if(path.endsWith('/eli_v21_audit')||path.endsWith('/eli_record_groq_quota'))return ok(true);
  return new Response(null,{status:403});
 };
 await import('../functions/whatseli-chat/index.ts');
 const post=async(path,data,headers={})=>handler(new Request(url+path,{method:'POST',headers,body:JSON.stringify(data)}));
 const send=async message=>{const res=await post('',{message,request_id:uuid()},{authorization:'Bearer fixture'});return {status:res.status,...await res.json()}};
 async function session(){
  // Load the repository's WhatsEli form, outbox, send and message renderer.
  // Inject only session/SDK transport. All other browser destinations are denied.
  const ctx=await browser.newContext({serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(7500);
  const local='https://qa.invalid/whatseli/';
  const source=file('../whatseli/index.html');
  assert.ok(source.includes('init().catch(error);'));
  const markup=source.replace('init().catch(error);',`
   user={id:"${actor.id}"};contact={display_name:"QA"};staffAccess=true;staffRole="admin";
   db={auth:{getSession:async()=>({data:{session:{access_token:"fixture"}}})},
       from:name=>({select:()=>({eq:()=>({order:()=>({limit:async()=>({data:await window.qaHistory(name)})})})})})};
   window.fetch=async (url,options)=>{
    if(!url.endsWith("/functions/v1/whatseli-chat"))throw Error("offline");
    const result=await window.qaChat(JSON.parse(options.body));
    return Response.json(result,{status:result.status});
   };
   show("chat");loadChat().catch(error);
  `);
  await page.exposeFunction('qaHistory',async name=>{
   assert.equal(name,'whatseli_messages');
   return q('select id::int,sender,body,created_at::text from public.whatseli_messages where user_id=$1 order by id desc limit 100',actor.id);
  });
  let response;
  await page.exposeFunction('qaChat',async body=>{
   const res=await post('',body,{authorization:'Bearer fixture'});
   response={status:res.status,...await res.json()};return response;
  });
  await ctx.route('**/*',r=>r.request().url()===local?r.fulfill({contentType:'text/html',body:markup}):r.abort());
  await page.goto(local);
  return {ctx,page,ask:async msg=>{
   response=null;await page.locator('#message').fill(msg);await page.locator('#sendButton').click();
   await page.waitForFunction(()=>!flushingOutbox&&queuedMessages(user.id).length===0);
   assert.equal(response?.status,200);
   await page.evaluate(()=>loadChat());
   assert.ok((await page.locator('#messages').innerText()).includes(response.reply.slice(0,24)));
   return response;
  }};
 }
 let tab=await session();
 assert.match((await tab.ask('Recuerda: serie de control = 13, 27, 41, 53, 91')).reply,/Guardé/);
 await tab.ctx.close();
 assert.equal(browser.contexts().length,0);
 const tick=async()=>{const r=await post('/v27-worker',{}, {'x-eli-worker-secret':env.ELI_V27_WORKER_SECRET});assert.equal(r.status,200);return r.json()};
 // Stop after saving the plan, expire the next lease, let V28 recover it.
 const {v27Tick}=await import('../functions/_shared/eli-v27-tasks.ts');
 let claimed=false;
 await v27Tick(async(_,args)=>{if(args.p_action==='claim'&&claimed)return null;claimed=true;return worker(args)});
 const lost=await worker({p_action:'claim'});assert.deepEqual(lost.plan,['agenda']);
 await q("update private.eli_v27_tasks set lease_until=now()-interval '3 minutes' where id=$1",task.id);
 await db.exec('select private.eli_control_collect()');
 assert.equal((await board()).report.state,'queued');
 await tick();await tick();
 const report=(await board()).report;
 assert.equal(report.id,task.id);assert.equal(report.state,'completed');assert.equal(report.delivered,true);
 assert.equal(await val("select count(*) from public.whatseli_messages where body like 'Completada%' and strpos(body,$1)>0 and user_id=$2",task.id,owner),1);
 assert.equal(calls.length,0);
 tab=await session();
 await tab.page.getByText('Completada · Informe privado ELI V28 · '+task.id,{exact:false}).first().waitFor();
 assert.match((await tab.ask('Estado tarea V28 '+task.id)).reply,/Completada · informe privado guardado/);
 const summary=await tab.ask('Estado de mi plan V30');
 assert.match(summary.reply,/Faltan 4/);
 assert.ok(summary.reply.includes(task.id)&&summary.reply.includes('4 reservas')&&summary.reply.includes('registrado'));
 assert.equal(calls.length,0);
 pass('V30 private plan in WhatsEli comes directly from owner RPC, no inference');
 pass('Chromium context closed, V28 lease recovery, fixed V30 plan, private delivery and same ID in new context');
 assert.equal(brainBudget('Planifica dos escenarios',{effort:'low',tokens:900},[]).model,large);
 assert.equal(brainBudget('Hola',{effort:'low',tokens:900},[]).model,small);
 const combined=await tab.ask('Investiga en internet: lenguaje compatible con Code Execution en Groq Docs y calcula con Python la mediana de la serie de control guardada');
 assert.match(combined.reply,/Mediana = 41/);
 assert.deepEqual(calls,['code_interpreter','browser_search']);
 assert.match(combined.reply,/No pude verificar la fuente con el buscador/);
 if(process.env.ELI_QA_PUBLIC_DOCS==='1')assert.match(combined.reply,/https:\/\/console\.groq\.com\/docs\/[^\s]*code-execution/);
 pass('saved series, local Python, independent check and private search separation. Public pages requested: '+docs.length);
 await tab.ctx.close();
 for(const user of users.filter(u=>u.id!==owner)){
  actor=user;assert.equal(verifiedEliIdentity(user,user.email.split('@')[0]),user.email.split('@')[0]);await q("select set_config('qa.actor',$1,true)",user.id);
  for(const sql of ["select public.eli_v30_board()","select public.eli_memory_manage('list')"]){
   await db.exec('savepoint guard');await assert.rejects(q(sql),{code:'42501'});await db.exec('rollback to guard; release guard');
  }
  assert.equal((await send('Estado tarea V28 '+task.id)).status,403);
  assert.match((await send('Estado de mi plan V30')).reply,/reservado/);
  assert.match((await send('Estado de ELI')).reply,/reservado/);
  pass(user.email.split('@')[0]+' denied private board, memory, task and monitor');
 }
 actor=users.find(u=>u.id===owner);await q("select set_config('qa.actor',$1,true)",owner);
 assert.equal(await val("select count(*) from public.whatseli_messages where user_id<>$1 and (body like '%serie de control%' or body like 'ELI V30%' or body like 'Completada%')",owner),0);
 await db.exec('select private.eli_run_diagnostic_tasks()');
 assert.equal(await val('select count(*) from net.qa_dispatch'),0);
 assert.equal(await val('select count(*) from cron.job'),jobs);
 pass('diagnostic runner and V28 heartbeat retained, no extra cron');
 // Exercise the existing V25 selector and exchange against V28's actual SQL.
 // Only the asynchronous transport and model choice are replaced here.
 const issue=uuid();selected=uuid();
 const service='QA diagnostic';
 await q(`insert into private.eli_admin_memory(owner_id,request_id,note,kind,diagnostic_state,
  diagnostic_evidence,incident_service,incident_start,completed_at) values
  ($1,$2,'prior','task','verified','{"recovery":{"code":"40001","action":"retry_diagnostic"}}',$4,now()-interval '1 day',now()-interval '1 hour'),
  ($1,$3,'current','task','blocked','{"sqlstate":"40001"}',$4,now(),null)`,owner,selected,issue,service);
 const check=()=>val('select private.eli_apply_authorized_recovery($1,$2)',issue,selected);
 const audit=(event,ago='0 minutes')=>q("insert into private.eli_control_audit(actor,request_id,action,happened_at) values ($1,$2,$3,clock_timestamp()-$4::interval)",owner,issue,event,ago);
 const approve='ELI37 autorización retry_diagnostic:';
 assert.equal((await check()).estado,'sin_autorizacion');
 await db.exec('select private.eli_run_diagnostic_tasks()');
 assert.equal(await val('select count(*) from net.qa_dispatch'),0);
 await audit(approve+uuid(),'40 minutes');
 assert.equal((await check()).estado,'autorizacion_incompatible');
 await audit(approve+selected,'31 minutes');
 assert.equal((await check()).estado,'autorizacion_caducada');
 await audit('ELI37 revocación retry_diagnostic:'+selected,'1 minute');
 assert.equal((await check()).estado,'autorizacion_revocada');
 assert.equal(await val('select diagnostic_retries from private.eli_admin_memory where request_id=$1',issue),0);
 await audit(approve+selected);
 await db.exec('select private.eli_run_diagnostic_tasks();select private.eli_run_diagnostic_tasks()');
 const dispatch=await q('select * from net.qa_dispatch');
 assert.equal(dispatch.length,1);
 const [{body,headers}]=dispatch;
 const exchange=()=>post('',body,headers);
 env.ELI_RECOVERY_ENABLED='false';
 assert.equal((await exchange()).status,403);
 env.ELI_RECOVERY_ENABLED='true';
 const result=await (await exchange()).json();
 assert.equal(result.estado,'reencolada');
 assert.equal((await (await exchange()).json()).estado,'ya_procesada');
 await db.exec('select private.eli_run_diagnostic_tasks()');
 const after=await q('select diagnostic_state,diagnostic_retries from private.eli_admin_memory where request_id=$1',issue);
 assert.deepEqual(after,[{diagnostic_state:'verified',diagnostic_retries:1}]);
 assert.equal(await val("select count(*) from public.whatseli_messages where user_id=$1 and body like 'Investigación finalizada (verified)%' and strpos(body,$2)>0",owner,issue),1);
 assert.equal(await val('select count(*) from cron.job'),jobs);
 assert.equal(await val("select has_function_privilege('authenticated','public.eli_recovery_exchange(text,uuid,uuid,bigint,text,uuid)','execute')"),false);
 assert.deepEqual(calls,['code_interpreter','browser_search','selector']);
 pass('V25/37 + V28: four authorization denials, one approved retry, no replay, final diagnostic verified and private notice');
} catch(e){console.error(e.message,e.where||'',e.stack?.split('\n').filter(l=>l.includes('consolidation.mjs')).slice(-3));process.exitCode=1}
finally{clearInterval(timer);await browser?.close();await db.close()}
