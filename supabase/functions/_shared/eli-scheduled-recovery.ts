import { runAuthorizedRecovery } from "./eli-authorized-recovery.ts";
import type { Evidence, Decision } from "./eli-authorized-recovery.ts";

type Exchange = (args: Record<string, unknown>) => Promise<{estado: string; incidente?: Evidence|null}>;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export async function handleScheduledRecovery(
 request: Request,
 exchange: Exchange,
 choose: (incident: Evidence) => Promise<Decision|null>,
) {
 const proof=request.headers.get("X-ELI-Recovery-Proof")||"";
 if(request.method!=="POST"||!/^[a-f0-9]{64}$/.test(proof))
  return Response.json({estado:"no_autorizada"},{status:403});
 try{
  const {incident,ticket,expires}=await request.json();
  if(!uuid.test(incident)||!uuid.test(ticket)||!Number.isSafeInteger(expires))
   return Response.json({estado:"no_autorizada"},{status:403});
  const args={p_incident:incident,p_ticket:ticket,p_expires:expires,p_proof:proof};
  const claim=await exchange({...args,p_phase:"claim"});
  if(claim.estado!=="seleccionar")return Response.json({estado:claim.estado});
  let finished=false;
  async function finish(solution:string|null){
   const result=await exchange({...args,p_phase:"finish",p_solution:solution});
   finished=true;
   return result;
  }
  const result=await runAuthorizedRecovery(()=>Promise.resolve(claim.incidente??null),
   evidence=>choose(evidence).catch(()=>null),
   (reference,solution)=>reference===incident?finish(solution):finish(null));
  return Response.json(finished?result:await finish(null));
 }catch{
  return Response.json({estado:"no_autorizada"},{status:403});
 }
}
