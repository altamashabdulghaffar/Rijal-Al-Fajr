// Offline-only identity. A device account cannot sign in to Supabase or grant a role.
const RafDevice=(()=>{
  const enc=new TextEncoder();
  let db;
  async function store(mode,task){
    if(!db)db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open("raf-device-v1",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("accounts");
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve(req.result);
    });
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("accounts",mode);
      let value,error;
      tx.oncomplete=()=>resolve(value);
      tx.onabort=()=>reject(error||tx.error);
      task(tx.objectStore("accounts"),data=>{value=data},reason=>{error=Error(reason);tx.abort()});
    });
  }
  const read=id=>store("readonly",(s,done)=>{s.get(id).onsuccess=e=>done(e.target.result)});
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const params=(id,rev,iv)=>({name:"AES-GCM",iv,additionalData:enc.encode(JSON.stringify([id,rev]))});
  async function write(ctx,revision,raw){
    const {id,key,salt}=ctx,iv=random(12),next=revision+1;
    const body=await crypto.subtle.encrypt(params(id,next,iv),key,enc.encode(raw));
    return store("readwrite",(s,done,fail)=>{
      s.get(id).onsuccess=e=>{
        const old=e.target.result;
        if(old?old.revision!==revision||String(old.salt)!==String(salt):revision!==0)return fail("RAF_CONFLICT");
        s.put({revision:next,body,salt,iv},id);
        done({revision:next});
      };
    });
  }
  async function open(email,password,initial){
    const id=email.trim().toLowerCase();
    if(!id||!password||initial&&password.length<12)throw Error("RAF_PASSWORD");
    const old=await read(id);
    if(initial&&old)throw Error("RAF_DUPLICATE");
    const salt=old?.salt||random(16);
    const key=await deriveKey(password,salt);
    const device={id,key,salt};
    if(initial){
      await write(device,0,JSON.stringify(initial));
      return {device,data:initial,rev:1};
    }
    if(!old)throw Error("Invalid login");
    return openWithKey(id,key,old);
  }
  async function openWithKey(id,key,old){
    old=old||await read(id);
    if(!old)throw Error("Invalid login");
    const device={id,key,salt:old.salt};
    let raw;
    try{raw=await crypto.subtle.decrypt(params(id,old.revision,old.iv),key,old.body)}
    catch{throw Error("Invalid login")}
    return {device,data:JSON.parse(new TextDecoder().decode(raw)),rev:old.revision};
  }
  async function enrollmentKey(id,password){
    const account=await open(id,password);
    return deriveKey(password,account.device.salt,true);
  }
  async function deriveKey(password,salt,extractable=false){
    const material=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveKey"]);
    const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,
      {name:"AES-GCM",length:256},extractable,["encrypt","decrypt"]);
    return key;
  }
  function base64(bytes){
    let text="";
    for(let start=0;start<bytes.length;start+=16384)text+=String.fromCharCode(...bytes.subarray(start,start+16384));
    return btoa(text);
  }
  function decode(value){
    if(typeof value!=="string")throw Error("RAF_BAD_DATA");
    const raw=atob(value),out=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
    return out;
  }
  // Backups never contain a session, account credentials, or a selectable identity.
  // The destination is derived from the signed-in account, never from the file.
  const backupParams=(scope,iv)=>({name:"AES-GCM",iv,additionalData:enc.encode(JSON.stringify(["RijalAlFajr",2,scope]))});
  async function seal(scope,password,raw){
    const salt=random(16),iv=random(12);
    const key=await deriveKey(password,salt);
    const bytes=await crypto.subtle.encrypt(backupParams(scope,iv),key,enc.encode(raw));
    return {app:"RijalAlFajr",schemaVersion:2,salt:base64(salt),iv:base64(iv),body:base64(new Uint8Array(bytes))};
  }
  async function unseal(scope,password,file){
    if(file?.app!=="RijalAlFajr"||file.schemaVersion!==2)throw Error("RAF_BAD_DATA");
    const salt=decode(file.salt),iv=decode(file.iv),body=decode(file.body);
    if(salt.length!==16||iv.length!==12||body.length>12582928)throw Error("RAF_BAD_DATA");
    const key=await deriveKey(password,salt);
    return new TextDecoder().decode(await crypto.subtle.decrypt(backupParams(scope,iv),key,body));
  }
  const exists=()=>store("readonly",(s,done)=>{s.count().onsuccess=e=>done(e.target.result>0)});
  return {open,write,exists,seal,unseal,enrollmentKey,openWithKey,base64,decode};
})();