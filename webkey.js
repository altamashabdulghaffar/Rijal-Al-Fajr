// Browser-only account unlock. No remote identity assertion.
const RafWebKey=(()=>{
  const available=()=>isSecureContext&&(location.protocol==="https:"||location.hostname==="localhost")&&!!window.PublicKeyCredential&&!!navigator.credentials;
  const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
  const encode=id=>new TextEncoder().encode(id);
  const slot=async id=>"raf-key-v1-"+RafDevice.base64(new Uint8Array(await crypto.subtle.digest("SHA-256",encode(id))));
  const has=async id=>!!localStorage.getItem(await slot(id));
  const remove=async id=>localStorage.removeItem(await slot(id));
  const extensions=first=>({prf:{eval:{first}}});
  const output=c=>c?.getClientExtensionResults().prf?.results?.first;
  async function obtain(rawId,seed){
    const credential=await navigator.credentials.get({publicKey:{challenge:bytes(32),timeout:60000,
      userVerification:"required",allowCredentials:[{type:"public-key",id:rawId}],extensions:extensions(seed)}});
    return output(credential);
  }
  async function wrapping(material){
    if(!material)throw Error("RAF_KEY_UNAVAILABLE");
    return crypto.subtle.importKey("raw",material,"AES-GCM",false,["wrapKey","unwrapKey"]);
  }
  const params=(id,iv)=>({name:"AES-GCM",iv,additionalData:encode(id)});
  async function link(id,password){
    const accountKey=await RafDevice.enrollmentKey(id,password);
    const seed=bytes(32),iv=bytes(12);
    try{
      const c=await navigator.credentials.create({publicKey:{
        rp:{name:"Rijal Al-Fajr"},user:{id:bytes(32),name:id,displayName:id},
        challenge:bytes(32),pubKeyCredParams:[-7,-257].map(alg=>({type:"public-key",alg})),
        authenticatorSelection:{residentKey:"preferred",userVerification:"required"},
        attestation:"none",timeout:60000,extensions:extensions(seed)}});
      if(!c?.getClientExtensionResults().prf?.enabled&&!output(c))throw Error();
      const wrap=await wrapping(output(c)||await obtain(c.rawId,seed));
      const encrypted=await crypto.subtle.wrapKey("raw",accountKey,wrap,params(id,iv));
      const record=[seed,c.rawId,iv,encrypted].map(item=>RafDevice.base64(new Uint8Array(item)));
      localStorage.setItem(await slot(id),JSON.stringify(record));
    }catch(err){if(err.name==="QuotaExceededError")throw err;throw Error("RAF_KEY_UNAVAILABLE")}
  }
  async function unlock(id){
    const record=localStorage.getItem(await slot(id));
    if(!record)throw Error("RAF_KEY_MISSING");
    try{
      const [seed,rawId,iv,encrypted]=JSON.parse(record).map(RafDevice.decode);
      const wrap=await wrapping(await obtain(rawId,seed));
      const key=await crypto.subtle.unwrapKey("raw",encrypted,wrap,params(id,iv),"AES-GCM",false,["encrypt","decrypt"]);
      return await RafDevice.openWithKey(id,key);
    }catch{throw Error("RAF_KEY_UNAVAILABLE")}
  }
  return {available,has,remove,link,unlock};
})();