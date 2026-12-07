(() => {
const root=document.querySelector('#club-eli');
if(!root)return;
const get=id=>root.querySelector('#'+id);
const adminPanel=get('fan-admin-access');
adminPanel.hidden=false;
let staffLoginRevision=0;
window.openClubAdministration=()=>{
 if(typeof currentProfile==='undefined'||currentProfile?.role!=='admin'||currentProfile.approval_status!=='approved'||typeof currentUser==='undefined'||!currentUser?.email_confirmed_at) return;
 if(!window.go('club-eli')||!root.classList.contains('active')) return;
 root.classList.add('fan-admin-mode');
 adminPanel.hidden=false;
 adminPanel.open=true;
 adminPanel.querySelector('summary').focus({preventScroll:true});
};
new MutationObserver(()=>{
 if(root.classList.contains('active')) return;
 if(!adminPanel.open&&!session&&!get('fan-login').dataset.busy)return;
 closeStaffSession();
 adminPanel.open=false;
 root.classList.remove('fan-admin-mode');
}).observe(root,{attributes:true,attributeFilter:['class']});
const key='sb_publishable_d3KzzBG8sXIz_p9YJ1jR4A_2x6xbKJb';
const base='https://zhqgtbbcnycsieqzbpro.supabase.co';
let token='',card,requestId;
const rewards={decoracion:'Decoración en dos uñas',detalle:'Detalle de 3 sellos',descuento:'5 % de descuento',final:'Decoración especial en dos uñas'};
const milestones={1:'Acceso anticipado a turnos',3:'Detalle en uñas, pestañas o cabello',6:'5 % de descuento',9:'Decoración especial en dos uñas'};
const catalog=[
['unas','Uñas',[['Semipermanente uñas cortas',350],['Semipermanente uñas largas',500],['Semipermanente en pies',500],['Pedicura + Gelish',800],['Acrílicas #1 al #3',1500],['Acrílicas #4 al #6',1800],['Acrílicas #7 al #9',2000],['Acrílicas XXL',2500],['Acripie',1000]]],
['pestanas','Pestañas',[['Lifting',2800],['Retiro',600],['Efecto Clásico',2000],['Efecto Rímel',3000],['Efecto 2D',3600],['Efecto 3D',4000],['Efecto 4D',4600],['Efecto 5D',5000],['Wispy',4800]]],
['cejas','Cejas',[['Laminado de Cejas',2000],['Tinte Henna',1800],['Laminado + Tinte',3800],['Perfilación con Cera',600],['Perfilación sin Cera',300]]],
['depilacion','Depilación',[['Axila Femenina',500],['Axila Masculina',700],['Bozo y Barbilla',500],['Bozo y Barbilla Masculina',1000]]],
['decoraciones','Decoraciones',[['Ojo de Gato',500],['Cromado',500],['Gel de Construcción',250],['Relieve',250],['Flores y Piedrería',300]]],
['peluqueria','Cabello',[['Lavado, Secado y Planchado',800],['Solo Planchado',200],['Lavado',200]]],
['podologia','Podología',[['Servicio Completo',700]]]];
const prices=new Map();
for(const [id,label,items] of catalog){
 const group=document.createElement('optgroup');group.label=label;
 for(const [name,price] of items){const value=id+'|'+name;prices.set(value,price);group.append(new Option(name,value));}
 get('fan-service').append(group);
}
async function api(path,body,access){
 const headers={apikey:key,'Content-Type':'application/json'};
 if(access)headers.Authorization='Bearer '+access;
 const response=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const data=await response.json();
 if(!response.ok)throw Error(data.message||data.msg||data.error_description||'No se pudo completar la operación.');
 return data;
}
const rpc=(name,body,access)=>api('/rest/v1/rpc/club_'+name,body,access);
const say=(message,id='fan-status')=>{get(id).textContent=message;};
const buttonFeedbackTimers=new WeakMap();
const buttonFeedbackLabels=new WeakMap();
const actionAnnouncement=document.createElement('span');
actionAnnouncement.setAttribute('role','status');
actionAnnouncement.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
root.append(actionAnnouncement);
function reportButton(button,message,temporary=true){
 if(!button)return;
 clearTimeout(buttonFeedbackTimers.get(button));
 if(!buttonFeedbackLabels.has(button))buttonFeedbackLabels.set(button,button.textContent);
 button.textContent=message;
 actionAnnouncement.textContent=message;
 if(temporary)buttonFeedbackTimers.set(button,setTimeout(()=>resetButton(button),3500));
}
function resetButton(button){
 if(!button||!buttonFeedbackLabels.has(button))return;
 clearTimeout(buttonFeedbackTimers.get(button));
 button.textContent=buttonFeedbackLabels.get(button);
}
const submitMessages={
 'fan-request':['Preparando solicitud…','✓ Solicitud preparada','No se pudo preparar · Reintentar'],
 'fan-verify':['Verificando carnet…','✓ Carnet verificado','No se pudo verificar · Reintentar'],
 'fan-visit':['Confirmando visita…','✓ Visita confirmada','No se pudo confirmar · Reintentar']
};
function submit(id,action,status='fan-status'){
 get(id)?.addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget;
  if(form.dataset.busy)return;
  form.dataset.busy='true';
  const buttons=[...form.querySelectorAll('button')];
  const messages=submitMessages[id];
  const submitter=event.submitter||buttons[0];
  buttons.forEach(button=>button.disabled=true);say('Un momento…',status);
  if(messages)reportButton(submitter,messages[0],false);
  try{
   const result=await action(form.elements);
   if(messages){
    if(result===false)resetButton(submitter);
    else reportButton(submitter,messages[1]);
   }
  }catch(error){
   say(error.message,status);
   if(messages)reportButton(submitter,messages[2]);
  }
  finally{delete form.dataset.busy;buttons.forEach(button=>button.disabled=false);}
 });
}
function refreshPrices(){
 const select=get('fan-service'),price=prices.get(select.value),options=get('fan-reward'),prior=options.value;
 const category=select.value.split('|')[0];
 options.replaceChildren(new Option('Ninguno',''));
 const available={decoracion:category==='unas'&&card?.decoration,detalle:['unas','pestanas','peluqueria'].includes(category)&&card?.detail_rewards,descuento:category&&card?.discount,final:category==='unas'&&card?.final_rewards};
 for(const [name,label] of Object.entries(rewards))if(available[name]>0)options.add(new Option(label,name));
 if([...options.options].some(option=>option.value===prior))options.value=prior;
 say(price===undefined?'':'Precio '+price.toFixed(2)+' CUP · Descuento por reserva '+(price*.05).toFixed(2)+' CUP · Total '+(price*.95).toFixed(2)+' CUP','fan-price');
}
function show(data,value){
 if(!data)throw Error('No encontramos una tarjeta con ese código.');
 card=data;token=value;
 try{localStorage.setItem('eddeli.club.card',value);}catch{}
 get('fan-identify').hidden=true;get('fan-member').hidden=false;
 updatePublicClub();
 say(data.name+' · Socia n.º '+data.id,'fan-name');
 const total=data.stamps9??data.stamps;
 stampCells.forEach((cell,index)=>{
  const earned = index < total;
  cell.classList.toggle('fan-earned',earned);
  cell.textContent = earned ? '✓' : String(index+1);
  cell.setAttribute('aria-label','Sello '+(index+1)+(earned?' confirmado':' pendiente'));
 });
 say(total+' de 9 sellos'+(total===9?' · Tarjeta completa':''),'fan-progress');
 renderDetailedCard(data,total);
 const counts=[['decoracion',data.decoration],['detalle',data.detail_rewards],['descuento',data.discount],['final',data.final_rewards]];
 const available=counts.filter(pair=>pair[1]>0).map(([code,count])=>rewards[code]+' × '+count);
 const benefits = available.join(' · ')||'Todavía no tienes premios disponibles.';
 say(benefits,'fan-benefits');
 cardBenefits.textContent = total >= 1 ? 'Acceso anticipado a turnos. ' + benefits : benefits;
 vipBenefits.textContent = cardBenefits.textContent;
 get('fan-private').value='';refreshPrices();loadPhoto(value);say('Tarjeta actualizada.');
 const next=publicReturn||(activeView.startsWith('guest-')?activeView.slice(6):null);
 publicReturn=null;
 if(next==='academy')academyButton.click();
 else if(next)openMemberView(next,false);
}
async function load(value){show(await rpc('card',{p_token:value}),value);}
const recoveryCode = get('fan-recover').elements.code;
recoveryCode.removeAttribute('pattern');
recoveryCode.removeAttribute('maxlength');
submit('fan-recover', async fields => {
 const code = fields.code.value.replace(/\s/g, '').toLowerCase();
 if (!/^[0-9a-f]{64}$/.test(code)) {
  throw Error('Pega el código privado de 64 caracteres que guardaste desde tu tarjeta. Si tienes una invitación, abre «Tengo una invitación».');
 }
 await enterClubAccount(code);
});
const invitationInput=get('fan-join').elements.invite;
invitationInput.removeAttribute('pattern');
invitationInput.removeAttribute('maxlength');
invitationInput.placeholder='Pega el enlace o el código de invitación';
function parseInvitation(value) {
 const raw=value.trim();
 const match=raw.match(/^(?:https:\/\/[^\s#]+#(?:inscripcion-club|invita-club-eli)=)?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i);
 return match?.[1].toLowerCase();
}
submit('fan-join',async fields=>{
 const invitation=parseInvitation(fields.invite.value);
 if(!invitation)throw Error('Pega el enlace de invitación completo que te envió el salón o copia el código que aparece al final del enlace.');
 if(!fields.photo)throw Error('Recarga EDDELI para abrir el formulario actualizado.');
 const photo=await prepareProfilePhoto(fields.photo.files[0]);
 const pending='eddeli.club.pending.'+invitation;
 let secret=localStorage.getItem(pending);
 if(!secret){secret=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem(pending,secret);}
 show(await rpc('join_with_profile',{p_invitation:invitation,p_given:fields.given.value,p_family:fields.family.value,p_token:secret,p_photo:photo}),secret);
 localStorage.removeItem(pending);fields.invite.form.reset();
});
submit('fan-password-login',async fields=>{
 const value=await rpc('login_password',{p_member:fields.member.value,p_password:fields.password.value});
 fields.password.value='';
 if(!value)throw Error('Revisa el número de socia y la contraseña. Si has hecho varios intentos, espera 15 minutos.');
 await enterClubAccount(value);
});
async function enterClubAccount(value){
 const resumeAcademy=publicReturn==='academy';
 if(resumeAcademy)publicReturn=null;
 try{await load(value);}
 catch(error){
  if(resumeAcademy)publicReturn='academy';
  throw error;
 }
 await finishClubAccess(value);
 if(resumeAcademy&&token===value)academyButton.click();
}
async function finishClubAccess(value){
 try{await linkPendingClubBooking(value);}
 catch(error){
  if(token!==value)return;
  if(!isStampEntry){say(error.message);return;}
 }
 if(token===value&&isStampEntry)await claimSalonStamp();
}
async function linkPendingClubBooking(value){
 const booking=latestGuestBooking;
 if(!booking||!value||token!==value)return false;
 const linked=await rpc('link_booking_card',{p_id:booking.id,p_proof:booking.proof,p_token:value});
 if(linked!==true)throw Error('No se pudo vincular la cita.');
 if(booking===latestGuestBooking&&token===value)rememberGuestBooking(null);
 return true;
}
let resetCredentials;
submit('fan-password-reset',async fields=>{
 if(!resetCredentials)throw Error('El enlace ya no está disponible.');
 if(fields.password.value!==fields.confirm.value)throw Error('Las contraseñas deben coincidir.');
 await rpc('reset_password',{...resetCredentials,p_password:fields.password.value});
 resetCredentials=null;
 fields.password.form.reset();
 get('fan-password-reset').hidden=true;
 say('Contraseña guardada. Ya puedes entrar con tu número de socia.');
});
get('fan-refresh').onclick=async event=>{
 const button=event.currentTarget;
 const value=token;
 if(!value||button.disabled)return;
 const previous=card?.stamps9??card?.stamps;
 button.disabled=true;
 reportButton(button,'Actualizando sellos…',false);
 try{
  const updated=await refreshClubCard(value);
  if(!updated){resetButton(button);return;}
  const current=updated.stamps9??updated.stamps;
  reportButton(button,(current===previous?'Al día':'✓ Sellos actualizados')+' · '+current+' de 9');
 }catch(error){
  if(value===token){
   say(error.message);
   reportButton(button,'No se pudo actualizar · Reintentar');
  }else resetButton(button);
 }finally{button.disabled=false;}
};
async function refreshClubCard(value){
 if(!value||value!==token)return null;
 const updated=await rpc('card',{p_token:value});
 if(value!==token)return null;
 show(updated,value);
 return updated;
}
get('fan-signout').onclick=()=>{
 openMemberView('menu',false);
 contact.reset();
 contact.elements.photo.onchange();
 createPassword.reset();
 recovery.open=false;
 revealCode.textContent='Mostrar código';
 recoveryCodeField.type='password';
 inspirationStatus.textContent = '';
 quizResult.textContent = '';
 pollStatus.textContent = '';
 clearTimeout(stampDetailTimer);
 selectCardStamp(null);
 token='';card=null;requestId=undefined;profileRevision++;displayPhoto(null);photoForm.reset();localStorage.removeItem('eddeli.club.card');
 publicReturn=null;latestGuestBooking=null;get('fan-member').hidden=false;get('fan-identify').hidden=true;updatePublicClub();openMemberView('menu',false);resetPublicBooking();
 get('fan-private').value='';clearPostal();say('');
};
get('fan-service').onchange=refreshPrices;
get('fan-request').oninput=()=>{requestId=undefined;clearPostal();};
submit('fan-request',async fields=>{
 const value=fields.service.value,price=prices.get(value);
 if(!profileReady)throw Error('Completa tu perfil con foto antes de solicitar una cita.');
 if(!card||price===undefined)throw Error('Elige un servicio.');
 requestId ||= crypto.randomUUID();
 const preference=fields.preference.value.trim(),reward=fields.reward.value;
 const requestCardToken=token;

 const preparedId=requestId;
 clearPostal();
 const saved=await rpc('request_verified',{p_token:requestCardToken,p_id:preparedId,p_service:value,p_preference:preference,p_reward:reward||null});
 if(token!==requestCardToken||requestId!==preparedId)return false;
 let postalCard;
 try {
  postalCard=await makePostal({name:saved.name,id:saved.member},saved.service.split('|')[1],saved.preference,saved.reward,saved.price,saved.photo);
 } catch { throw Error('La solicitud quedó registrada. Pulsa Preparar solicitud para volver a generar el carnet.'); }
 if(token!==requestCardToken||requestId!==preparedId)return false;
 postalFile=new File([postalCard.blob],'Club-ELI-cita-'+saved.reference+'.jpg',{type:postalCard.blob.type});
 postalReference.textContent='Referencia del carnet: '+saved.reference;
 postalUrl=URL.createObjectURL(postalFile);
 downloadPostal.href=postalUrl;
 downloadPostal.download=postalFile.name;
 share.href='https://wa.me/393509537237?text='+encodeURIComponent([...postalCard.lines,postalReference.textContent].join('\n'));
 preview.src=postalUrl;postal.hidden=false;
 say('');
});
let session='';
let requestsForStaff=[];
let visibleRequestId;
function renderStaffRequest(){
 const list=get('fan-requests');
 const total=requestsForStaff.length;
 if(!total){list.replaceChildren();say('No hay solicitudes pendientes.','fan-request-count');return;}
 const position=Math.max(0,requestsForStaff.findIndex(request=>request.id===visibleRequestId));
 const request=requestsForStaff[position];
 const row=document.createElement('li');
 const heading=document.createElement('strong');
 heading.textContent=request.name+' · Socia '+request.member;
 const service=document.createElement('p');
 service.textContent='Servicio: '+(request.service.split('|')[1]||request.service);
 row.append(heading,service);
 if(request.preference||request.reward){
  const details=document.createElement('p');
  details.textContent=[request.preference&&'Turno preferido: '+request.preference,request.reward&&'Premio solicitado: '+(rewards[request.reward]||request.reward)].filter(Boolean).join(' · ');
  row.append(details);
 }
 const loadButton=document.createElement('button');
 loadButton.type='button';loadButton.textContent='Cargar solicitud';
 loadButton.onclick=()=>{
  const fields=get('fan-visit').elements;
  fields.member.value=request.member;fields.reference.value='club-'+request.id;
  fields.service.value=request.service;fields.reward.value='';
  say('Solicitud cargada: '+request.name+' · Socia '+request.member,'fan-admin-status');
  fields.service.focus();
 };
 row.append(loadButton,document.createTextNode(' '),profileButton(request.member),clubButton('Verificar carnet',()=>{
  if(!get('fan-verify'))return;
  get('fan-verify').elements.reference.value=request.id;
  get('fan-verify').requestSubmit();
 }));
 if(total>1){
  const controls=document.createElement('nav');controls.setAttribute('aria-label','Cambiar solicitud');
  controls.style.cssText='display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.6rem';
  for(const [step,label] of [[-1,'Anterior'],[1,'Siguiente']]){
   const button=document.createElement('button');button.type='button';button.textContent=label;
   button.onclick=()=>{
    visibleRequestId=requestsForStaff[(position+step+total)%total].id;
    renderStaffRequest();
    list.querySelectorAll('nav button')[step===-1?0:1]?.focus();
   };
   controls.append(button);
  }
  row.append(controls);
 }
 list.replaceChildren(row);
 say('Solicitud '+(position+1)+' de '+total+' pendientes','fan-request-count');
}
let staffAccountRevision=0;
async function showStaffAccount(member,reset=false){
 const access=session;
 const panel=get('fan-staff-account');
 if(!access||!panel)return;
 const revision=++staffAccountRevision;
 closeOwnerMember();
 try{
  const account=await rpc('staff_account',{p_member:member,p_reset:reset},access);
  if(access!==session||revision!==staffAccountRevision)return;
  panel.replaceChildren();
  if(!account){say('No encontramos esta cuenta.','fan-admin-status');return;}
  panel.append(
   clubText('h3',account.name+' · Socia n.º '+account.member),
   clubText('p','Alta: '+new Date(account.joined).toLocaleDateString('es')),
   clubText('p','Teléfono: '+(account.phone||'Sin indicar')),
   clubText('p','Correo: '+(account.email||'Sin indicar')),
   clubText('p',account.has_password?'Contraseña configurada':'Contraseña pendiente'),
   profileButton(account.member)
  );
  if(account.has_password)panel.append(clubButton('Generar enlace de restablecimiento',()=>showStaffAccount(account.member,true)));
  if(account.reset){
   const link=new URL(location.pathname,location.origin);
   link.hash='club-restablecer='+account.member+'.'+account.reset;
   const label=clubText('label','Enlace de un solo uso (24 horas)');
   const input=document.createElement('input');
   input.readOnly=true;
   input.value=link.href;
   label.append(input);
   panel.append(label);
   input.select();
  }
  say('','fan-admin-status');
 }catch(error){if(access===session&&revision===staffAccountRevision)say(error.message,'fan-admin-status');}
}
async function staffLists(){
 const access=session;
 const [members,requests,canManage]=await Promise.all([
  rpc('staff_members',{},access),
  rpc('staff_requests',{},access),
  rpc('can_manage_memberships',{},access).catch(()=>false)
 ]);
 if(access!==session)return;
 say(members.length+' socias registradas','fan-count');
 get('fan-members').replaceChildren(...members.map(member=>{
  const row=document.createElement('li');const next=Object.keys(milestones).map(Number).find(n=>n>member.stamps);
  row.textContent=member.name+' · Socia '+member.id+' · '+member.stamps+'/9'+(next-member.stamps===1?' · A 1 sello del próximo premio':'');row.append(document.createTextNode(' '),clubButton('Ver cuenta de socia',()=>showStaffAccount(member.id)));
  if(canManage===true){
   const detailButton=clubButton('Ver como socia',()=>showOwnerMember(member.id,detailButton));
   row.append(document.createTextNode(' '),detailButton);
  }
  return row;
 }));
 requestsForStaff=requests;
 if(!requests.some(request=>request.id===visibleRequestId))visibleRequestId=requests[0]?.id;
 renderStaffRequest();
 let panel=get('fan-public-requests');
 if(!panel){panel=document.createElement('section');panel.id='fan-public-requests';get('fan-requests').after(panel);}
 panel.replaceChildren(clubText('h3','Reservas de la nueva sección'));
 try{
  const rows=await rpc('staff_bookings_with_stamp',{},access);
  if(access!==session)return;
  const list=document.createElement('ul');
  for(const row of rows){
   const stampStatus=row.stamp_scanned?'Sello acreditado por QR':row.paid?'Sello acreditado':
    row.member_id?'Sello pendiente de escaneo':'Pendiente de vincular a una tarjeta';
   const item=clubText('li',[row.code,row.name,row.phone,row.service.split('|').pop(),row.requested_date,row.requested_time.slice(0,5),Number(row.total).toFixed(2)+' CUP',stampStatus].join(' · '));
   if(row.member_id&&!row.paid&&!row.stamp_scanned){
    item.append(clubButton('Cargar pago manual',()=>{
     const f=get('fan-visit').elements;f.member.value=row.member_id;f.reference.value=row.code;
     const value=row.service.replace(/^cabello\|/,'peluqueria|');
     if(!Array.from(f.service.options).some(o=>o.value===value))f.service.add(new Option(row.service.split('|').pop(),value));
     f.service.value=value;f.reward.value='';f.service.focus();
    }));
   }
   list.append(item);
  }
  const qr=document.createElement('img');
 qr.src='./club-qr-salon.svg';qr.alt='QR para desbloquear un sello en EDDELI';qr.width=180;qr.height=180;
 const qrLink=clubText('a','Abrir QR para imprimir');
 qrLink.href=qr.src;qrLink.target='_blank';qrLink.rel='noopener';
 panel.append(clubText('p','Pide a la clienta que escanee este QR con su teléfono el día de su cita para acreditar el sello.'),qr,qrLink,
  rows.length?list:clubText('p','Sin nuevas reservas.'));
 }catch{if(access===session)panel.append(clubText('p','No se pudieron consultar las reservas nuevas. Pulsa Actualizar listados.'));}
}
submit('fan-login',async fields=>{
 const revision=++staffLoginRevision;
 const credentials={email:fields.email.value.trim(),password:fields.password.value};
 fields.password.value='';
 try{
  const login=await api('/auth/v1/token?grant_type=password',credentials);
  if(revision!==staffLoginRevision)return;
  if(!login.access_token||await rpc('is_staff',{},login.access_token)!==true)throw Error('Acceso reservado al equipo del club.');
  if(revision!==staffLoginRevision||!root.classList.contains('active'))return;
  session=login.access_token;
  root.classList.add('fan-admin-mode');
  get('fan-login').hidden=true;get('fan-staff').hidden=false;
  await staffLists();
  if(revision===staffLoginRevision)say('Sesión iniciada.','fan-admin-status');
 }catch(error){
  if(revision===staffLoginRevision)throw error;
 }
},'fan-admin-status');
submit('fan-verify',async fields=>{
 const result=get('fan-verification');
 result.replaceChildren();
 const reference=fields.reference.value.trim().replace(/^(?:Referencia del carnet:\s*|club-)/i,'');
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(reference))throw Error('Escribe la referencia completa del carnet.');
 const access=session;
 const record=await rpc('staff_verify_request',{p_id:reference},access);
 if(!access||access!==session)return false;
 if(!record)throw Error('No encontramos una solicitud con esa referencia.');
 const items=[
  'Referencia: '+record.reference,
  record.name+' · Socia n.º '+record.member,
  'Servicio: '+(record.service.split('|')[1]||record.service),
  'Turno solicitado: '+(record.preference||'Sin preferencia'),
  'Premio solicitado: '+(rewards[record.reward]||'Ninguno'),
  record.paid?'Visita pagada registrada':'Solicitud sin visita pagada registrada'
 ];
 if(record.legacy)items.push('Solicitud anterior a la verificación del carnet.');
 else items.push('Precio original: '+Number(record.price).toFixed(2)+' CUP','Total de la reserva: '+Number(record.total).toFixed(2)+' CUP');
 const list=document.createElement('ul');
 list.append(...items.map(item=>clubText('li',item)));
 result.append(clubText('h3','Datos registrados por EDDELI'),list);
 if(record.photo){
  const photo=document.createElement('img');
  photo.alt='Foto registrada con la solicitud';
  photo.src=record.photo;
  photo.width=photo.height=88;
  result.append(photo);
 }
 say('','fan-admin-status');
},'fan-admin-status');
function closeStaffSession(){
 staffLoginRevision++;
 staffAccountRevision++;
 closeOwnerMember();
 root.classList.remove('fan-admin-mode');
 get('fan-staff-account')?.replaceChildren();
 get('fan-verification')?.replaceChildren();get('fan-verify')?.reset();
 session='';requestsForStaff=[];visibleRequestId=undefined;get('fan-staff').hidden=true;get('fan-login').hidden=false;
 get('fan-members').replaceChildren();get('fan-requests').replaceChildren();get('fan-public-requests')?.replaceChildren();get('fan-invite-url').value='';get('fan-visit').reset();say('Sesión cerrada.','fan-admin-status');
}
get('fan-exit').onclick=()=>{
 closeStaffSession();
 adminPanel.querySelector('summary').focus();
};
get('fan-staff-refresh').onclick=async event=>{
 const button=event.currentTarget;
 const access=session;
 if(!access||button.disabled)return;
 button.disabled=true;
 reportButton(button,'Actualizando listados…',false);
 try{
  await staffLists();
  if(access===session)reportButton(button,'✓ Listados actualizados');
  else resetButton(button);
 }catch(error){
  if(access===session){
   say(error.message,'fan-admin-status');
   reportButton(button,'No se pudo actualizar · Reintentar');
  }else resetButton(button);
 }finally{button.disabled=false;}
};
get('fan-invite').onclick=async event=>{
 const button=event.currentTarget;button.disabled=true;const access=session;
 reportButton(button,'Generando invitación…',false);
 try{
  const invitation=await rpc('invite',{},access);
  if(access!==session){resetButton(button);return;}
  const link=new URL(location.pathname,location.origin);link.hash='inscripcion-club='+invitation;
  get('fan-invite-url').value=link.href;say('Invitación lista. Copia el enlace para compartirlo.','fan-admin-status');
  reportButton(button,'✓ Invitación lista');
 }catch(error){
  say(error.message,'fan-admin-status');
  reportButton(button,'No se pudo generar · Reintentar');
 }finally{button.disabled=false;}
};
const staffService=get('fan-visit').elements.service;
staffService.replaceChildren(...Array.from(get('fan-service').children).map(option=>option.cloneNode(true)));
for(const [value,label] of Object.entries(rewards))get('fan-visit').elements.reward.add(new Option(label,value));
submit('fan-visit',async fields=>{
 const result=await rpc('record_visit',{p_member:fields.member.value,p_reference:fields.reference.value,p_service:fields.service.value,p_reward:fields.reward.value||null},session);
 fields.reference.value='';fields.reward.value='';
 say('Visita registrada para '+result.name+' · '+result.stamps9+'/9 sellos.','fan-admin-status');
 try{await staffLists();}catch{say('Visita registrada. Actualiza los listados para ver el cambio.','fan-admin-status');}
},'fan-admin-status');

const profile = document.createElement('section');
profile.innerHTML = '<h3>Mi perfil de socia</h3><p>Sube una foto reciente de tu rostro en la que se te vea bien. El salón la usa para reconocer a la titular cuando llega a una cita y evitar que alguien use su tarjeta haciéndose pasar por ella. Tu foto queda en tu tarjeta y la puede consultar el personal autorizado. Tú decides si la adjuntas a tu mensaje de WhatsApp.</p><img alt="Foto de perfil de la socia" width="88" height="88" hidden><form><label>Nombre<input name="given" required maxlength="80" autocomplete="given-name"></label><label>Apellidos<input name="family" required maxlength="80" autocomplete="family-name"></label><label>Foto de perfil<input name="photo" type="file" accept="image/*" required></label><button>Guardar mi perfil</button></form><p role="status"></p>';
get('fan-name').after(profile);
const photoForm = profile.querySelector('form');
const photoStatus = profile.querySelector('[role=status]');
const avatar = profile.querySelector('img');
avatar.style.cssText = 'object-fit:cover;border-radius:50%;border:2px solid #b887a2';
const appointment = get('fan-request').closest('details');
const member = get('fan-member');
 let publicReturn=null;
 const publicBooking=document.createElement('div');
 const publicAccess=get('fan-identify');
const menu = document.createElement('div');
menu.className = 'fan-dashboard';
const title = get('club-eli-title');
const brand = document.createElement('p');
brand.className = 'fan-brand';
const brandMark = document.createElement('img');
brandMark.src = './icon.svg';
brandMark.alt = '';
brandMark.width = brandMark.height = 36;
brand.append(brandMark, 'EDDELI');
title.before(brand);

const welcome = document.createElement('header');
welcome.className = 'fan-welcome';
const greeting = document.createElement('h2');
greeting.textContent = '¡Bienvenida, socia!';
const membership = document.createElement('p');
membership.textContent = 'Miembro del Club ELI';
welcome.append(greeting,get('fan-name'),membership);

const loyalty = document.createElement('section');
loyalty.className = 'fan-loyalty';
const loyaltyTitle = document.createElement('h3');
loyaltyTitle.textContent = 'Sellos del Club';
const overviewStamps = document.createElement('ol');
overviewStamps.className = 'fan-overview-stamps';
overviewStamps.setAttribute('aria-label','Los nueve sellos del Club');
const stampCells = Array.from({length:9},(_,index)=>{
 const cell = document.createElement('li');
 cell.textContent = String(index+1);
 overviewStamps.append(cell);
 return cell;
});
const firstStampHelp=clubText('p','Para desbloquear tu primer sello, registra tu cuenta y escanea el QR con la administradora después del pago.');
loyalty.append(loyaltyTitle,overviewStamps,firstStampHelp,get('fan-progress'));

const design = document.createElement('style');
design.textContent = `
#club-eli .fan-brand,#club-eli-title{text-align:center}
#club-eli .fan-brand{color:#77511e;font-size:.75rem;font-weight:750;letter-spacing:.2em;margin:1rem 0 .4rem}
#club-eli-title{font-size:clamp(1.9rem,6vw,3.1rem);line-height:1.04;margin:.35rem 0}
#club-eli .fan-dashboard{display:grid;gap:1rem}
#club-eli .fan-welcome{text-align:center}
#club-eli .fan-welcome h2{font:700 clamp(1.35rem,4vw,1.8rem) Georgia,serif;margin:.15rem 0 .35rem}
#club-eli .fan-welcome p{margin:.25rem 0;font-size:.9rem}
#club-eli .fan-loyalty{background:linear-gradient(140deg,#ffe5ef,#fff8eb);border:1px solid #c49a55;border-radius:18px;padding:clamp(.55rem,3vw,1.25rem);text-align:center}
#club-eli .fan-loyalty h3{color:#74284e;font-family:Georgia,serif;margin:.2rem 0 .75rem}
#club-eli .fan-loyalty p{margin:.7rem 0 .1rem;font-weight:700}
#club-eli .fan-overview-stamps{display:grid;grid-template-columns:repeat(9,minmax(0,2.7rem));justify-content:center;gap:clamp(2px,1vw,8px);margin:0;padding:0;list-style:none}
#club-eli .fan-overview-stamps li{display:grid;place-items:center;aspect-ratio:1;border-radius:50%;border:1px solid #b38b49;background:#fffaf2;color:#65451e;font-size:clamp(.68rem,2.4vw,1rem);font-weight:700}
#club-eli .fan-overview-stamps .fan-earned{background:#84375d;color:white;border-color:#84375d}
#club-eli .fan-dashboard nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(4px,1.4vw,10px)}
#club-eli .fan-dashboard nav button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.2rem;min-width:0;min-height:4.25rem;padding:.35rem .15rem;margin:0;background:#fff6fa;border:1px solid #deb7c8;color:#632846;font-size:clamp(.68rem,2.7vw,.9rem);line-height:1.2;overflow-wrap:anywhere}
#club-eli .fan-dashboard nav button:enabled:hover{background:#f8dfec;border-color:#b38b49}
#club-eli .fan-dashboard nav button span{color:#785522;font-size:1.25rem}
#club-eli .fan-dashboard #fan-signout{justify-self:center}

#club-eli .fan-detailed-card{position:relative;isolation:isolate;overflow:hidden;display:grid;gap:.85rem;padding:clamp(.7rem,4vw,1.8rem);color:#fff1df;background:radial-gradient(ellipse at top right,#7b2a49,transparent 65%),linear-gradient(145deg,#51192f,#340f20);border:1px solid #d69c6e;border-radius:22px;box-shadow:inset 0 0 0 3px #3e1324,0 8px 20px #4d203025;margin:.75rem 0}
#club-eli .fan-card-flower{width:clamp(7rem,30%,12rem);position:absolute;right:-.8rem;top:-1.2rem;z-index:-1;color:#e1a77e;opacity:.48;fill:none;stroke:currentColor;stroke-width:1.25}
#club-eli .fan-card-brand{text-transform:uppercase;letter-spacing:.17em;color:#f5c598;font:700 .72rem Georgia,serif;margin:0}
#club-eli .fan-card-name{font:italic 700 clamp(1.2rem,5vw,2rem) Georgia,serif;margin:0;overflow-wrap:anywhere}
#club-eli .fan-detailed-card #fan-stamps{gap:clamp(.2rem,1.7vw,1rem);margin:0}
#club-eli .fan-detailed-card #fan-stamps li{background:none;border:0;padding:0;min-width:0}
#club-eli .fan-stamp-button{display:flex;align-items:center;flex-direction:column;gap:.4rem;width:100%;height:100%;margin:0;border:1px solid transparent;background:none;color:#fff1df;padding:.35rem .12rem;border-radius:10px}
#club-eli .fan-stamp-button:hover,#club-eli .fan-stamp-button[aria-pressed="true"]{border-color:#e8b38c;background:#fff4da14}
#club-eli .fan-stamp-button:focus-visible{outline-color:#fff1df}
#club-eli .fan-stamp-medal{display:grid;place-items:center;inline-size:clamp(2.55rem,12vw,4.8rem);aspect-ratio:1;box-sizing:border-box;color:#f7c09a;border:2px solid #dfa57b;border-radius:36% 44% 36% 44%;box-shadow:0 3px 6px #19081377}
#club-eli .fan-milestone .fan-stamp-medal{outline:1px solid #e7ad82;outline-offset:2px}
#club-eli .fan-earned .fan-stamp-medal{color:#4c1628;background:linear-gradient(140deg,#ffe2bf,#db9b72 70%,#efbf95);border-color:#ffdbb5}
#club-eli .fan-stamp-medal svg{width:62%;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
#club-eli .fan-stamp-label{font-size:clamp(.7rem,2.6vw,.9rem);line-height:1.2;overflow-wrap:anywhere}
#club-eli .fan-card-count{margin:0;font:700 1rem Georgia,serif}
#club-eli .fan-detailed-card progress{width:100%;height:.52rem;color:#e6a378;accent-color:#e6a378;border:0;border-radius:2rem;background:#270c18;overflow:hidden}
#club-eli .fan-detailed-card progress::-webkit-progress-bar{background:#270c18}
#club-eli .fan-detailed-card progress::-webkit-progress-value{background:#e6a378;border-radius:2rem}
#club-eli .fan-detailed-card progress::-moz-progress-bar{background:#e6a378;border-radius:2rem}
#club-eli #fan-activate-booking-card{display:grid;gap:.8rem;margin:1rem 0;padding:1rem;border:1px solid #e1b996;border-radius:16px;background:#fff7f9}
#club-eli #fan-activate-booking-card label{display:grid;gap:.3rem;font-weight:600}
#club-eli #fan-activate-booking-card input{width:100%;min-height:44px}
#club-eli #fan-activate-booking-card button{min-height:46px;color:#fff;background:#7d3355;border:1px solid #bd926c;border-radius:12px}
#club-eli .fan-next-benefit{padding:.75rem .9rem;border:1px solid #e1b996;border-radius:12px;background:#fff8eb}
#club-eli #fan-stamps .fan-stamp-button{display:grid;place-items:center}
#club-eli #fan-stamps .fan-stamp-face,#club-eli #fan-stamps .fan-stamp-inline{grid-area:1/1;display:grid;justify-items:center;gap:.35rem;width:100%;min-width:0}
#club-eli #fan-stamps .fan-stamp-inline{visibility:hidden;overflow-wrap:anywhere;font-size:clamp(.7rem,2.6vw,.9rem);line-height:1.2}
#club-eli #fan-stamps .fan-stamp-inline small{font-size:.85em}
#club-eli #fan-stamps .fan-stamp-button[aria-pressed="true"] .fan-stamp-face{visibility:hidden}
#club-eli #fan-stamps .fan-stamp-button[aria-pressed="true"] .fan-stamp-inline{visibility:visible}

`;
root.append(design);
const back = document.createElement('button');
back.type = 'button';
back.textContent = 'Volver al Club';
const views = new Map([['menu', menu]]);
let activeView = 'menu';
const menuButtons = new Map();
function openMemberView(name, focus = true) {
 if(!token&&['card','profile','rewards','offers'].includes(name))name='guest-'+name;
 if(name.startsWith('guest-')&&token)name=name.slice(6);
 if(name==='guest-profile')updateGuestProfile();
 if(!views.has(name))return;
 publicAccess.hidden=true;member.hidden=false;
 if(name==='appointment'&&!publicBooking.firstChild)resetPublicBooking();
 const previous = activeView;
 if(previous==='card'&&name!=='card'){
  clearTimeout(stampDetailTimer);
  selectCardStamp(null);
 }
 activeView = name;
 if(name==='menu'&&root.classList.contains('active')&&!profileCarouselLoaded)void loadPublicProfiles();
 for (const [key, view] of views) view.hidden = key !== name;
 back.hidden = name === 'menu';
 if (!focus) return;
 const priorMenu=previous.replace(/^guest-/,'');
 const target = name === 'menu' ? (['academy','academy-entry','academy-status'].includes(priorMenu)?academyPreviewButton:menuButtons.get(priorMenu)) : views.get(name).firstElementChild;
 target?.focus({preventScroll:true});
}
back.onclick = () => openMemberView('menu');
const menuGrid = document.createElement('nav');
menuGrid.setAttribute('aria-label','Menú de socia');
const cover = document.createElement('img');
cover.className = 'fan-salon-cover';
cover.alt = 'La dueña de Eli Beauty Studio junto al letrero dorado del salón';
cover.width = 1080;
cover.height = 867;
cover.decoding = 'async';
if (window.ELIClubBooking?.coverImage) cover.src = window.ELIClubBooking.coverImage;
else cover.hidden = true;
const profileCarousel=document.createElement('section');
profileCarousel.className='fan-public-profiles';
const profileHeading=clubText('h3','Personas del Club');
profileHeading.id='fan-people-title';
profileCarousel.setAttribute('aria-labelledby',profileHeading.id);
const peopleDirectory=clubText('a','Ver Comunidad');
peopleDirectory.href='./comunidad.html#descubrir';
const profileHeader=document.createElement('header');
profileHeader.append(profileHeading,peopleDirectory);
const profileList=document.createElement('ul');
profileList.className='fan-profile-list';
profileList.tabIndex=0;
profileList.setAttribute('aria-label','Desliza para explorar los perfiles del Club');
profileList.hidden=true;
const profileListStatus=clubStatus();
const profileNext=clubButton('Ver más perfiles',loadPublicProfiles);
profileNext.hidden=true;
profileCarousel.append(profileHeader,profileList,profileListStatus,profileNext);

let publicProfilesClient;
let profileCarouselLoaded=false;
let profilePageLoading=false;
let profilePageOffset=0;
const profilePageSize=12;
const profilePhotoUrls=new Set();
window.addEventListener('pagehide',event=>{
 if(event.persisted)return;
 profilePhotoUrls.forEach(url=>URL.revokeObjectURL(url));
 profilePhotoUrls.clear();
});

async function loadProfileAvatar(person,avatar){
 if(!person.avatar_path)return;
 try{
  const {data,error}=await publicProfilesClient.storage.from('club-community').download(person.avatar_path);
  if(error||!data?.size||!avatar.isConnected)return;
  const url=URL.createObjectURL(data);
  profilePhotoUrls.add(url);
  const photo=document.createElement('img');
  photo.alt='';
  photo.src=url;
  photo.addEventListener('error',()=>{
   photo.remove();
   URL.revokeObjectURL(url);
   profilePhotoUrls.delete(url);
  },{once:true});
  avatar.append(photo);
 }catch{
  // Preserve the person's initials if the photo is unavailable.
 }
}

let carouselPresenceStarted=false;
async function loadPublicProfiles(){
 if(profilePageLoading)return;
 profilePageLoading=true;
 profileNext.disabled=true;
 profileListStatus.textContent='Cargando perfiles…';
 try{
  publicProfilesClient??=window.supabase.createClient(base,key,{
   auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'eddeli-club-public-people'}
  });
  if(window.clubPresence&&!carouselPresenceStarted){
   const presenceClient=window.supabase.createClient(base,key,{
    auth:{detectSessionInUrl:false,storageKey:'eddeli-club-community-auth'}
   });
   window.clubPresence.start(presenceClient,()=>root.classList.contains('active'));
   const presenceVisibility=new MutationObserver(window.clubPresence.updateActivity);
   presenceVisibility.observe(root,{attributes:true,attributeFilter:['class']});
   carouselPresenceStarted=true;
  }
  const {data,error}=await publicProfilesClient.from('club_community_profiles')
   .select('id,display_name,avatar_path')
   .order('display_name').order('id')
   .range(profilePageOffset,profilePageOffset+profilePageSize);
  if(error)throw error;
  const batch=data.slice(0,profilePageSize);
  for(const person of batch){
   const item=document.createElement('li');
   const link=document.createElement('a');
   link.href='./comunidad.html#persona-'+encodeURIComponent(person.id);
   const name=clubText('span',person.display_name);
   name.className='fan-profile-name';
   const initials=person.display_name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]??'').join('').toLocaleUpperCase('es');
   const avatar=clubText('span',initials);
   avatar.className='fan-profile-avatar';
   avatar.setAttribute('aria-hidden','true');
   link.append(window.clubPresence?.wrap(avatar,person.id)??avatar,name);
   item.append(link);
   profileList.append(item);
   void loadProfileAvatar(person,avatar);
  }
  profilePageOffset+=batch.length;
  profileCarouselLoaded=true;
  profileList.hidden=profilePageOffset===0;
  profileListStatus.textContent=profilePageOffset?'':'Los perfiles públicos aparecerán aquí.';
  profileNext.textContent='Ver más perfiles';
  profileNext.hidden=data.length<=profilePageSize;
 }catch{
  profileListStatus.textContent='No pudimos cargar los perfiles.';
  profileNext.textContent='Reintentar';
  profileNext.hidden=false;
 }finally{
  profileNext.disabled=false;
  profilePageLoading=false;
 }
}

const leadActions = document.createElement('div');
leadActions.className = 'fan-lead-actions';
menu.append(cover,profileCarousel,leadActions,menuGrid,welcome,loyalty,get('fan-signout'));
member.append(back,menu);
const recoveryCodeField=get('fan-private');
const recovery = recoveryCodeField.closest('details');
recovery.hidden=true;
const revealCode=clubButton('Mostrar código',()=>{
 const hidden=recoveryCodeField.type==='password';
 recoveryCodeField.type=hidden?'text':'password';
 revealCode.textContent=hidden?'Ocultar código':'Mostrar código';
});
const copyCode=clubButton('Copiar código',async()=>{
 try{await navigator.clipboard.writeText(recoveryCodeField.value);say('Código privado copiado.');}
 catch{say('Pulsa Mostrar código y cópialo manualmente.');}
});
recovery.append(revealCode,copyCode);
recovery.addEventListener('toggle',()=>{
 if(!recovery.open){recoveryCodeField.type='password';revealCode.textContent='Mostrar código';}
});
const profileDetails=clubText('p','');
const contact=document.createElement('form');
contact.hidden=true;
contact.innerHTML='<h4>Datos de contacto</h4><label>País o prefijo<select name="country"></select></label><label>Teléfono nacional (opcional)<input name="phone" type="tel" autocomplete="tel-national" maxlength="24"></label><label>Correo electrónico (opcional)<input name="email" type="email" autocomplete="email" maxlength="254"></label><label>Cambiar foto<input name="photo" type="file" accept="image/*"></label><img alt="Vista previa de la foto nueva" width="88" height="88" hidden><button>Guardar cambios</button>';
const countries=new Map([['+53','Cuba'],['+34','España'],['+1','Estados Unidos y Canadá'],['+52','México'],['+57','Colombia'],['+58','Venezuela'],['+54','Argentina'],['+56','Chile'],['+51','Perú'],['+593','Ecuador'],['+507','Panamá'],['+49','Alemania'],['+33','Francia'],['+39','Italia'],['+44','Reino Unido']]);
for(const [code,name] of countries)contact.elements.country.add(new Option(name+' '+code,code));
contact.elements.country.add(new Option('Otro prefijo (escribe el número con +)','other'));
const photoPreview=contact.querySelector('img');
let photoDraft='';
let photoDraftVersion=0;
contact.elements.photo.onchange=async()=>{
 const version=++photoDraftVersion;
 photoDraft='';
 photoPreview.hidden=true;
 photoPreview.removeAttribute('src');
 const file=contact.elements.photo.files[0];
 const save=contact.querySelector('button');
 if(!file){save.disabled=false;return;}
 save.disabled=true;
 try{
  const photo=await prepareProfilePhoto(file);
  if(version!==photoDraftVersion)return;
  photoDraft=photo;
  photoPreview.src=photo;
  photoPreview.hidden=false;
 }catch(error){if(version===photoDraftVersion){contact.elements.photo.value='';photoStatus.textContent=error.message;}}
 finally{if(version===photoDraftVersion)save.disabled=false;}
};
contact.onsubmit=async event=>{
 event.preventDefault();
 const value=token;
 const {country,phone,email,photo}=contact.elements;
 const national=phone.value.replace(/[\s().-]/g,'');
 const number=national&&!national.startsWith('+')&&country.value!=='other'?country.value+national:national;
 const save=contact.querySelector('button');
 if(!value||save.disabled)return;
 save.disabled=true;
 reportButton(save,'Guardando…',false);
 try{
  await rpc('update_profile',{p_token:value,p_phone:number,p_email:email.value,p_photo:photoDraft||null});
  if(value!==token){resetButton(save);return;}
  if(photoDraft){avatar.src=photoDraft;avatar.hidden=false;}
  photo.value='';
  photo.onchange();
  photoStatus.textContent='Cambios guardados.';
  reportButton(save,'✓ Cambios guardados');
 }catch(error){
  if(value===token){
   photoStatus.textContent=error.message;
   reportButton(save,'No se pudo guardar · Reintentar');
  }else resetButton(save);
 }finally{save.disabled=false;}
};
const security = document.createElement('section');
const passwordInfo=clubText('p','');
const createPassword=document.createElement('form');
createPassword.hidden=true;
createPassword.innerHTML='<label>Nueva contraseña<input type="password" name="password" required minlength="12" maxlength="72" autocomplete="new-password"></label><label>Repite la contraseña<input type="password" name="confirm" required minlength="12" maxlength="72" autocomplete="new-password"></label><button>Crear mi contraseña</button>';
createPassword.onsubmit=async event=>{
 event.preventDefault();
 const {password,confirm}=createPassword.elements;
 const button=createPassword.querySelector('button');
 const value=token;
 if(password.value!==confirm.value){passwordInfo.textContent='Las contraseñas deben coincidir.';return;}
 button.disabled=true;
 try{
  await rpc('create_password',{p_token:value,p_password:password.value});
  if(value!==token)return;
  createPassword.reset();
  createPassword.hidden=true;
  passwordInfo.textContent='Contraseña guardada. Para acceder, usa tu número de socia y contraseña.';
 }catch(error){if(value===token)passwordInfo.textContent=error.message;}
 finally{button.disabled=false;}
};
security.append(clubText('h4','Seguridad'),passwordInfo,createPassword,recovery);
profile.append(profileDetails,contact,security);
function showProfileDetails(details,value){
 profileDetails.textContent=details.name+' · Socia n.º '+details.member+' · Alta: '+new Date(details.joined).toLocaleDateString('es');
 const saved=details.phone||'';
 const prefix=[...countries.keys()].sort((a,b)=>b.length-a.length).find(code=>saved.startsWith(code));
 contact.elements.country.value=prefix||(saved?'other':'+53');
 contact.elements.phone.value=prefix?saved.slice(prefix.length):saved;
 contact.elements.email.value=details.email||'';
 contact.hidden=false;
 recovery.hidden=!details.has_recovery_code;
 recoveryCodeField.value=details.has_recovery_code?value:'';
 createPassword.hidden=details.has_password;
 passwordInfo.textContent=details.has_password?'Ya tienes una contraseña. Si la olvidas, contacta al equipo del Club.':
 'Crea tu propia contraseña de al menos 12 caracteres. La usarás con tu número de socia.';
}
const bookingHint = document.createElement('p');
bookingHint.textContent = 'Para reservar, completa tu nombre, apellidos y foto en Mi perfil.';
const cardBenefits = document.createElement('p');
function clubText(tag, value) {
 const element = document.createElement(tag);
 element.textContent = value;
 return element;
}
function clubButton(label, action) {
 const button = clubText('button',label);
 button.type = 'button';
 button.onclick = action;
 return button;
}
function clubStatus() {
 const status = document.createElement('p');
 status.setAttribute('role','status');
 return status;
}

const inspiration = document.createElement('div');
const inspirationStatus = clubStatus();
inspiration.append(clubText('p','Elige un diseño que quieras comentar en tu próxima cita.'),inspirationStatus);
for (const [name,description] of [
 ['Francesa rosa','Base rosa suave con puntas finas y claras.'],
 ['Burdeos brillante','Un tono profundo con acabado brillante.'],
 ['Flores discretas','Una flor pequeña sobre una base neutra.']
]) {
 const design = document.createElement('article');
 design.append(clubText('h4',name),clubText('p',description),clubButton('Elegir '+name,()=>{
  inspirationStatus.textContent = 'Tu elección: '+name+'. Puedes mencionarla al pedir cita.';
 }));
 inspiration.append(design);
}

const entertainment = document.createElement('div');
const quizResult = clubStatus();
entertainment.append(
 clubText('h4','Minijuego de belleza'),
 clubText('p','¿Cuál de estos estilos se reconoce por una línea en la punta de la uña?'),
 clubButton('Manicura francesa',()=>{quizResult.textContent='¡Acertaste! La línea en la punta es característica de la francesa.';}),
 clubButton('Efecto ojo de gato',()=>{quizResult.textContent='Pista: el nombre del estilo también identifica un país.';}),
 quizResult
);

const offers = document.createElement('div');
const vipBenefits = clubStatus();
offers.append(clubText('h4','Beneficios de tu tarjeta'),vipBenefits,clubButton('Consultar mis premios',()=>openMemberView('rewards')));

const advice = document.createElement('div');
advice.append(clubText('h4','Revista ELI'));
for (const [title,body] of [
 ['Cómo elegir un diseño para tu cita','Lleva una referencia que muestre el color, la forma y el acabado que prefieres.'],
 ['Ideas para combinar tus uñas','Elige un tono base y repítelo en el detalle de una o dos uñas para mantener la combinación.'],
 ['Qué contar antes de un servicio de pestañas','Comenta si llevas extensiones, si usas lentillas o si has tenido una reacción a algún producto.']
]) {
 const article = document.createElement('details');
 article.append(clubText('summary',title),clubText('p',body));
 advice.append(article);
}

const community = document.createElement('div');
const communityLink = clubText('a','Entrar a la comunidad');
communityLink.href = './comunidad.html';
communityLink.style.cssText = 'display:inline-flex;align-items:center;min-height:44px;padding:.55rem .85rem;border-radius:.65rem;background:#773455;color:#fff;text-decoration:none;font-weight:650';
const pollStatus = clubStatus();
community.append(
 clubText('h4','Galería y comunidad'),
 clubText('p','Crea tu perfil, comparte tus fotos y sigue a otras personas del Club.'),
 communityLink,
 clubText('h4','Pregunta del Club'),
 clubText('p','¿Qué te gustaría encontrar primero en la galería? Tu elección se muestra en esta visita.'),
 ...['Diseños de uñas','Estilos de pestañas','Ideas para el cabello'].map(option=>
  clubButton(option,()=>{pollStatus.textContent='Tu elección: '+option+'.';})
 ),
 pollStatus
);

const detailedCard=document.createElement('div');
detailedCard.className='fan-detailed-card';
const cardName=clubText('p','');
cardName.className='fan-card-name';
const cardProgress=document.createElement('progress');
cardProgress.max=9;
cardProgress.setAttribute('aria-label','Progreso de sellos del carnet');
const cardCount=clubText('p','');
cardCount.className='fan-card-count';
const nextBenefit=clubText('p','');
nextBenefit.className='fan-next-benefit';
const stampList=get('fan-stamps');
const stampLabels=[
 milestones[1],'Hacia tu detalle',milestones[3],
 'Hacia tu descuento','Hacia tu descuento',milestones[6],
 'Hacia tu decoración especial','Hacia tu decoración especial',milestones[9]
];
const stampGoals=[1,3,3,6,6,6,9,9,9];
const benefitFields={3:'detail_rewards',6:'discount',9:'final_rewards'};
const stampArt=[
 '<rect x="5" y="8" width="25" height="23" rx="4"/><path d="M5 15h25M11 5v6m13-6v6m-13 9h2m4 0h2m-8 5h2"/><circle cx="30" cy="29" r="7"/><path d="M30 25v4l3 2"/>',
 '<path d="M15 6h10v10H15zM14 16h12l4 5v12a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V21zM15 25h10v6H15z"/>',
 '<path d="M6 31l10-12c3-4 8 0 5 4L12 35m7 1 9-11c3-4 8 0 5 4l-5 7M24 10c-5-7 3-9 5-3 5-5 11 1 4 5l-5 3z"/>',
 '<path d="M5 23 22 6h12v12L17 35z"/><circle cx="28" cy="12" r="2.5"/>',
 '<path d="M8 21 19 7h10v10L17 31zM22 30l7 5 9-13V10l-5-1"/><circle cx="24" cy="12" r="2"/>',
 '<path d="M4 12h32v6a3 3 0 0 0 0 6v6H4v-6a3 3 0 0 0 0-6zM15 26l10-10"/><circle cx="15" cy="17" r="2"/><circle cx="25" cy="25" r="2"/>',
 '<path d="M10 35V16c0-13 16-13 16 0v19m-13-18c2 3 8 3 10 0m8-9v8m-4-4h8"/>',
 '<path d="M11 35V16c0-13 18-13 18 0v19m-17-9c10 1 7-10 16-12m-15 18c7 1 8-9 15-10"/>',
 '<path d="M5 34V20c0-9 10-9 10 0v14m7 0V16c0-10 11-10 11 0v18M10 19v7m-3-3h6m14-9v8m-3-4h6"/>'
];
function cardArt(markup,box='0 0 40 40'){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox',box);
 svg.setAttribute('aria-hidden','true');
 svg.setAttribute('focusable','false');
 svg.innerHTML=markup;
 return svg;
}
const magnolia=cardArt('<path d="M95 140c-4-35-28-54-44-69m46 59c11-39 31-59 58-67M92 121C55 117 11 93 10 55c33 1 65 22 82 66Zm0 0C67 90 67 48 95 14c20 31 20 65-3 107Zm0 0c13-38 44-57 74-57-6 36-35 56-74 57Zm0 0c-31 2-62 16-65 44 26 1 55-17 65-44Zm0 0c18 2 45 17 51 43-29-1-49-16-51-43ZM91 123c8 26 6 45 1 65M100 152c24-25 52-28 73-19-16 23-43 30-73 19Z"/>','0 0 185 190');
magnolia.classList.add('fan-card-flower');
const cardBrand=clubText('p','ELI Beauty Studio');
cardBrand.className='fan-card-brand';
const cardMemberNumber=clubText('p','');
cardMemberNumber.className='fan-card-member-number';
detailedCard.append(magnolia,cardBrand,cardName,cardMemberNumber);
const stampProgress=document.createElement('div');
stampProgress.className='fan-stamp-progress';
stampProgress.hidden=true;
stampProgress.append(stampList,cardCount,cardProgress,nextBenefit);
const stampInstructions=clubText('p','Escanea el QR después del pago con la administradora para acreditar tu próximo sello.');
stampInstructions.className='fan-stamp-instructions';
const stampButtons=stampArt.map((art,index)=>{
 const item=document.createElement('li');
 const button=clubButton('',()=>{
  selectCardStamp(index);
  clearTimeout(stampDetailTimer);
  stampDetailTimer=setTimeout(()=>selectCardStamp(null),5000);
 });
 button.className='fan-stamp-button';
 button.classList.toggle('fan-milestone',Boolean(milestones[index+1]));
 button.setAttribute('aria-pressed','false');
 const medallion=clubText('span','');
 medallion.className='fan-stamp-medal';
 medallion.append(cardArt(art));
 const label=clubText('span',stampLabels[index]);
 label.className='fan-stamp-label';
 const face=clubText('span','');
 face.className='fan-stamp-face';
 face.append(medallion,label);
 const detail=clubText('span','');
 detail.className='fan-stamp-inline';
 detail.setAttribute('aria-hidden','true');
 button.append(face,detail);
 item.append(button);
 return {item,button,detail};
});
stampList.replaceChildren(...stampButtons.map(({item})=>item));
let stampDetailTimer;

function renderDetailedCard(data,total){
 cardName.textContent=data.name;
 cardMemberNumber.textContent='Socia n.º '+data.id;
 stampProgress.hidden=false;
 cardCount.hidden=!(total>0);
 cardProgress.hidden=!(total>0);
 nextBenefit.hidden=!(total>0);
 get('fan-refresh').hidden=!(total>0);
 cardCount.textContent=total+' de 9 sellos';
 cardProgress.value=total;
 stampButtons.forEach(({item,button,detail},index)=>{
  const earned=index<total;
  item.classList.toggle('fan-earned',earned);
  button.setAttribute('aria-label','Sello '+(index+1)+(earned?' confirmado. ':' pendiente. ')+stampLabels[index]);
  const goal=stampGoals[index];
  const remaining=goal-total;
  const available=data[benefitFields[goal]]??0;
  const status=remaining>0?(remaining===1?'Te falta 1 sello':'Te faltan '+remaining+' sellos')
   :goal===1?'Desbloqueado':available>0?'Disponible: '+available:'Sin premio disponible';
  const title=clubText('strong',milestones[goal]);
  detail.replaceChildren(title,clubText('span',status));
  const visit=data.stamp_visits?.[index];
  if(visit)detail.append(clubText('small',visit.detail||catalog.find(row=>row[0]===visit.service)?.[1]||'Visita confirmada'));
 });
 const next=stampGoals.find(goal=>goal>total);
 const remaining=next-total;
 nextBenefit.textContent=next
  ? 'Próximo beneficio · '+milestones[next]+' · '+(remaining===1?'Falta 1 sello':'Faltan '+remaining+' sellos')
  : 'Tarjeta completa · 9 de 9 sellos';
}

function selectCardStamp(index){
 stampButtons.forEach(({button},position)=>button.setAttribute('aria-pressed',String(position===index)));
 if(index!==null&&card)actionAnnouncement.textContent=Array.from(stampButtons[index].detail.children,node=>node.textContent).join('. ');
}

const bookingProfile = clubButton('Ir a Mi perfil',()=>openMemberView('profile'));
bookingHint.append(document.createElement('br'),bookingProfile);


 // ELI Gift Card: personalizador de vales, sin emisión ni cobro.
 const giftCatalog=document.createElement('div');
 giftCatalog.className='fan-gift-catalog';
 const giftStyle=document.createElement('style');
 giftStyle.textContent=`
 #club-eli .fan-gift-catalog{display:grid;gap:1rem}
 #club-eli .fan-gift-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65rem}
 #club-eli .fan-gift-card{box-sizing:border-box;position:relative;isolation:isolate;overflow:hidden;aspect-ratio:1.586;border:1px solid #fff9;border-radius:12px;background:var(--gift-bg);color:var(--gift-ink);padding:7%;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 6px 16px #54243e35,inset 0 0 0 1px #ffffff30;text-align:left;min-width:0}
 #club-eli .fan-gift-card:before{content:'';position:absolute;inset:0;z-index:-1;background:var(--gift-art);opacity:.85}
 #club-eli .fan-gift-card:after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(125deg,#fff3,transparent 35%,transparent 60%,#fff2);pointer-events:none}
 #club-eli .fan-gift-logo{font-family:Georgia,serif;font-style:italic;font-weight:bold;font-size:clamp(.65rem,2.7vw,1.05rem);line-height:1.05;text-shadow:0 1px 5px #0003;letter-spacing:-.02em}
 #club-eli .fan-gift-value{font-size:clamp(.72rem,3vw,1.2rem);font-weight:700;line-height:1.15;letter-spacing:.015em}
 #club-eli .fan-gift-person{font-size:clamp(.55rem,2.4vw,.95rem);font-weight:600;letter-spacing:.08em;text-transform:uppercase;overflow-wrap:anywhere;line-height:1.15}
 #club-eli .fan-gift-grid button.fan-gift-choice{padding:3px;border:2px solid transparent;background:transparent;margin:0;border-radius:16px;min-width:0;width:100%;color:#74284e;font-size:.8rem}
 #club-eli .fan-gift-grid button[aria-pressed=true]{border-color:#b92372;background:#fff0f8;box-shadow:0 0 0 2px #f4c1db}
 #club-eli .fan-gift-choice>span{display:block;padding:.35rem 0 0;color:#74284e}
 #club-eli .fan-gift-preview{width:min(100%,430px);margin:auto}
 #club-eli .fan-gift-preview .fan-gift-card{border-radius:18px}
 #club-eli .fan-gift-preview .fan-gift-logo{font-size:clamp(1.05rem,5vw,1.7rem)}
 #club-eli .fan-gift-preview .fan-gift-value{font-size:clamp(1.4rem,6vw,2.2rem)}
 #club-eli .fan-gift-preview .fan-gift-person{font-size:clamp(.8rem,3.8vw,1.1rem)}
 #club-eli .fan-gift-form{background:#fff8fc;border:1px solid #e8c5d6;border-radius:16px;padding:1rem}
 #club-eli .fan-gift-form button{width:100%;background:#a52061}
 #club-eli .fan-gift-note{font-size:.82rem;text-align:center;color:#67445a}
 #club-eli .fan-gift-link{display:block;background:#166c48;color:white;padding:.75rem;border-radius:10px;text-align:center;font-weight:700;text-decoration:none}
 #club-eli .fan-gift-choice:focus-visible{outline:3px solid #7b285f;outline-offset:2px}
 `;
 giftCatalog.append(giftStyle,clubText('p','Elige tu diseño.'));
 const giftModels=[
  ['Pink','Rosa','linear-gradient(135deg,#9a0a50,#ff63a7 55%,#c51472)','#fff8eb','radial-gradient(ellipse at 98% 5%,#ffe4f0 0%,transparent 28%),repeating-radial-gradient(ellipse at 110% 100%,transparent 0 17px,#f9c0df99 18px 19px,transparent 20px 29px)'],
  ['Aqua','Turquesa','linear-gradient(135deg,#00536b,#20c6c6 56%,#006d8c)','#fffdf3','repeating-radial-gradient(ellipse at 105% -20%,transparent 0 17px,#bdfefa88 18px 20px,transparent 21px 32px)'],
  ['Purple','Violeta','linear-gradient(135deg,#3b0d7c,#ba63e6 50%,#6b24a9)','#fff6e6','radial-gradient(ellipse at 90% 10%,#ffe8ffb0,transparent 25%),repeating-linear-gradient(130deg,transparent 0 22px,#f6c6ff40 23px 24px,transparent 25px 48px)'],
  ['Sapphire','Azul','linear-gradient(135deg,#112477,#388cf5 55%,#263aa2)','#fff6e1','repeating-radial-gradient(ellipse at 100% 100%,transparent 0 20px,#c3dbff88 21px 22px,transparent 23px 35px)'],
  ['Gold','Dorado','linear-gradient(135deg,#7a431d,#ffe4a0 49%,#b77b35 75%,#714017)','#39200d','repeating-linear-gradient(125deg,transparent 0 8px,#fff6cf55 9px 10px,transparent 11px 18px)'],
  ['Royal VIP','Rojo rubí','linear-gradient(135deg,#700622,#f04470 52%,#a20b32)','#fff1d8','radial-gradient(ellipse at 90% 5%,#ffd1c2a8,transparent 30%),repeating-radial-gradient(ellipse at 110% 110%,transparent 0 19px,#ffd49a88 20px 21px,transparent 22px 36px)']
 ];
 let giftSelected=0;
 const giftGrid=document.createElement('div');giftGrid.className='fan-gift-grid';
 const giftChoices=[];
 function makeGiftFace(model,preview=false){
  const face=document.createElement('div');face.className='fan-gift-card';
  face.style.setProperty('--gift-bg',model[2]);face.style.setProperty('--gift-ink',model[3]);face.style.setProperty('--gift-art',model[4]);
  const logo=clubText('div','✧ Eli Beauty Studio ✧');logo.className='fan-gift-logo';
  const value=clubText('div',preview?'0,00 CUP':'');value.className='fan-gift-value';
  const person=clubText('div',preview?'Tu nombre':'');person.className='fan-gift-person';
  face.append(logo,value,person);
  return {face,value,person};
 }
 const giftForm=document.createElement('form');giftForm.className='fan-gift-form';
 const giftPreview=document.createElement('div');giftPreview.className='fan-gift-preview';
 const giftRecipient=document.createElement('input');giftRecipient.required=true;giftRecipient.maxLength=60;giftRecipient.placeholder='Ej. María Pérez';giftRecipient.autocomplete='off';
 const giftAmount=document.createElement('input');giftAmount.type='number';giftAmount.min='0.01';giftAmount.step='0.01';giftAmount.required=true;giftAmount.inputMode='decimal';giftAmount.placeholder='Ej. 3500';
 const giftLabel=(title,field)=>{const label=clubText('label',title);label.append(field);return label;};
 const giftSubmit=document.createElement('button');giftSubmit.type='submit';giftSubmit.textContent='Preparar solicitud';
 const giftLink=clubText('a','Abrir WhatsApp del salón');giftLink.className='fan-gift-link';giftLink.hidden=true;giftLink.rel='noopener noreferrer';
 const giftStatus=clubText('p','');giftStatus.setAttribute('role','status');
 const giftMoney=n=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:'always'}).format(n)+' CUP';
 const giftValidAmount=()=>{const v=giftAmount.value.trim();if(!/^\d+(?:\.\d{1,2})?$/.test(v))return null;const n=Number(v);return Number.isSafeInteger(Math.round(n*100))&&n>0?n:null;};
 function renderGiftPreview(){
  const display=makeGiftFace(giftModels[giftSelected],true);
  display.person.textContent=giftRecipient.value.trim()||'Tu nombre';
  display.value.textContent=giftMoney(giftValidAmount()||0);
  giftPreview.replaceChildren(display.face);
  giftChoices.forEach((button,index)=>button.setAttribute('aria-pressed',String(index===giftSelected)));
  giftLink.hidden=true;giftLink.removeAttribute('href');giftStatus.textContent='';
 }
 giftModels.forEach((model,index)=>{
  const choose=clubButton('',()=>{giftSelected=index;renderGiftPreview();});
  choose.className='fan-gift-choice';
  choose.setAttribute('aria-label','Elegir modelo '+model[1]);
  choose.append(makeGiftFace(model).face,clubText('span',model[1]));
  giftChoices.push(choose);giftGrid.append(choose);
 });
 giftRecipient.addEventListener('input',renderGiftPreview);
 giftAmount.addEventListener('input',renderGiftPreview);
 giftForm.addEventListener('submit',event=>{
  event.preventDefault();
  const amount=giftValidAmount(),recipient=giftRecipient.value.trim();
  if(amount===null||!recipient){giftStatus.textContent='Escribe el nombre y un importe válido en CUP.';return;}
  const message=['Hola, ELI Beauty Studio. Quisiera consultar una tarjeta de regalo.','Modelo: '+giftModels[giftSelected][1],'Para: '+recipient,'Importe: '+giftMoney(amount),'¿Podrían indicarme cómo confirmar el pago?'].join('\n');
  giftLink.href='https://wa.me/393509537237?text='+encodeURIComponent(message);
  giftLink.hidden=false;giftStatus.textContent='Solicitud preparada, aún no enviada. No se ha registrado ningún pago.';
 });
 giftForm.append(giftLabel('Nombre en la tarjeta',giftRecipient),giftLabel('Importe en CUP',giftAmount),giftSubmit,giftLink,giftStatus);
 const giftNote=clubText('p','Vista previa · No activada. Solo para servicios del salón.');
 giftNote.className='fan-gift-note';
 giftCatalog.append(giftGrid,clubText('h4','Tu tarjeta'),giftPreview,giftNote,giftForm);
 renderGiftPreview();

for (const [name, label, icon, content] of [
 ['card','Mi tarjeta','▦',[detailedCard,stampProgress,stampInstructions,cardBenefits,get('fan-refresh')]],
 ['appointment','Pedir citas','◷',[publicBooking]],
 ['rewards','Mis premios','✦',[get('fan-benefits')]],
 ['gift-card','ELI Gift Card','🎁',[giftCatalog]],
 ['inspiration','Inspiración','❀',[inspiration]],
 ['entertainment','Entretenimiento','☆',[entertainment]],
 ['offers','Ofertas VIP','♕',[offers]],
 ['advice','Consejos','☼',[advice]],
 ['community','Comunidad','♡',[community]],
 ['profile','Mi perfil','◉',[profile]]
]) {
 const button = document.createElement('button');
 button.type = 'button';
 const symbol = document.createElement('span');
 symbol.setAttribute('aria-hidden','true');
 symbol.textContent = icon + ' ';
 button.append(symbol,label);
 menuGrid.append(button);
 button.onclick = () => {
  if(name==='profile'){
   location.assign('./comunidad.html#perfil');
   return;
  }
  openMemberView(name);
 };
 menuButtons.set(name,button);
 const view = document.createElement('section');
 const heading = document.createElement('h3');
 heading.textContent = label;
 heading.tabIndex = -1;
 view.append(heading,...content);
 views.set(name,view);
 member.append(view);
}
const registration=document.getElementById('registro');
const registrationForm=registration?.querySelector('form');
const registrationBack=registration?.querySelector('#reg-back');
const identityFields={name:document.getElementById('reg-name'),email:document.getElementById('reg-email'),phone:document.getElementById('reg-phone')};
const identityMismatch='Tus datos deben coincidir con los de tu perfil del Club de Fans ELI. Revisa tu perfil antes de continuar.';
let academyRegistration=null;
const academyPassword=document.getElementById('reg-password');
const passwordRow=document.createElement('div');
passwordRow.style.cssText='display:flex;align-items:center;gap:.4rem';
const passwordEye=clubButton('',()=>setAcademyPasswordVisibility(academyPassword.type==='password'));
passwordEye.className='secondary';
passwordEye.style.cssText='flex:none;min-width:44px;min-height:44px;padding:.4rem';
passwordEye.setAttribute('aria-controls','reg-password');

function setAcademyPasswordVisibility(visible){
 if(!academyPassword)return;
 academyPassword.type=visible?'text':'password';
 passwordEye.textContent=visible?'◉̸':'👁';
 const label=visible?'Ocultar contraseña':'Mostrar contraseña';
 passwordEye.setAttribute('aria-label',label);
 passwordEye.title=label;
}
function addAcademyPasswordEye(){
 if(!academyPassword||passwordRow.isConnected)return;
 setAcademyPasswordVisibility(false);
 academyPassword.before(passwordRow);
 passwordRow.append(academyPassword,passwordEye);
}

function clearClubRegistration(){
 if(!academyRegistration)return;
 academyRegistration=null;
 setAcademyPasswordVisibility(false);
 if(passwordRow.isConnected)passwordRow.replaceWith(academyPassword);
 registrationForm.reset();
 for(const field of Object.values(identityFields))field.readOnly=false;
 registrationBack.textContent='VOLVER';
}
window.canOpenClubAcademyRegistration=()=>Boolean(academyRegistration&&academyRegistration.token===token);
window.hasClubAcademyRegistration=()=>Boolean(window.canOpenClubAcademyRegistration()&&registration.classList.contains('active'));
window.returnToClubAfterRegistration=()=>{
 if(!window.hasClubAcademyRegistration())return false;
 clearClubRegistration();
 window.go('club-eli');
 academyButton.focus({preventScroll:true});
 return true;
};
window.submitClubAcademyRegistration=async fields=>{
 const entry=academyRegistration;
 if(!entry||entry.token!==token||!registration.classList.contains('active')||
    Object.keys(identityFields).some(key=>fields[key]!==entry.profile[key])){
  throw Error(identityMismatch);
 }
 const response=await fetch(base+'/functions/v1/club-academy-registration',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({...fields,token:entry.token}),signal:AbortSignal.timeout(30000)
 });
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.ok)throw Error(result?.message||'No se pudo verificar la inscripción. Inténtalo de nuevo.');
};
if(registration) new MutationObserver(()=>{
 if(!registration.classList.contains('active'))clearClubRegistration();
}).observe(registration,{attributes:true,attributeFilter:['class']});

const studentLogin=document.getElementById('login-alumno');
const studentLoginBack=document.getElementById('student-login-back');
const studentRegisterLink=document.getElementById('student-register-link');
let clubStudentLogin=false;
function clearClubStudentLogin(){
 if(!clubStudentLogin)return;
 clubStudentLogin=false;
 studentLoginBack.textContent='VOLVER';
 studentRegisterLink.style.removeProperty('display');
 studentLogin.querySelector('form').reset();
}
window.returnToClubAfterStudentLogin=()=>{
 if(!clubStudentLogin)return false;
 clearClubStudentLogin();
 window.go('club-eli');
 openMemberView('menu',false);
 academyButton.focus({preventScroll:true});
 return true;
};
if(studentLogin)new MutationObserver(()=>{
 if(!studentLogin.classList.contains('active'))clearClubStudentLogin();
}).observe(studentLogin,{attributes:true,attributeFilter:['class']});

const academyStatusView=document.createElement('section');
const academyStatusTitle=clubText('h3','Estado de tu inscripción');
academyStatusTitle.tabIndex=-1;
const academyStatusMessage=clubText('p','');
const enterCourse=clubButton('Entrar al curso',()=>{
 if(!studentLoginBack||!studentRegisterLink||!window.go('login-alumno')||!studentLogin.classList.contains('active'))return;
 clubStudentLogin=true;
 studentLoginBack.textContent='VOLVER AL CLUB DE FANS ELI';
 studentRegisterLink.style.display='none';
});
academyStatusView.append(academyStatusTitle,academyStatusMessage,enterCourse);
views.set('academy-status',academyStatusView);
member.append(academyStatusView);

async function getAcademyRegistrationStatus(value){
 const response=await fetch(base+'/functions/v1/club-academy-registration',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action:'status',token:value}),signal:AbortSignal.timeout(20000)
 });
 const result=await response.json().catch(()=>null);
 if(!response.ok||!['not_registered','confirm_email','pending','approved'].includes(result?.state)){
  throw Error(result?.message||'No pudimos consultar el estado de tu solicitud. Inténtalo de nuevo.');
 }
 return result.state;
}

const academyEntryView=document.createElement('section');
academyEntryView.hidden=true;
const academyEntryTitle=clubText('h3','Especialista en Extensiones de Pestañas');
academyEntryTitle.tabIndex=-1;
academyEntryView.append(
 academyEntryTitle,
 clubText('p','ELI Beauty Academy · Formación online con práctica presencial.'),
 clubText('p','Explora qué aprenderás: higiene y preparación, técnica clásica, diseño, volumen, mantenimiento y práctica.'),
 clubText('p','Completa tu perfil del Club y solicita una cita para enviar tu inscripción. La administración autoriza el acceso al curso.'),
 clubButton('Pedir cita',()=>openMemberView('appointment')),
 clubButton('Completar mi perfil',()=>openMemberView('profile')),
 clubButton('Ya tengo tarjeta · Entrar',()=>openPublicAccess('academy'))
);
views.set('academy-entry',academyEntryView);
member.append(academyEntryView);

const academyButton = clubButton('Curso de extensiones de pestañas',async()=>{
 if(!registrationForm||!registrationBack||Object.values(identityFields).some(field=>!field))return;
 if(!token){openMemberView('academy-entry');return;}
 const value=token;
 academyButton.disabled=true;
 say('Comprobando los datos de tu perfil…');
 try{
  const [profile,eligibility]=await Promise.all([rpc('profile_details',{p_token:value}),rpc('academy_eligibility',{p_token:value})]);
  if(token!==value||!root.classList.contains('active'))return;
  if(!eligibility||!profile){
   openPublicAccess('academy');return;
  }
  if(!eligibility.profile_complete){
   openMemberView('profile');
   say('Completa tu perfil del Club con todos tus datos y una foto para acceder al registro del curso.');
   return;
  }
  if(!eligibility.has_booking){
   openMemberView('appointment');
   say('Solicita primero una cita con tu tarjeta del Club para acceder al registro del curso.');
   return;
  }
  const state=await getAcademyRegistrationStatus(value);
  if(token!==value||!root.classList.contains('active'))return;
  if(state!=='not_registered'){
   const approved=state==='approved';
   academyStatusTitle.textContent=approved?'¡Tu solicitud fue aprobada!':'Solicitud enviada';
   academyStatusMessage.textContent=approved
    ?'Ya tienes acceso al curso de Extensiones de Pestañas de ELI Beauty Academy. Entra con el correo y la contraseña que creaste al inscribirte. Guarda tu contraseña en un lugar seguro.'
    :state==='confirm_email'?'Confirma tu correo con el enlace que recibiste. Después se revisará tu solicitud.':'Ya confirmaste tu correo. Tu solicitud está pendiente de revisión.';
   enterCourse.hidden=!approved;
   say('');
   openMemberView('academy-status');
   return;
  }
  registrationForm.reset();
  for(const [key,field] of Object.entries(identityFields)){
   field.value=profile[key];
   field.readOnly=true;
  }
  academyRegistration={token:value,profile};
  addAcademyPasswordEye();
  registrationBack.textContent='VOLVER AL CLUB DE FANS ELI';
  say('');
  if(!window.go('registro'))clearClubRegistration();
 }catch(error){if(token===value)say(error.message||'No pudimos consultar tu perfil. Inténtalo de nuevo.');}
 finally{academyButton.disabled=false;}
});
const academyPreviewButton=clubButton('Ver el curso',()=>openMemberView('academy-entry'));
const academyApplyAction=clubButton('Solicitar acceso al curso',()=>academyButton.click());
academyApplyAction.hidden=true;
academyEntryView.append(academyApplyAction);
const academyIcon = clubText('span','🎓');
academyIcon.setAttribute('aria-hidden','true');
academyPreviewButton.prepend(academyIcon);
academyPreviewButton.append(clubText('small','ELI Beauty Academy'));
const bookingMenuButton=menuButtons.get('appointment');
const cardMenuButton=menuButtons.get('card');
bookingMenuButton.textContent='Pedir cita con 5 % de descuento';
bookingMenuButton.className='fan-primary-action';
cardMenuButton.textContent='Ver mi tarjeta';
cardMenuButton.className='fan-card-action';
leadActions.append(bookingMenuButton,cardMenuButton);
const communityMenuButton=menuButtons.get('community');
const helpMenuButton=clubButton('Pregúntale a ELI',()=>{
 const assistant=document.querySelector('#eli-floating-help .eli-orb');
 if(assistant?.getAttribute('aria-expanded')==='false')assistant.click();
});
const whatsEliMenuButton=clubButton('Abrir WhatsEli',()=>location.assign('./whatseli/?desde=comunidad'));
leadActions.append(communityMenuButton,whatsEliMenuButton,helpMenuButton);
menuGrid.prepend(academyPreviewButton);
appointment.open = true;
appointment.hidden=true;
member.append(appointment);
const accessBack=clubButton('← Volver al Club',()=>{
 publicReturn=null;publicAccess.hidden=true;member.hidden=false;openMemberView('menu',false);say('');
});
const stampGuestAction=clubButton('Registrarme',()=>{
 openMemberView(latestGuestBooking?'profile':'appointment');
 say('');
});
stampGuestAction.hidden=true;
publicAccess.prepend(accessBack,stampGuestAction);
 get('fan-legacy-toggle').onclick=()=>{const legacy=get('fan-legacy-recovery');legacy.hidden=!legacy.hidden;legacy.open=!legacy.hidden;if(!legacy.hidden)recoveryCode.focus({preventScroll:true});};
const enterMember=clubButton('Ya soy socia · Entrar con mi cuenta',()=>openPublicAccess('card'));
menu.insertBefore(enterMember,welcome);
let latestGuestBooking=null;
let isStampEntry=location.hash==='#club-sello';
const bookingProofs=new Map();
const bookingStorage='eddeli.club.pending-booking';
try{
 const saved=JSON.parse(sessionStorage.getItem(bookingStorage));
 if(saved?.id&&saved.proof)latestGuestBooking=saved;
}catch{}
function rememberGuestBooking(booking){
 latestGuestBooking=booking;
 try{
  if(booking)sessionStorage.setItem(bookingStorage,JSON.stringify({id:booking.id,proof:booking.proof,token:booking.token}));
  else sessionStorage.removeItem(bookingStorage);
 }catch{}
}
function randomClubToken(){
 return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
}
const guestBookingNotice=clubStatus();
const guestContinue=clubButton('Volver a Pedir citas',()=>openMemberView('appointment'));
guestContinue.hidden=true;
const guestProfileInfo=clubText('p','Para obtener tu tarjeta, primero solicita una cita. Tu perfil personal se crea al completar este formulario.');
const activationForm=document.createElement('form');
activationForm.id='fan-activate-booking-card';
activationForm.hidden=true;
activationForm.innerHTML='<label>Nombre<input name="given" required maxlength="80" autocomplete="given-name"></label><label>Apellidos<input name="family" required maxlength="80" autocomplete="family-name"></label><label>Teléfono de la cita<input name="phone" type="tel" required maxlength="20" autocomplete="tel"></label><label>Correo electrónico<input name="email" type="email" required maxlength="254" autocomplete="email"></label><label>Crea tu contraseña (mínimo 12 caracteres)<input type="password" name="password" required minlength="12" maxlength="72" autocomplete="new-password"></label><label>Repite tu contraseña<input type="password" name="confirm" required minlength="12" maxlength="72" autocomplete="new-password"></label><label>Foto de perfil<input name="photo" type="file" accept="image/*" required></label><button>Activar mi tarjeta</button>';
const activationStatus=clubStatus();
activationForm.addEventListener('submit',async event=>{
 event.preventDefault();
 const booking=latestGuestBooking;
 const fields=activationForm.elements;
 const button=activationForm.querySelector('button');
 if(!booking||button.disabled)return;
 const chosenPassword=fields.password.value;
 if(chosenPassword!==fields.confirm.value){
  activationStatus.textContent='Las contraseñas deben coincidir.';
  fields.confirm.focus();
  return;
 }
 button.disabled=true;activationStatus.textContent='Creando tu tarjeta…';
 try{
  const photo=await prepareProfilePhoto(fields.photo.files[0]);
  const access=booking.token||randomClubToken();
  rememberGuestBooking({...booking,token:access});
  const result=await rpc('activate_booking_card',{
   p_id:booking.id,p_proof:booking.proof,p_given:fields.given.value,p_family:fields.family.value,
   p_phone:fields.phone.value,p_email:fields.email.value,p_password:chosenPassword,
   p_photo:photo,p_token:access
  });
  activationForm.reset();
  rememberGuestBooking(null);
  show(result,access);openMemberView('card');
  say('Tarjeta activada. Tu número de socia es '+result.id+'. Podrás entrar con ese número y la contraseña que elegiste.');
  if(isStampEntry)await claimSalonStamp();
 }catch(error){activationStatus.textContent=error.message;}
 finally{button.disabled=false;}
});
function updateGuestProfile(){
 const hasBooking=Boolean(latestGuestBooking);
 guestContinue.hidden=!hasBooking;
 guestBookingNotice.textContent=hasBooking?'Tu solicitud de cita está registrada. Completa tu perfil para activar tu tarjeta.':'Solicita una cita para abrir el formulario de alta.';
 activationForm.hidden=!hasBooking;
 if(hasBooking&&latestGuestBooking.phone)activationForm.elements.phone.value=latestGuestBooking.phone;
}
function newGuestView(id,title,description,extras=[]){
 const page=document.createElement('section');page.hidden=true;
 const heading=clubText('h3',title);heading.tabIndex=-1;
 page.append(heading,clubText('p',description),...extras,
  clubButton('Pedir citas · 5 % de descuento',()=>openMemberView('appointment')));
 if(['card','profile','rewards'].includes(id))page.append(clubButton('Ya tengo tarjeta · Entrar con mi cuenta',()=>openPublicAccess(id)));
 views.set('guest-'+id,page);member.append(page);
 return page;
}
const guestCard=clubText('div','Club de Fans ELI');
guestCard.className='fan-card-preview';
const publicStamps=document.createElement('ol');
publicStamps.className='fan-overview-stamps fan-public-stamps';
publicStamps.setAttribute('aria-label','Nueve casillas de sellos por desbloquear');
for(let number=1;number<=9;number++)publicStamps.append(clubText('li',String(number)));
newGuestView('card','Mi tarjeta','Puedes ver las nueve casillas. Crea tu cuenta y escanea el QR del salón después del pago para desbloquear tu primer sello.',[
 guestCard,publicStamps,clubButton('Registrarme',()=>openMemberView('profile'))
]);
const rewardInfo=document.createElement('ul');
for(const [count,description] of Object.entries(milestones))rewardInfo.append(clubText('li',count+' sellos · '+description));
newGuestView('rewards','Mis premios','Descubre los beneficios del Club. Los premios personales se consultan desde una tarjeta activa.',[rewardInfo,clubButton('Registrarme',()=>openMemberView('profile'))]);
newGuestView('offers','Ofertas VIP','Todas las clientas reciben un 5 % de descuento al solicitar su cita online. Los beneficios adicionales son exclusivos de las socias con tarjeta activa.',[clubButton('Conocer los premios',()=>openMemberView('rewards'))]);
newGuestView('profile','Mi perfil','Tus datos personales y tu foto son privados. No necesitas un código para solicitar una cita.',[guestProfileInfo,guestBookingNotice,activationForm,activationStatus,guestContinue]);

function updatePublicClub(){
 const signed=Boolean(token&&card);
 academyApplyAction.hidden=!signed;
 const hasStamps=signed&&(card.stamps9??card.stamps)>0;
 firstStampHelp.hidden=hasStamps;
 get('fan-progress').hidden=!hasStamps;
 if(!signed)stampCells.forEach((cell,index)=>{
  cell.classList.remove('fan-earned');
  cell.textContent=String(index+1);
  cell.setAttribute('aria-label','Sello '+(index+1)+' por desbloquear');
 });
 welcome.hidden=!signed;
 get('fan-name').hidden=!signed;
 get('fan-signout').hidden=!signed;
 enterMember.hidden=signed;
 greeting.textContent=signed?'¡Bienvenida, socia!':'¡Bienvenida al Club de Fans ELI!';
 membership.textContent=signed?'Miembro del Club ELI':'Explora nuestros servicios y reserva sin cuenta.';

}
function openPublicAccess(next){
 publicReturn=next;
 member.hidden=true;publicAccess.hidden=false;
 stampGuestAction.hidden=!isStampEntry;
 stampGuestAction.textContent=latestGuestBooking?'Completar mi perfil y activar mi tarjeta':'Registrarme';
 say('Entra con tu número de socia y contraseña. Si aún no tienes tarjeta, puedes registrarte después de solicitar una cita.');
 const login=get('fan-password-access');if(login){login.open=true;publicAccess.insertBefore(login,get('fan-legacy-recovery'));}
 const legacy=get('fan-legacy-recovery');if(legacy){legacy.open=false;legacy.hidden=true;}
 const invite=get('fan-legacy-invite');if(invite){invite.open=false;invite.hidden=true;}
 accessBack.focus({preventScroll:true});
}
function resetPublicBooking(){
 publicBooking.replaceChildren();
 if(!window.ELIClubBooking){publicBooking.append(clubText('p','No se pudo cargar la nueva sección. Actualiza EDDELI.'));return;}
 window.ELIClubBooking.mount(publicBooking,{
  name:card?.name||'',
  canExport:()=>Boolean(token&&card&&profileReady),
  onSignIn:()=>openPublicAccess('appointment'),
  registerReservation:row=>{
   if(!bookingProofs.has(row.requestId))bookingProofs.set(row.requestId,randomClubToken());
   return rpc('public_booking_with_card',{
    p_id:row.requestId,p_name:row.name,p_phone:row.phone,
    p_service:row.categoryId+'|'+row.service,p_date:row.date,p_time:row.hour,p_token:token||null,
    p_proof:bookingProofs.get(row.requestId)
   });
  },
  onRegistered:row=>{
   if(!token)rememberGuestBooking({id:row.requestId,proof:bookingProofs.get(row.requestId),phone:row.phone});
   bookingProofs.delete(row.requestId);
  },
  onJoin:()=>{openMemberView('profile');say('ELI: Completa tu perfil para activar tu tarjeta.');}
 });
}
publicAccess.hidden=true;member.hidden=false;updatePublicClub();
openMemberView('menu',false);

const postal = document.createElement('div');
postal.hidden = true;
const preview = document.createElement('img');
preview.alt = 'Vista previa del carné de la cita';
preview.style.cssText = 'display:block;width:min(100%,360px);height:auto;margin:.75rem 0;border-radius:12px';
const share = get('fan-wa');
share.hidden = false;
share.target = '_blank';
share.rel = 'noopener noreferrer';
share.textContent = 'Enviar cita por WhatsApp';
const help = document.createElement('p');
help.textContent = 'El chat del salón se abre con los datos del carnet listos para enviar. Si también quieres mandar la imagen, descárgala y adjúntala en el chat.';
const downloadPostal=document.createElement('a');
downloadPostal.textContent='Descargar carnet';
const postalReference=document.createElement('p');
const copyReference=clubButton('Copiar referencia',async()=>{
 try{await navigator.clipboard.writeText(postalReference.textContent.slice('Referencia del carnet: '.length));say('Referencia copiada. Pégala junto al carnet en WhatsApp.');}
 catch{say('Selecciona la referencia y cópiala para pegarla en WhatsApp.');}
});
share.after(postal);
postal.append(preview,postalReference,share,copyReference,help,downloadPostal);
let postalFile;
let postalUrl;
function clearPostal(){
 if(postalUrl)URL.revokeObjectURL(postalUrl);
 postalUrl=undefined;postalFile=undefined;postal.hidden=true;preview.removeAttribute('src');
 share.removeAttribute('href');
 downloadPostal.removeAttribute('href');
 downloadPostal.removeAttribute('download');
}
async function makePostal(socia,service,preference,reward,price,photo){
 const image=new Image();
 image.src=photo;
 await image.decode();
 const canvas=document.createElement('canvas');
 canvas.width=760;canvas.height=900;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff1f6';ctx.fillRect(0,0,760,900);
 ctx.fillStyle='#74284e';ctx.fillRect(0,0,760,210);
 const lines=['Club de Fans ELI','Solicitud de cita'];
 ctx.fillStyle='#fff4f9';ctx.font='bold 42px Georgia';ctx.fillText(lines[0],48,85);
 ctx.font='27px sans-serif';ctx.fillText(lines[1],48,135);
 ctx.save();ctx.beginPath();ctx.arc(125,225,68,0,Math.PI*2);ctx.clip();ctx.drawImage(image,57,157,136,136);ctx.restore();
 let y=245;
 function line(value,font,color,x=48,width=664){
  lines.push(value);
  ctx.font=font;ctx.fillStyle=color;
  let row='';
  for(const word of String(value).split(/\s+/)){
   let part=word;
   while(ctx.measureText(part).width>width){
    let cut=part.length-1;while(ctx.measureText(part.slice(0,cut)).width>width)cut--;
    if(row){ctx.fillText(row,x,y);y+=34;row='';}
    ctx.fillText(part.slice(0,cut),x,y);y+=34;part=part.slice(cut);
   }
   const candidate=row?row+' '+part:part;
   if(row&&ctx.measureText(candidate).width>width){ctx.fillText(row,x,y);y+=34;row=part;}
   else row=candidate;
  }
  if(row){ctx.fillText(row,x,y);y+=34;}
 }
 line(socia.name,'bold 28px sans-serif','#542744',210,500);
 line('Socia n.º '+socia.id,'24px sans-serif','#694356',210,500);
 y=Math.max(y+38,338);
 line('Servicio: '+service,'bold 30px sans-serif','#542744');
 if(preference)line('Turno preferido: '+preference,'26px sans-serif','#41213c');
 if(reward)line('Premio solicitado: '+rewards[reward],'26px sans-serif','#41213c');
 y+=24;
 line('Precio original: '+price.toFixed(2)+' CUP','27px sans-serif','#41213c');
 line('Descuento por reserva (5 %): '+(price*.05).toFixed(2)+' CUP','27px sans-serif','#41213c');
 line('Total de la reserva: '+(price*.95).toFixed(2)+' CUP','bold 30px sans-serif','#74284e');
 y+=22;line('Turno pendiente de confirmación por el salón.','23px sans-serif','#694356');
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
 if(!blob)throw Error('No se pudo crear el carné.');
 return {blob,lines};
}
let profileReady = false;
let profileRevision = 0;
function displayPhoto(photo,complete=false) {
 const wasReady=profileReady;
 profileReady = Boolean(photo && complete);
 if(wasReady!==profileReady){
  publicBooking.querySelector('.eli-club-booking')?.dispatchEvent(new Event('eli-booking-profile-change'));
 }
 avatar.hidden = !photo;
 photoForm.hidden = profileReady;
 photoForm.elements.photo.required = !photo;
 photoForm.elements.photo.closest('label').hidden = Boolean(photo);
 appointment.hidden = true;
 bookingHint.hidden = true;
 if (photo) avatar.src = photo;
 else avatar.removeAttribute('src');
}
async function loadPhoto(value) {
 const revision = ++profileRevision;
 displayPhoto(null);
 photoForm.hidden = true;
 contact.hidden=true;
 profileDetails.textContent='';
 createPassword.hidden=true;
 passwordInfo.textContent='';
 recovery.hidden=true;
 recovery.open=false;
 recoveryCodeField.value='';
 photoStatus.textContent = 'Cargando tu perfil…';
 try {
  const [identity,details] = await Promise.all([rpc('identity_status',{p_token:value}),rpc('profile_details',{p_token:value})]);
  if (revision !== profileRevision || token !== value) return;
  displayPhoto(identity?.photo,identity?.complete);
  if(details)showProfileDetails(details,value);
  photoStatus.textContent = identity?.complete ? '' : 'Completa tu perfil para pedir citas desde tu tarjeta.';
 } catch {
  if (revision === profileRevision && token === value) photoStatus.textContent = 'No pudimos cargar tu perfil. Pulsa Actualizar sellos para volver a intentar.';
 }
}
async function prepareProfilePhoto(file){
 if(!file||file.size>20*1024*1024)throw Error('Elige una foto de hasta 20 MB.');
 const source=URL.createObjectURL(file);
 const image=new Image();
 try{image.src=source;await image.decode();}
 catch{throw Error('Elige una foto que se pueda abrir.');}
 finally{URL.revokeObjectURL(source);}
 const canvas=document.createElement('canvas');
 const side=Math.min(image.naturalWidth,image.naturalHeight);
 canvas.width=canvas.height=320;
 canvas.getContext('2d').drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,320,320);
 return canvas.toDataURL('image/jpeg',.76);
}
photoForm.addEventListener('submit',async event=>{
 event.preventDefault();
 const {given,family,photo}=photoForm.elements;
 const button=photoForm.querySelector('button');
 const value=token;
 if(!value||button.disabled)return;
 button.disabled=true;
 reportButton(button,'Guardando perfil…',false);
 photoStatus.textContent='Guardando tu perfil…';
 try{
  const image=photo.files[0]?await prepareProfilePhoto(photo.files[0]):null;
  if(token!==value){resetButton(button);return;}
  const updated=await rpc('complete_identity',{p_token:value,p_given:given.value,p_family:family.value,p_photo:image});
  if(token!==value){resetButton(button);return;}
  photoForm.reset();
  show(updated,value);
  reportButton(button,'✓ Perfil guardado');
 }catch(error){
  if(token===value){
   photoStatus.textContent=error.message;
   reportButton(button,'No se pudo guardar · Reintentar');
  }else resetButton(button);
 }finally{button.disabled=false;}
});
function profileButton(id) {
 const button = document.createElement('button');
 button.type = 'button';
 button.textContent = 'Ver foto de socia';
 button.onclick = async () => {
  const access = session;
  button.disabled = true;
  try {
   const photo = await rpc('staff_profile',{p_member:id},access);
   if (access !== session || !button.isConnected) return;
   if (!photo) { say('La socia todavía no ha guardado su foto.','fan-admin-status'); return; }
   const image = document.createElement('img');
   image.alt = 'Foto de perfil de la socia '+id;
   image.width = image.height = 88;
   image.style.cssText = 'display:block;object-fit:cover;border-radius:50%';
   image.src = photo;
   button.replaceWith(image);
  } catch(error) { if(access === session) say(error.message,'fan-admin-status'); }
  finally { button.disabled = false; }
 };
 return button;
}

function installClubHelp(){

 const entry=document.createElement('aside');
 entry.id='eli-floating-help';
 entry.setAttribute('aria-label','Asistente ELI');
 entry.innerHTML=`<style>
#eli-floating-help{--eli-offset:calc(88px + env(safe-area-inset-bottom,0px));position:fixed;right:max(16px,env(safe-area-inset-right));bottom:var(--eli-offset);z-index:1200;color:#51263e;font:15px/1.45 system-ui,sans-serif}
@media(min-width:901px){#eli-floating-help{--eli-offset:24px}}
#eli-floating-help button{font:inherit;cursor:pointer}
#eli-floating-help .eli-orb{display:grid;place-items:center;margin-left:auto;width:58px;height:58px;padding:0;border:0;border-radius:20px;background:transparent;overflow:visible}
#eli-floating-help .eli-logo{display:block;width:58px;height:58px;overflow:visible;pointer-events:none;filter:drop-shadow(0 5px 8px #5624415c)}
#eli-floating-help .eli-orb:hover .eli-logo,#eli-floating-help .eli-orb[aria-expanded="true"] .eli-logo{filter:drop-shadow(0 5px 8px #5624415c) drop-shadow(0 0 5px #ffd77d80)}
#eli-floating-help .eli-orbit-light{transform-box:view-box;transform-origin:29px 30px}
#eli-floating-help .eli-fragment{display:none;transform-box:view-box;transform-origin:50% 50%}
#eli-floating-help .eli-fragment[data-piece="top-left"]{--eli-x:-8px;--eli-y:-7px;--eli-spin:-34deg}
#eli-floating-help .eli-fragment[data-piece="top-right"]{--eli-x:9px;--eli-y:-7px;--eli-spin:40deg}
#eli-floating-help .eli-fragment[data-piece="bottom-right"]{--eli-x:8px;--eli-y:8px;--eli-spin:-27deg}
#eli-floating-help .eli-fragment[data-piece="bottom-left"]{--eli-x:-8px;--eli-y:7px;--eli-spin:33deg}
@media(prefers-reduced-motion:no-preference){
 #eli-floating-help .eli-orbit-light{animation:eli-light-orbit 3.2s linear infinite}
 #eli-floating-help .is-analyzing .eli-whole{display:none}
 #eli-floating-help .is-analyzing .eli-fragment{display:inline;animation:eli-fragment-orbit 1.35s cubic-bezier(.45,0,.25,1) infinite}
}
@keyframes eli-light-orbit{to{transform:rotate(360deg)}}
@keyframes eli-fragment-orbit{
 0%{transform:rotate(0deg) translate(0,0) rotate(0deg)}
 22%{transform:rotate(12deg) translate(var(--eli-x),var(--eli-y)) rotate(var(--eli-spin))}
 69%{transform:rotate(266deg) translate(var(--eli-x),var(--eli-y)) rotate(var(--eli-spin))}
 100%{transform:rotate(360deg) translate(0,0) rotate(0deg)}
}
#eli-floating-help button:focus-visible,#eli-floating-help input:focus-visible{outline:2px solid #8e3e65;outline-offset:3px}
#fan-eli-help{position:absolute;right:0;bottom:70px;width:min(350px,calc(100vw - 32px));max-height:max(130px,calc(100dvh - var(--eli-offset) - 86px));overflow:auto;box-sizing:border-box;padding:16px;border:1px solid #c58ba8;border-radius:18px;background:#fff4f8;box-shadow:0 10px 32px #41213c36}
#fan-eli-help[hidden]{display:none!important}
#fan-eli-help header{display:flex;align-items:center;justify-content:space-between;gap:8px}
#fan-eli-help header strong{font:700 23px Georgia,serif}
#fan-eli-help button{border:1px solid #a65c81;border-radius:9px;background:#84375d;color:#fff;padding:7px 10px}
#fan-eli-help label{display:block;margin:.65rem 0 .4rem}
#fan-eli-help input{display:block;box-sizing:border-box;width:100%;padding:8px;margin-top:4px;border:1px solid #b887a2;border-radius:8px;font:inherit;background:white;color:#51263e}
#fan-eli-answer{display:grid;gap:7px;max-height:210px;overflow:auto}
#fan-eli-answer p{max-width:92%;box-sizing:border-box;margin:0;padding:8px 10px;border-radius:12px;background:white;overflow-wrap:anywhere}
#fan-eli-actions,#fan-eli-support{display:flex;flex-wrap:wrap;gap:.45rem;margin:.5rem 0}
#fan-eli-support[hidden]{display:none}
#fan-eli-answer button{display:block;margin-top:.5rem}
</style><button class="eli-orb" type="button" aria-label="Abrir asistente ELI" aria-expanded="false" aria-controls="fan-eli-help">
<svg class="eli-logo" viewBox="0 0 58 58" aria-hidden="true" focusable="false">
 <defs>
  <linearGradient id="eddeli-eli-gold" x2="1" y2="1">
   <stop stop-color="#fff1c6"/><stop offset=".42" stop-color="#ffbdab"/><stop offset=".72" stop-color="#b97069"/><stop offset="1" stop-color="#ffdfaf"/>
  </linearGradient>
  <radialGradient id="eddeli-eli-rose" cx=".25" cy=".12" r=".93">
   <stop stop-color="#db7c9b"/><stop offset=".34" stop-color="#9c305e"/><stop offset=".78" stop-color="#591433"/><stop offset="1" stop-color="#8b254c"/>
  </radialGradient>
  <linearGradient id="eddeli-eli-trail" x1="0" y1="0" x2="0" y2="1">
   <stop stop-color="#ffbf65" stop-opacity="0"/>
   <stop offset=".55" stop-color="#e4a241" stop-opacity=".55"/>
   <stop offset="1" stop-color="#ffd979"/>
  </linearGradient>
  <path id="eddeli-eli-diamond" d="M22 5Q29 -2 36 5Q43 13 53 22Q60 29 53 36Q43 45 36 53Q29 60 22 53Q15 45 5 36Q-2 29 5 22Q15 13 22 5Z"/>
  <g id="eddeli-eli-emblem">
   <use href="#eddeli-eli-diamond" fill="url(#eddeli-eli-gold)"/>
   <use href="#eddeli-eli-diamond" fill="url(#eddeli-eli-rose)" transform="translate(1.74 1.74) scale(.94)"/>
   <text x="29" y="39" text-anchor="middle" fill="#ffe0a0" font-family="system-ui,sans-serif" font-weight="700" font-size="34">e</text>
  </g>
  <clipPath id="eli-piece-top-left"><path d="M0 0H28L31 18L24 24L30 30L18 32L10 27L0 30Z"/></clipPath>
  <clipPath id="eli-piece-top-right"><path d="M28 0H58V25L44 28L39 23L30 30L24 24L31 18Z"/></clipPath>
  <clipPath id="eli-piece-bottom-right"><path d="M58 25V58H31L34 44L27 38L30 30L39 23L44 28Z"/></clipPath>
  <clipPath id="eli-piece-bottom-left"><path d="M0 30L10 27L18 32L30 30L27 38L34 44L31 58H0Z"/></clipPath>
 </defs>
 <use class="eli-whole" href="#eddeli-eli-emblem"/>
 <g class="eli-fragment" data-piece="top-left"><use href="#eddeli-eli-emblem" clip-path="url(#eli-piece-top-left)"/></g>
 <g class="eli-fragment" data-piece="top-right"><use href="#eddeli-eli-emblem" clip-path="url(#eli-piece-top-right)"/></g>
 <g class="eli-fragment" data-piece="bottom-right"><use href="#eddeli-eli-emblem" clip-path="url(#eli-piece-bottom-right)"/></g>
 <g class="eli-fragment" data-piece="bottom-left"><use href="#eddeli-eli-emblem" clip-path="url(#eli-piece-bottom-left)"/></g>
 <g class="eli-orbit-light">
  <path d="M35.3 15.84A15.5 15.5 0 0 1 44.5 30" fill="none" stroke="url(#eddeli-eli-trail)" stroke-width="1.7" stroke-linecap="round"/>
  <circle cx="44.5" cy="30" r="3.1" fill="#ffc15b" opacity=".3"/>
  <circle cx="44.5" cy="30" r="1.8" fill="#fff5bf" stroke="#b87725" stroke-width=".6"/>
 </g>
</svg></button><section id="fan-eli-help" aria-label="Chat con ELI" hidden><header><strong>ELI</strong><button type="button" data-close>Cerrar</button></header><p id="fan-eli-greeting"></p><p id="fan-eli-context"></p><nav id="fan-eli-actions" aria-label="Acciones de ELI"></nav><button type="button" data-support aria-expanded="false" aria-controls="fan-eli-support">Resolver un problema</button><nav id="fan-eli-support" aria-label="Soluciones de ELI" hidden></nav><div id="fan-eli-answer" role="log" aria-live="polite" aria-label="Conversación"></div><form><label>Tu pregunta<input name="question" required maxlength="180" placeholder="Ej. No aparece mi sello" autocomplete="off"></label><button>Enviar</button> <button type="button" data-eli-voice aria-pressed="false">🎙 Hablar</button><p data-eli-voice-status role="status" style="margin:.35rem 0 0"></p></form></section>`;
 document.body.append(entry);
 const toggle=entry.querySelector('.eli-orb');
 const panel=entry.querySelector('#fan-eli-help');
 let pendingReplies=0;
 function startLogoSearch(){
  if(window.matchMedia('(prefers-reduced-motion: no-preference)').matches){
   toggle.classList.add('is-analyzing');
  }
 }
 entry.querySelector('.eli-fragment').addEventListener('animationiteration',()=>{
  if(pendingReplies===0)toggle.classList.remove('is-analyzing');
 });
 async function analyzeReply(reply){
  const requestConversation=conversation;
  pendingReplies++;
  try{await reply();}
  finally{
   if(requestConversation===conversation)pendingReplies--;
  }
 }
 const greeting=panel.querySelector('#fan-eli-greeting');
 const actions=panel.querySelector('#fan-eli-actions');
 const support=panel.querySelector('#fan-eli-support');
 const supportToggle=panel.querySelector('[data-support]');
 const answer=panel.querySelector('#fan-eli-answer');
 const form=panel.querySelector('form');
 const close=panel.querySelector('[data-close]');
 let conversation=0;
 function setOpen(open){
  panel.hidden=!open;
  toggle.setAttribute('aria-expanded',String(open));
  if(!open){
   conversation++;
   pendingReplies=0;
   if(listening)recognition.abort();
   answer.replaceChildren();
   setSupport(false);
   form.reset();
   toggle.focus();
   return;
  }
  refreshContext();
  form.reset();
  close.focus();
 }
 toggle.onclick=()=>setOpen(panel.hidden);
 close.onclick=()=>setOpen(false);
 entry.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  if(!panel.hidden){event.stopPropagation();setOpen(false);}
 });
 const replies={
  services:'En el panel público del Club, abre Pedir citas para ver las fotos, tratamientos y precios.',
  rewards:'Ganas acceso anticipado a turnos con 1 sello, un detalle con 3, un 5 % de descuento con 6 y una decoración especial en dos uñas con 9.',
  appointment:'Entra al Club y pulsa Pedir citas; no necesitas tarjeta. Elige un tratamiento, fecha y hora. Guarda tu carnet y toca Enviar cita por WhatsApp. El salón confirma el turno.',
  card:'Entra en Mi tarjeta para conocer los beneficios sin código. Si ya eres socia, accede con tu número y contraseña. Solo si necesitas recuperar una tarjeta antigua tendrás la opción de utilizar tu código previo. Si eres nueva, pide una cita y completa Mi perfil para activar tu tarjeta.',
  restricted:'Para proteger tus datos, consulta tu información personal en Mi perfil o utiliza el formulario oficial de acceso.'
 };
 const academy=['Academia','Abre Academia para ver las etapas de ELI Beauty Academy. Los módulos se desbloquean según tu progreso.'];
 const access=['Acceso y registro','Si eres estudiante, entra con tu cuenta aprobada. Si todavía no tienes cuenta, usa Solicitar registro desde Acceso.'];
 const contexts={
  inicio:['Inicio','Desde Inicio puedes explorar las áreas, entrar a la academia o abrir el Club de Fans ELI.'],
  areas:['Explorar áreas','Toca una casilla para abrir el área. Las que indican Próximamente están en preparación.'],
  cocina:['Cocina y gastronomía','El curso de Cocina está en preparación. Por ahora su vista está reservada a administración.'],
  'club-eli':['Club de Fans ELI','El panel es público. En Pedir citas puedes reservar sin cuenta. Tu perfil, tarjeta y premios son privados.'],
  acceso:access,'login-alumno':access,registro:access,
  'login-admin':['Acceso de administración','Usa tu cuenta administrativa autorizada para abrir el panel.'],
  admin:['Administración','Desde el panel puedes abrir Alumnos, Cursos, Exámenes, Certificados, Cocina y Club de Fans ELI.'],
  'admin-alumnos':['Gestión de alumnos','En esta sección puedes revisar las solicitudes de matrícula y gestionar el acceso de estudiantes.'],
  'admin-cursos':['Gestión de cursos','Aquí puedes revisar los cursos y módulos de la academia.'],
  'admin-examenes':['Gestión de exámenes','Aquí puedes revisar las evaluaciones y las preguntas de cada examen.'],
  'admin-certificados':['Certificados','Aquí puedes gestionar las acreditaciones de la academia.'],
  'admin-config':['Configuración','Aquí puedes consultar el estado de tu cuenta administrativa y la conexión.'],
  estudiante:['Mi formación','Desde tu panel puedes consultar tus cursos, progresos, exámenes y certificados.'],
  academia:academy,modulo:academy,
  cursos:['Mis cursos','Aquí aparecen tus cursos disponibles. Abre un curso para ver sus módulos y continuar.'],
  'course-detail':['Detalle del curso','En esta pantalla puedes ver los módulos de tu curso y abrir los disponibles.'],
  biblioteca:['Biblioteca','Aquí encuentras los recursos de estudio disponibles para tu cuenta.'],
  notificaciones:['Notificaciones','Aquí puedes consultar tus avisos de EDDELI.'],
  perfil:['Mi perfil','Aquí puedes revisar tu cuenta y la información disponible para tu perfil.']
 };
 const catalogTopics=[
  [/\b(belleza|estetica|pestanas)\b/,'beauty'],
  [/\b(cocina|gastronomia|recetas)\b/,'food'],
  [/\b(salud|bienestar)\b/,'health'],
  [/\b(tecnologia|informatica|innovacion|digital)\b/,'technology'],
  [/\b(arte|creatividad|fotografia|diseno)\b/,'art'],
  [/\b(idiomas?|ingles|italiano|frances)\b/,'languages'],
  [/\b(negocios|emprendimiento|desarrollo personal|productividad|liderazgo)\b/,'business'],
  [/\b(formacion profesional|academias)\b/,'professional'],
  [/\b(nuevas areas|mas areas)\b/,'more']
 ];
 const adminTopics=[
  [/\b(socias?|invitaciones|pagos?|visitas?)\b|\bcitas? del club\b/,'club'],
  [/\b(alumn[oa]s?|estudiantes?|inscripciones?|matriculas?|solicitudes?)\b/,'admin-alumnos'],
  [/\b(examen(?:es)?|evaluaciones?|preguntas)\b/,'admin-examenes'],
  [/\b(certificados?|acreditaciones?)\b/,'admin-certificados'],
  [/\b(cursos?|modulos?|lecciones?)\b/,'admin-cursos'],
  [/\b(ajustes|configuracion)\b/,'admin-config']
 ];
 const openPage=(page,label,allowed)=>[label,()=>window.go(page),allowed];
 function clubAction(label,view){
  return [label,()=>{window.openClubHome();window.ELIClubNavigate(view);}];
 }
 function actionButton([label,activate,allowed,keepOpen]){
  return clubButton(label,()=>{
   if(allowed&&!allowed()){
    syncSession();
    respond('Vuelve a entrar con la cuenta autorizada para abrir esta sección.');
    return;
   }
   if(!keepOpen)setOpen(false);
   activate();
  });
 }
 function respond(message,...options){
  const row=clubText('p',message);
  row.append(...options.filter(Boolean).map(actionButton));
  answer.append(row);
  if(answer.children.length>12)answer.firstElementChild.remove();
  answer.scrollTop=answer.scrollHeight;
 }
 function normalize(value){return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
 function locationContext(){
  const page=document.querySelector('main.content > .view.active')?.id||'inicio';
  const detail=document.getElementById('area-detail');
  const heading=page==='areas'&&detail&&!detail.hidden?detail.querySelector('h2')?.textContent:null;
  return heading?[page,heading,'Esta área está en preparación. Puedes volver a la cuadrícula para explorar las áreas disponibles.']:[page,...(contexts[page]||contexts.inicio)];
 }
 function accountRole(){
  if(typeof currentUser==='undefined'||typeof currentProfile==='undefined')return '';
  if(!currentUser?.email_confirmed_at||currentProfile?.id!==currentUser.id||currentProfile.approval_status!=='approved')return '';
  return currentProfile.role;
 }
 const verifiedEddeliAdmin=()=>accountRole()==='admin';
 const verifiedStudent=()=>accountRole()==='student';
 const privateSession=()=>({
  user:typeof currentUser==='undefined'?null:currentUser?.id,
  role:accountRole(),
  member:token,
  staff:session
 });
 let lastSession=privateSession();
 function sameSession(snapshot){
  const now=privateSession();
  return now.user===snapshot.user&&now.role===snapshot.role&&now.member===snapshot.member&&now.staff===snapshot.staff;
 }
 function syncSession(){
  if(!sameSession(lastSession)){
   answer.replaceChildren();
   form.reset();
   lastSession=privateSession();
  }
 }
 const exploreAction=openPage('areas','Explorar áreas');
 const registerAction=clubAction('Requisitos del curso','academy');
 const bookingAction=clubAction('Pedir cita','appointment');
 const trainingAction=openPage('estudiante','Abrir Mi formación',verifiedStudent);
 const libraryAction=openPage('biblioteca','Abrir Biblioteca',()=>Boolean(accountRole()));
 const signInAction=openPage('login-alumno','Acceder a EDDELI');
 const adminAction=openPage('admin','Abrir Administración',verifiedEddeliAdmin);
 const memberAccessAction=['Entrar en mi tarjeta',()=>{window.openClubHome();openPublicAccess('card');}];
 const communityRecoveryAction=['Recuperar Comunidad',()=>location.assign('./comunidad.html#recuperar-perfil')];
 const adminStudentsAction=openPage('admin-alumnos','Revisar solicitudes',verifiedEddeliAdmin);
 const staffAction=['Abrir gestión del Club',()=>window.openClubAdministration(),verifiedEddeliAdmin];
 const inChat=(label,action,allowed)=>[label,action,allowed,true];
 let activeCheck;
 function runSupportTask(task,retry){
  if(activeCheck===conversation)return;
  startLogoSearch();
  const requestedAt=conversation;
  const identity=privateSession();
  const current=()=>!panel.hidden&&conversation===requestedAt&&sameSession(identity);
  activeCheck=requestedAt;
  void analyzeReply(async()=>{
   try{await task(current,identity);}
   catch{if(current())respond('No pude completar la comprobación. Puedes intentarlo de nuevo.',retry);}
   finally{if(activeCheck===requestedAt)activeCheck=undefined;}
  });
 }
 function checkConnection(){
  runSupportTask(async current=>{
   const [club,academy,community]=await Promise.allSettled([
    rpc('academy_eligibility',{p_token:null}),
    fetch(SUPABASE_URL+'/auth/v1/health',{
     headers:{apikey:SUPABASE_KEY},signal:AbortSignal.timeout(10000)
    }),
    fetch(base+'/rest/v1/club_community_profiles?select=id&limit=1',{
     method:'HEAD',headers:{apikey:key},signal:AbortSignal.timeout(10000)
    })
   ]);
   if(!current())return;
   const status=[
    ['Club',club.status==='fulfilled'],
    ['Acceso a Academia',academy.status==='fulfilled'&&academy.value.ok],
    ['Comunidad',community.status==='fulfilled'&&community.value.ok]
   ].map(([area,ok])=>area+': '+(ok?'responde':'la comprobación falló'));
   respond(status.join(' · '),connectionAction);
  },connectionAction);
 }
 function checkCard(){
  if(!token){
   respond('Entra con tu número de socia para que pueda comprobar tu tarjeta.',memberAccessAction,
    latestGuestBooking?clubAction('Activar tarjeta con mi cita','profile'):bookingAction);
   return;
  }
  runSupportTask(async (current,identity)=>{
   let updated;
   try{updated=await refreshClubCard(identity.member);}
   catch{
    if(current())respond('No pude actualizar tu tarjeta. Reintenta o vuelve a entrar si tu sesión caducó.',cardSupportAction,memberAccessAction);
    return;
   }
   if(!current()||!updated)return;
   respond('Tarjeta actualizada. '+eliStampProgress(updated),clubAction('Ver tarjeta','card'));
  },cardSupportAction);
 }
 function checkBooking(){
  if(!latestGuestBooking){
   respond('No encontré una cita pendiente de vincular en esta pestaña. Si ya tienes un comprobante, consérvalo y consulta con el salón antes de pedir otra cita.',bookingAction);
   return;
  }
  if(!token){
   respond('Encontré tu solicitud de cita en esta pestaña. Si ya eres socia, entra con tu tarjeta para vincularla. Si eres nueva, completa tu perfil.',
    memberAccessAction,clubAction('Activar tarjeta con mi cita','profile'));
   return;
  }
  respond('Hay una cita pendiente de vincular. EDDELI comprobará que corresponda a tu tarjeta.',
   inChat('Vincular mi cita',()=>{
    runSupportTask(async (current,identity)=>{
     try{
      const linked=await linkPendingClubBooking(identity.member);
      if(current())respond(linked?'Cita vinculada a tu tarjeta. El salón todavía confirma el turno.':'No queda una cita pendiente de vincular.',clubAction('Ver tarjeta','card'));
     }catch{
      if(current())respond('No se pudo vincular la cita. Conserva el comprobante y consulta con el salón si los datos de tu cita y tarjeta son distintos.',bookingSupportAction);
     }
    },bookingSupportAction);
   },()=>Boolean(token&&latestGuestBooking)));
 }
 function helpWithAccess(question=''){
  if(/\bcomunidad\b/.test(question)){
   respond('Usa tu correo y el código que guardaste en Comunidad para elegir una contraseña nueva.',communityRecoveryAction);
   return;
  }
  respond('Elige la cuenta que necesitas recuperar. Usa el formulario de esa cuenta para introducir tus datos.',
   memberAccessAction,communityRecoveryAction,signInAction);
 }
 function checkAdministration(){
  if(!verifiedEddeliAdmin())return;
  runSupportTask(async current=>{
   const [academy,club]=await Promise.allSettled([
    supabaseClient.from('profiles').select('id',{head:true,count:'exact'}).eq('role','student').eq('approval_status','pending').abortSignal(AbortSignal.timeout(10000)),
    rpc('is_staff',{},session||undefined)
   ]);
   if(!current())return;
   const pending=academy.status==='fulfilled'&&!academy.value.error&&Number.isInteger(academy.value.count)
    ? 'Solicitudes de estudiantes pendientes: '+academy.value.count+'.'
    : 'No pude consultar las solicitudes de estudiantes.';
   const staff=club.status==='fulfilled'&&club.value===true
    ? 'La sesión del equipo del Club está disponible.'
    : 'Abre la gestión del Club para entrar con tu cuenta de equipo.';
   respond(pending+' '+staff,adminStudentsAction,staffAction);
  },adminSupportAction);
 }
 const connectionAction=inChat('Comprobar conexión',checkConnection);
 const cardSupportAction=inChat('Actualizar mi tarjeta',checkCard);
 const bookingSupportAction=inChat('Revisar mi cita',checkBooking);
 const courseSupportAction=inChat('Revisar mi inscripción',()=>runSupportTask(answerOwnRegistration,courseSupportAction));
 const accessSupportAction=inChat('Recuperar mi acceso',()=>helpWithAccess());
 const adminSupportAction=inChat('Revisar gestión',checkAdministration,verifiedEddeliAdmin);
 function setSupport(open){
  support.hidden=!open;
  supportToggle.setAttribute('aria-expanded',String(open));
  if(!open){support.replaceChildren();return;}
  const tools=[accessSupportAction,bookingSupportAction,cardSupportAction,courseSupportAction,connectionAction];
  if(verifiedEddeliAdmin())tools.push(adminSupportAction);
  support.replaceChildren(...tools.map(actionButton));
 }
 supportToggle.onclick=()=>setSupport(support.hidden);
 function refreshContext(){
  syncSession();
  const [page,area]=locationContext();
  greeting.textContent='Hola, soy ELI. ¿En qué te puedo ayudar?';
  panel.querySelector('#fan-eli-context').textContent='Estás en '+area+'.';
  const course=verifiedStudent()?trainingAction:registerAction;
  const shortcuts=page==='club-eli'
   ?[bookingAction,clubAction('Mi tarjeta','card'),course]
   :[exploreAction,bookingAction,course];
  if(verifiedEddeliAdmin())shortcuts.push(adminAction);
  actions.replaceChildren(...shortcuts.map(actionButton));
  if(!support.hidden)setSupport(true);
 }
 const main=root.parentElement;
 const observer=new MutationObserver(()=>{if(!panel.hidden)refreshContext();});
 for(const view of main.querySelectorAll(':scope > .view'))observer.observe(view,{attributes:true,attributeFilter:['class','hidden']});
 const areaDetail=document.getElementById('area-detail');
 if(areaDetail)observer.observe(areaDetail,{attributes:true,attributeFilter:['hidden'],childList:true});
 observer.observe(get('fan-signout'),{attributes:true,attributeFilter:['hidden']});
 if(typeof supabaseClient!=='undefined'){
  supabaseClient.auth.onAuthStateChange(()=>{if(!panel.hidden)queueMicrotask(refreshContext);});
 }
 function answerArea(key){
  const area=typeof learningAreas==='undefined'?null:learningAreas[key];
  if(!area)return false;
  if(key==='beauty'){
   respond(area.description,accountRole()?openPage('academia','Abrir Academia',()=>Boolean(accountRole())):registerAction);
   return true;
  }
  if(key==='food'&&verifiedEddeliAdmin()){
   respond('Puedes abrir el curso de Cocina desde tu sesión de administración.',
    ['Abrir Cocina',()=>window.openLearningArea('food'),verifiedEddeliAdmin]);
   return true;
  }
  respond(area.name+' · '+area.status+'. '+area.description,['Ver esta área',()=>{
   if(window.go('areas'))window.openLearningArea(key);
  }]);
  return true;
 }
 function answerAdmin(question){
  if(!verifiedEddeliAdmin()){
   respond('Para gestionar EDDELI, abre una sesión de administración autorizada.',signInAction);
   return;
  }
  const route=adminTopics.find(([pattern])=>pattern.test(question))?.[1];
  if(route==='club'){
   respond('Abre la gestión del Club para verificar reservas, confirmar pagos o consultar solicitudes.',
    ['Administrar el Club',()=>window.openClubAdministration(),verifiedEddeliAdmin]);
   return;
  }
  if(route){
   respond(contexts[route][1],openPage(route,'Abrir '+contexts[route][0].toLowerCase(),verifiedEddeliAdmin));
   return;
  }
  respond('Desde Administración puedes gestionar la Academia, Cocina y el Club.',adminAction);
 }
 async function answerStamps(){
  const sessionAtRequest=privateSession();
  if(!sessionAtRequest.member){
   respond('Abre tu tarjeta para consultar tus sellos y el próximo beneficio.',clubAction('Abrir Mi tarjeta','card'));
   return;
  }
  const conversationAtRequest=conversation;
  try{
   const current=await rpc('card',{p_token:sessionAtRequest.member});
   if(!panel.hidden&&conversationAtRequest===conversation&&sameSession(sessionAtRequest)){
    respond(current?eliStampProgress(current):'Vuelve a entrar en tu tarjeta para consultar el progreso.');
   }
  }catch{
   if(!panel.hidden&&conversationAtRequest===conversation&&sameSession(sessionAtRequest))respond('No pude consultar tus sellos. Intenta de nuevo.');
  }
 }
 async function answerOwnStudies(){
  if(!verifiedStudent()){
   respond('Entra con tu cuenta de estudiante para consultar tu progreso.',signInAction);
   return;
  }
  const sessionAtRequest=privateSession();
  const conversationAtRequest=conversation;
  const stillOpen=()=>!panel.hidden&&conversationAtRequest===conversation&&sameSession(sessionAtRequest);
  try{
   const [modules,progress]=await Promise.all([
    supabaseClient.from('academy_modules').select('id').eq('published',true),
    supabaseClient.from('module_progress').select('module_id').eq('student_id',sessionAtRequest.user).eq('completed',true)
   ]);
   if(!stillOpen())return;
   if(modules.error||progress.error)throw Error();
   const completed=new Set(progress.data.map(step=>step.module_id));
   const total=modules.data.length;
   const done=modules.data.filter(step=>completed.has(step.id)).length;
   respond(total?done+' de '+total+' etapas aprobadas.':'El progreso de tus etapas todavía no está disponible.',trainingAction);
  }catch{
   if(stillOpen())respond('No pude consultar tu progreso. Puedes volver a intentarlo.',trainingAction);
  }
 }
 async function answerOwnRegistration(){
  const sessionAtRequest=privateSession();
  if(!sessionAtRequest.member){
   respond('Puedes enviar una solicitud o consultar tu cuenta desde el registro del curso.',registerAction);
   return;
  }
  const conversationAtRequest=conversation;
  const stillOpen=()=>!panel.hidden&&conversationAtRequest===conversation&&sameSession(sessionAtRequest);
  try{
   const eligibility=await rpc('academy_eligibility',{p_token:sessionAtRequest.member});
   if(!stillOpen())return;
   if(!eligibility){
    respond('Vuelve a entrar en tu tarjeta para comprobar la inscripción.',memberAccessAction);
    return;
   }
   if(!eligibility.profile_complete){
    respond('Para solicitar el curso, completa tu perfil privado con foto y todos tus datos.',clubAction('Completar mi perfil','profile'));
    return;
   }
   if(!eligibility.has_booking){
    respond('Para solicitar el curso, primero pide una cita con tu tarjeta.',bookingAction);
    return;
   }
   const state=await getAcademyRegistrationStatus(sessionAtRequest.member);
   if(!stillOpen())return;
   respond({
    not_registered:'Todavía no tienes una solicitud registrada para el curso.',
    confirm_email:'Tu solicitud está pendiente de confirmar tu correo desde el enlace del registro.',
    pending:'Tu solicitud está pendiente de que la administración la revise.',
    approved:'Tu solicitud fue aprobada. Puedes acceder a la Academia con tu cuenta de estudiante.'
   }[state],registerAction);
  }catch{
   if(stillOpen())respond('No pude consultar el estado de tu inscripción. Puedes revisarlo desde el curso.',registerAction);
  }
 }
 const voice=panel.querySelector('[data-eli-voice]');
 const voiceStatus=panel.querySelector('[data-eli-voice-status]');
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const recognition=Recognition&&'processLocally' in Recognition.prototype?new Recognition():null;
 let listening=false;
 if(!recognition){voice.hidden=true;voiceStatus.textContent='Puedes escribir tu pregunta en este navegador.';}
 else{
  recognition.processLocally=true;
  recognition.lang='es-ES';
  recognition.interimResults=false;
  function showListening(active){
   listening=active;
   voice.textContent=active?'Detener':'🎙 Hablar';
   voice.setAttribute('aria-pressed',String(active));
  }
  recognition.onstart=()=>{showListening(true);voiceStatus.textContent='Te escucho…';};
  recognition.onend=()=>{showListening(false);if(voiceStatus.textContent==='Te escucho…')voiceStatus.textContent='';};
  recognition.onresult=event=>{
   if(panel.hidden)return;
   form.elements.question.value=Array.from(event.results,result=>result[0].transcript).join(' ').slice(0,180);
   voiceStatus.textContent='Revisa tu pregunta y pulsa Enviar.';
   form.elements.question.focus();
  };
  recognition.onerror=event=>{
   if(event.error!=='aborted')voiceStatus.textContent='No pude escuchar la pregunta. Puedes volver a intentar o escribirla.';
  };
  voice.onclick=()=>{
   try{if(listening)recognition.stop();else recognition.start();}
   catch{voiceStatus.textContent='El micrófono ya está en uso. Espera un momento o escribe tu pregunta.';}
  };
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const input=form.elements.question;
  const question=normalize(input.value.trim());
  if(!question)return;
  startLogoSearch();
  syncSession();
  input.value='';voiceStatus.textContent='';
  if(/\b(?:olvide|recuperar|perdi|cambiar) (?:mi |la |el )?(?:contrasena|acceso)(?: (?:de |del |de la )?(?:comunidad|club|academia))?[.!?]*$/.test(question)){
   helpWithAccess(question);return;
  }
  if(/\b(contrasenas?|claves?|pin|tokens?|credenciales?|datos privados?|correos?|telefonos?|direcciones?)\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ .-]?){7,}/.test(question)){
   respond(replies.restricted,openPage('perfil','Abrir Mi perfil'));
   return;
  }
  const [page,,hint]=locationContext();
  if(/\b(revisar gestion|diagnostico de administracion|solicitudes pendientes)\b/.test(question)&&verifiedEddeliAdmin()){
   checkAdministration();return;
  }
  if(/\b(diagnostico|comprobar conexion|revisar conexion|no carga|no funciona)\b/.test(question)&&!(/\b(sellos?|tarjetas?|qr|citas?|turnos?|inscripcion)\b/.test(question))){
   checkConnection();return;
  }
  if(/\b(vincular mi cita|revisar mi cita|no aparece mi cita|no sale mi cita)\b/.test(question)){
   checkBooking();return;
  }
  if(/\b(actualizar mi tarjeta|revisar mi tarjeta|no aparece mi sello|no sale mi sello|no se acredito mi sello|(?:qr|sello) no funciona)\b/.test(question)){
   checkCard();return;
  }
  if(/\b(no puedo entrar|no me deja entrar|problemas de acceso)\b/.test(question)){
   helpWithAccess(question);return;
  }
  const management=/\b(administr\w*|gestion\w*|aprob\w*|rechaz\w*|bloqu\w*|borr\w*|elimin\w*|emitir|expedir|edit\w*|modific\w*|confirmar pago|registrar pago)\b/;
  if(management.test(question)||page.startsWith('admin')&&adminTopics.some(([pattern])=>pattern.test(question))){
   if(/\b(cocina|gastronomia)\b/.test(question)&&answerArea('food'))return;
   answerAdmin(question);return;
  }
  if(/\b(ayuda|donde estoy|que puedo hacer)\b/.test(question)){respond(hint);return;}
  if(/\b(qr|escanear|escaneo)\b/.test(question)){
   respond('Escanea el QR del salón el día de tu cita. EDDELI acreditará el sello en tu tarjeta de forma automática.',clubAction('Abrir Mi tarjeta','card'));return;
  }
  if(/\b(sellos?|premios?|beneficios?|descuento|gano)\b/.test(question)){
   if(/\b(cuantos?|falt\w*|proxim\w*|mis sellos|mi tarjeta)\b/.test(question)&&/\bsellos?\b/.test(question)){
    void analyzeReply(answerStamps);return;
   }
   const match=question.match(/\b(1|3|6|9|uno|un|tres|seis|nueve)\s+sellos?\b/);
   const count=match&&({uno:1,un:1,tres:3,seis:6,nueve:9}[match[1]]||Number(match[1]));
   respond(count?'Con '+count+(count===1?' sello desbloqueas ':' sellos desbloqueas ')+milestones[count]+'.':replies.rewards,clubAction('Ver premios','rewards'));
   return;
  }
  if(/\b(precios?|cuesta|coste)\b/.test(question)){
   const service=[...prices.entries()].find(([key])=>question.includes(normalize(key.split('|')[1])));
   if(service){
    respond(service[0].split('|')[1]+': '+service[1].toFixed(2)+' CUP. Con el 5 % de descuento por reserva, el total es '+(service[1]*.95).toFixed(2)+' CUP.',bookingAction);return;
   }
  }
  if(/\b(citas?|turnos?|reserv\w*|servicios?|precios?)\b/.test(question)){respond(replies.appointment,bookingAction);return;}
  if(/\b(tarjetas?|socia|invitacion)\b/.test(question)){respond(replies.card,clubAction('Abrir Mi tarjeta','card'));return;}
  if(/\b(club|mis premios)\b/.test(question)){respond(contexts['club-eli'][1],['Abrir Club de Fans ELI',()=>window.openClubHome()]);return;}
  if(/\b(estado|como va|pendiente)\b/.test(question)&&/\b(inscripcion|registro|matricula|solicitud)\b/.test(question)){
   runSupportTask(answerOwnRegistration,courseSupportAction);return;
  }
  if(/\b(matricul\w*|inscrib\w*|inscripcion|registr\w*)\b/.test(question)){
   respond('Para solicitar el curso, completa tu perfil del Club con foto y solicita una cita. La administración revisará tu inscripción.',registerAction);return;
  }
  if(/\b(certificados?|acreditaciones?)\b/.test(question)){
   respond('Tus certificados se consultan desde el perfil de estudiante.',verifiedStudent()?openPage('perfil','Ver mis certificados',verifiedStudent):signInAction);return;
  }
  if(/\b(mi progreso|cuantas etapas|cuantos modulos)\b/.test(question)){void analyzeReply(answerOwnStudies);return;}
  if(/\b(examen(?:es)?|evaluaciones?|calificaciones?|progreso|mi formacion|mis cursos|continuar)\b/.test(question)){
   respond('En Mi formación encontrarás el siguiente paso de tu curso, tu progreso y tus exámenes.',verifiedStudent()?trainingAction:signInAction);return;
  }
  if(/\b(biblioteca|materiales de estudio)\b/.test(question)){
   respond('La Biblioteca tiene recursos de tu academia.',accountRole()?libraryAction:signInAction);return;
  }
  if(/\b(notificaciones?|avisos?)\b/.test(question)){
   respond('Consulta los avisos de EDDELI.',openPage('notificaciones','Abrir Notificaciones'));return;
  }
  if(/\b(perfil|mi cuenta)\b/.test(question)){
   respond('Puedes consultar y actualizar tu perfil en su pantalla privada.',page==='club-eli'?clubAction('Abrir Mi perfil del Club','profile'):openPage('perfil','Abrir Mi perfil'));return;
  }
  if(/\b(acceso|entrar|iniciar sesion)\b/.test(question)){respond(access[1],signInAction);return;}
  const area=catalogTopics.find(([pattern])=>pattern.test(question))?.[1];
  if(area&&answerArea(area))return;
  if(/\b(academia|estudiar|cursos?|modulos?|lecciones?)\b/.test(question)){answerArea('beauty');return;}
  respond('Puedo ayudarte a encontrar una función de EDDELI. '+hint,exploreAction);
 };
}
installClubHelp();


const ownerMemberPanel=document.createElement('section');
ownerMemberPanel.hidden=true;
ownerMemberPanel.setAttribute('aria-label','Ficha privada de socia');
get('fan-staff-account').after(ownerMemberPanel);
let ownerMemberRevision=0;
const membershipLabels={active:'Activa',blocked:'Bloqueada',removed:'Dada de baja'};

function closeOwnerMember(){
 ownerMemberRevision++;
 ownerMemberPanel.hidden=true;
 ownerMemberPanel.replaceChildren();
}

async function showOwnerMember(member,opener,notice=''){
 const access=session;
 if(!access)return;
 const revision=++ownerMemberRevision;
 const isCurrent=()=>revision===ownerMemberRevision&&access===session;
 const close=clubButton('Cerrar ficha',()=>{
  closeOwnerMember();
  opener.focus();
 });
 const status=clubStatus();
 status.textContent='Cargando ficha…';
 if(!notice){
  ownerMemberPanel.replaceChildren(close,status);
  ownerMemberPanel.hidden=false;
  close.focus();
 }
 try{
  const data=await rpc('owner_member_view',{p_member:member},access);
  if(!isCurrent())return;
  if(!data?.card)throw Error('No encontramos esta cuenta.');
  const {card,state,requests,history}=data;
  const total=card.stamps9??card.stamps;
  const heading=clubText('h3',card.name+' · Socia n.º '+card.id);
  heading.tabIndex=-1;
  const stamps=document.createElement('ol');
  stamps.className='fan-overview-stamps';
  stamps.setAttribute('aria-label','Sellos del carnet');
  for(let index=0;index<9;index++){
   const earned=index<total;
   const stamp=clubText('li',earned?'✓':String(index+1));
   stamp.classList.toggle('fan-earned',earned);
   stamp.setAttribute('aria-label','Sello '+(index+1)+(earned?' confirmado':' pendiente'));
   stamps.append(stamp);
  }
  const benefits=[
   ['decoracion',card.decoration],['detalle',card.detail_rewards],
   ['descuento',card.discount],['final',card.final_rewards]
  ].filter(([,count])=>count>0).map(([key,count])=>rewards[key]+' × '+count);
  if(total>0)benefits.unshift(milestones[1]);
  const visits=document.createElement('ol');
  for(const visit of card.stamp_visits??[]){
   visits.append(clubText('li',visit.detail||catalog.find(row=>row[0]===visit.service)?.[1]||'Visita confirmada'));
  }
  const carnet=document.createElement('section');
  carnet.className='fan-loyalty';
  carnet.append(clubText('h4','Carnet'),stamps,clubText('p',total+' de 9 sellos'));
  const requestsList=document.createElement('ul');
  for(const request of requests){
   requestsList.append(clubText('li',[
    new Date(request.created).toLocaleDateString('es'),(request.service??'').split('|').pop(),
    request.paid?'Visita registrada':'Pendiente',request.preference,rewards[request.reward]
   ].filter(Boolean).join(' · ')));
  }
  const historyList=document.createElement('ul');
  for(const action of history){
   historyList.append(clubText('li',new Date(action.changed).toLocaleString('es')+
    ' · '+membershipLabels[action.previous]+' → '+membershipLabels[action.state]));
  }
  const controls=document.createElement('div');
  const actions=[
   ['blocked','Bloquear','La socia perderá el acceso al Club.','Bloqueando…','✓ Socia bloqueada'],
   ['removed','Dar de baja','La socia perderá el acceso al Club. Su historial se conservará.','Dando de baja…','✓ Socia dada de baja'],
   ['active','Reactivar','La socia podrá volver a acceder al Club.','Reactivando…','✓ Socia reactivada']
  ];
  for(const [next,label,consequence,pending,success] of actions){
   if(next===state||(state==='removed'&&next==='blocked'))continue;
   const action=clubButton(label,async event=>{
    const button=event.currentTarget;
    if(button.disabled||!isCurrent()||!window.confirm(label+' a '+card.name+' (socia n.º '+card.id+')? '+consequence))return;
    const buttons=Array.from(controls.querySelectorAll('button'));
    buttons.forEach(button=>{button.disabled=true;});
    status.textContent='Guardando…';
    reportButton(button,pending,false);
    try{
     await rpc('owner_set_membership',{p_member:member,p_expected:state,p_state:next},access);
    }catch(error){
     if(isCurrent()){
      status.textContent=error.message;
      reportButton(button,'No se pudo completar · Reintentar');
      buttons.forEach(control=>{control.disabled=false;});
     }
     return;
    }
    if(!isCurrent())return;
    reportButton(button,success,false);
    status.textContent=success;
    setTimeout(()=>{if(isCurrent())void showOwnerMember(member,opener,success);},2200);
   });
   controls.append(action);
  }
  status.textContent=notice;
  ownerMemberPanel.replaceChildren(heading,close,clubText('p','Estado de la membresía: '+membershipLabels[state]),
   carnet,...(visits.children.length?[clubText('h4','Visitas de este carnet'),visits]:[]),
   clubText('h4','Beneficios'),clubText('p',benefits.join(' · ')||'Todavía no hay premios disponibles.'),
   clubText('h4','Solicitudes de cita'),requestsList.children.length?requestsList:clubText('p','Sin solicitudes.'),
   clubText('h4','Gestionar acceso'),controls,status,clubText('h4','Historial privado de cambios'),
   historyList.children.length?historyList:clubText('p','Sin cambios registrados.'));
  heading.focus({preventScroll:Boolean(notice)});
 }catch(error){
  if(isCurrent()&&notice){
   const priorStatus=ownerMemberPanel.querySelector('[role="status"]');
   if(priorStatus)priorStatus.textContent=notice+' Vuelve a abrir la ficha para actualizar los datos.';
  }else if(isCurrent())status.textContent=error.message;
 }
}

function invitationEntry(){
 const hash=location.hash.match(/^#inscripcion-club=([0-9a-f-]{36})$/i);
 if(!hash||typeof window.go!=='function')return false;
 window.go('club-eli');openPublicAccess('card');get('fan-join').parentElement.hidden=false;get('fan-join').parentElement.open=true;
 get('fan-join').elements.invite.value=hash[1];history.replaceState(null,'',location.pathname+location.search);return true;
}
function passwordResetEntry(){
 const match=location.hash.match(/^#club-restablecer=(\d{1,16})\.([0-9a-f]{64})$/i);
 const form=get('fan-password-reset');
 if(!match||!form||typeof window.go!=='function')return false;
 resetCredentials={p_member:match[1],p_reset:match[2]};
 window.go('club-eli');openPublicAccess('card');
 form.hidden=false;
 history.replaceState(null,'',location.pathname+location.search);
 return true;
}
window.ELIClubNavigate=(view)=>{
 if(view==='academy'){academyButton.click();return;}
 publicAccess.hidden=true;member.hidden=false;
 openMemberView(view,false);
};
window.openClubAcademyRegistration=()=>{
 window.openClubHome();
 if(root.classList.contains('active'))academyButton.click();
 return false;
};
window.openClubHome=()=>{
 const result=window.go('club-eli');
 if(!root.classList.contains('active'))return result;
 publicReturn=null;publicAccess.hidden=true;member.hidden=false;updatePublicClub();openMemberView('menu',false);
 return result;
};
const fallbackEntry=get('fan-public-entry');
if(fallbackEntry)fallbackEntry.hidden=true;
if(location.hash==='#club-eli')window.openClubHome();
if(location.hash==='#citas-club-eli'||location.hash==='#tarjeta-club-eli'){
 window.openClubHome();openMemberView(location.hash==='#tarjeta-club-eli'?'card':'appointment',false);
}
if(location.hash==='#datos-tarjeta-club-eli'){
 window.openClubHome();
 try{if(localStorage.getItem('eddeli.club.card'))publicReturn='profile';}catch{}
 openMemberView('profile',false);
}
function eliStampProgress(data){
 const total=data.stamps9??data.stamps;
 return 'Tienes '+total+' de 9 sellos. '+(total===9
  ?'Completaste tu tarjeta. Tu próxima cita acreditada abre una tarjeta nueva.'
  :'Escanea el QR del salón el día de tu próxima cita para desbloquear el sello '+(total+1)+'.');
}
let claimingStamp=false;
async function claimSalonStamp(){
 if(!token||claimingStamp)return;
 const access=token;
 claimingStamp=true;
 try{
  const result=await rpc('claim_booking_stamp',{p_token:access});
  if(token!==access)return;
  isStampEntry=false;
  history.replaceState(null,'',location.pathname+location.search+'#club-eli');
  show(result.card,access);openMemberView('card');
  say((result.added?'Sello acreditado. ':'No hay una cita de hoy pendiente de sello en tu tarjeta. ')+'ELI: '+eliStampProgress(result.card));
  if(!result.added)get('fan-status').append(clubButton('Volver a consultar mi sello',claimSalonStamp));
 }catch(error){say(error.message);}
 finally{claimingStamp=false;}
}
async function salonStampEntry(){
 window.openClubHome();
 isStampEntry=true;
 let saved=token;
 try{saved||=localStorage.getItem('eddeli.club.card');}catch{}
 if(saved){
  try{if(!token)await load(saved);await finishClubAccess(saved);return;}catch{}
 }
 openPublicAccess('card');
 say('Entra en tu tarjeta para acreditar el sello de tu cita de hoy.');
}
window.addEventListener('hashchange',()=>{
 if(location.hash==='#club-sello')salonStampEntry();
});
if(isStampEntry)salonStampEntry();
else if(!passwordResetEntry()&&!invitationEntry()){
 try{const saved=localStorage.getItem('eddeli.club.card');if(saved)load(saved).catch(error=>say(error.message));}catch{}
}
})();
