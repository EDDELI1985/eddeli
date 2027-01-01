// One browser can remember several independent appointments. Only an opaque
// selector lives in sessionStorage. A lost HTTP response must not strand a chat.
(() => {
 "use strict";
 const dbName="eli-citas-local-v1", table="citas", marker="eli-citas-guardadas";
 const selection="eli-cita-en-uso", temp="eli-booking-chat";
 const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,"0")).join("");
 const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
 const valid=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
 const bytes=s=>new TextEncoder().encode(s);
 const digest=async s=>hex(await crypto.subtle.digest("SHA-256",bytes(s)));
 const fail=reason=>{throw Error(reason)};
 async function dbOp(mode,operation){
  return new Promise((resolve,reject)=>{
   const open=indexedDB.open(dbName,1);
   open.onupgradeneeded=()=>open.result.createObjectStore(table,{keyPath:"id"});
   open.onerror=open.onblocked=()=>reject(Error("storage"));
   open.onsuccess=()=>{
    const db=open.result;
    try{
     const tx=db.transaction(table,mode),request=operation(tx.objectStore(table));
     tx.oncomplete=()=>{db.close();resolve(request.result)};
     tx.onabort=()=>{db.close();reject(Error("storage"))};
    }catch{db.close();reject(Error("storage"))}
   };
  });
 }
 const get=id=>dbOp("readonly",t=>t.get(id));
 const records=async()=> (await dbOp("readonly",t=>t.getAll())).sort((a,b)=>b.at-a.at);
 async function rememberFlag(){
  try{
   if(!(await records()).length)localStorage.removeItem(marker);
  }catch{}
 }
 async function wrap(id,data){
  const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const box=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:bytes(id)},key,bytes(JSON.stringify(data)));
  return {id,iv,box,key,at:Date.now()};
 }
 async function read(row){
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:row.iv,additionalData:bytes(row.id)},row.key,row.box);
  const data=JSON.parse(new TextDecoder().decode(plain));
  if(!valid(data.access)||(data.original&&!valid(data.original)))fail("storage");
  return data;
 }
 async function forgetLocal(id){
  await dbOp("readwrite",t=>t.delete(id));
  if(sessionStorage.getItem(selection)===id)sessionStorage.removeItem(selection);
  await rememberFlag();
 }
 function select(id){
  sessionStorage.setItem(selection,id);
  sessionStorage.removeItem(temp);
 }
 async function selected(){
  const id=sessionStorage.getItem(selection);
  if(!valid(id))return null;
  const row=await get(id);
  if(!row)return null;
  const value=await read(row);
  return value.original?null:{id,secret:value.access};
 }
 // Keep a sealed pending operation before rotating the credential. Verify that
 // the browser can read it back before asking the server to invalidate anything.
 async function prepare(original){
  const id=await digest(original);
  let row=await get(id);
  if(!row){
   const staged=await wrap(id,{original,access:random()});
   try{await dbOp("readwrite",t=>t.add(staged))}catch(e){if(!await get(id))throw e}
   row=await get(id);
  }
  await read(row);
  const uid=JSON.parse(localStorage.getItem("sb-ywkqfmxtceyktovyzhbt-auth-token")||"null")?.user?.id;
  localStorage.setItem(marker,uid?await digest(uid):"1");
  return row;
 }
 async function resolve(row,change){
  const data=await read(row);
  const renew=Date.now()-row.at>86400000;
  if(data.original||renew){
   if(!await change(data.original||data.access,data.access,false)){
    await forgetLocal(row.id);fail("denied");
   }
   const clean=await wrap(row.id,{access:data.access});
   // Never reinsert a record deleted by another tab while awaiting the server.
   await dbOp("readwrite",t=>{
    const r=t.get(row.id);
    r.onsuccess=()=>{if(r.result)t.put(clean)};
    return r;
   });
  }
  select(row.id);
  return {id:row.id,secret:data.access};
 }
 async function open(change){
  const guest=sessionStorage.getItem(temp);
  if(valid(guest)){
   let row;
   try{if(localStorage.getItem(marker))row=await get(await digest(guest))}catch{return {secret:guest}}
   return row?resolve(row,change):{secret:guest};
  }
  const id=sessionStorage.getItem(selection);
  if(!id&&!localStorage.getItem(marker))return null;
  const row=(valid(id)&&await get(id))||(await records())[0];
  if(!row){await rememberFlag();return null}
  return resolve(row,change);
 }
 async function save(secret,change){
  if(!valid(secret))fail("denied");
  let row;
  try{row=await prepare(secret)}catch{fail("storage")}
  return resolve(row,change);
 }
 async function forget(current,change){
  // Erase the local credential even without service. Never persist its replacement.
  await forgetLocal(current.id);
  sessionStorage.removeItem(temp);
  try{
   const channel=new BroadcastChannel("eli-citas-olvidadas");
   channel.postMessage(current.id);channel.close();
  }catch{}
  try{await change(current.secret,random(),true)}catch{}
  return {};
 }
 async function choices(){
  const rows=await records();
  return rows.map(({id,at})=>({id,at}));
 }
 window.eliDispositivo={open,save,forget,forgetLocal,selected,choices,select,selection};
})();
