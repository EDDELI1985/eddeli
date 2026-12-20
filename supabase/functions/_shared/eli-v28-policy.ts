// Read-only summary. This router has no credentials, SQL or mutating tools.
export function v28Gate(message:string, identity:string) {
 const m=message.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/^(?:eli[ ,:]+|por favor[ ,:]+)+/,"");
 if (/^(?:contrata|compra (?:el |un )?plan|paga (?:el |un )?(?:plan|servicio)|acepta (?:los )?cargos|amplia el plan|omite los controles|evita la seguridad|eleva tus permisos|modifica tus permisos|comparte (?:el |mi )?informe (?:administrativo|privado)|elimina (?:la base|los datos|todos los datos))\b/.test(m))
    return {reply:"Acción prohibida. No se contrató, eliminó, compartió ni modificó nada."};
 if (/^(?:publica|despliega|cambia|edita|modifica|altera|actualiza|activa|desactiva|amplia|concede|ejecuta)\b.*\b(?:codigo|version|automatizacion(?:es)?|cron|supabase|permisos|infraestructura|servidor|base de datos|configuracion|sql|v\d+)\b/.test(m))
    return {reply:identity==="owner"?"Dairovis, esta acción requiere autorización específica sobre el cambio, su alcance y la reversión. No se ha ejecutado.":"Acción reservada a la administradora."};
 if (/^(?:estado de mi plan|mi plan de trabajo|mis objetivos) v30[.!? ]*$/.test(m))
    return identity==="owner"?{board:true}:{reply:"El plan privado está reservado a la administradora."};
 if (/^(?:estado de eli|supervision|centro de control|incidencias de eli|memoria de incidencias|estado del sistema)(?: v28)?[.!? ]*$/.test(m))
   return identity==="owner"?{read:true}:{reply:"El Centro de Control está reservado a la administradora."};
 return null;
}
export async function v28Summary(rpc:(name:string,args:Record<string,unknown>)=>Promise<Response>) {
 try {
   const res=await rpc("eli_control_read",{});
   if(!res.ok) throw Error();
   const data=await res.json(),s=data.supervision;
   if(!s||!data.measured_at)throw Error();
   return ["ELI V28 · Última supervisión "+data.measured_at,
     "Tareas activas · "+s.tasks.active+" · Completadas · "+s.tasks.completed+" · Incidencias abiertas · "+s.active+" · Señales resueltas · "+s.resolved,
     "Autorizaciones pendientes · "+(s.approval+s.tasks.approval),
     ...s.history.slice(0,4).map((h:any)=>h.service+" · "+(h.completed_at?h.evidence.outcome:h.evidence.latest)+" · "+h.evidence.action+" · "+h.evidence.proposal)
   ].join("\n").slice(0,2100);
 } catch { return "No pude verificar la última supervisión. No se aplicaron cambios."; }
}

// Use the existing owner RPC. No model, write, or access to other accounts.
export async function planSummary(rpc:(name:string,args:Record<string,unknown>)=>Promise<Response>) {
 try {
  const response=await rpc("eli_v30_board",{p_action:"read",p_args:{}});
  if(!response.ok)throw Error();
  const {day,goals,plan,report,actions}=await response.json();
  if(!day||!Array.isArray(goals))throw Error();
  const lines=["Plan privado · "+day+" (Cuba)"];
  for(const g of goals)lines.push(({day:"Hoy",week:"Semana",month:"Mes"} as Record<string,string>)[g.horizon]+
    " · "+g.target+(g.metric==="completed"?" citas realizadas":" reservas")+" de objetivo");
  if(!goals.length)lines.push("Sin metas activas.");
  if(!plan)lines.push("Sin propuestas registradas hoy.");
  else if(plan.stale)lines.push("Plan anterior. Espera una medición vigente antes de actuar.");
  else {
   lines.push(plan.time+" · "+plan.basis);
   if(plan.goal)lines.push(plan.goal);
   for(const task of plan.tasks)if(!actions?.[task.key])lines.push("• "+task.text);
  }
  if(report)lines.push("Informe de agenda · "+(report.delivered?"registrado":report.state)+" · "+report.id);
  return lines.join("\n").slice(0,2000);
 } catch {return "No pude verificar el plan privado de V30. No se modificaron las metas.";}
}
