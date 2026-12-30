// One in-memory Supabase session per tab. Guest storage is not the cloud cache.
function createRafCloud(api){
  const {tr:t,esc:e,sym:icon}=api,config=window.RAF_CLOUD||{};
  const enabled=!!(window.supabase&&window.isSecureContext&&/^https?:$/.test(location.protocol)&&
    /^(https:\/\/[a-z0-9.-]+(:\d+)?|http:\/\/(localhost|127\.0\.0\.1):\d+)$/i.test(config.url)&&
    /^sb_publishable_[a-zA-Z0-9_-]+$/.test(config.publishableKey));
  const admin=api.admin===true;
  const offlineInstall=!admin&&!enabled&&!!window.RAF_CLOUD&&!config.url&&!config.publishableKey&&!!window.crypto?.subtle;
  let device=offlineInstall,previousAccounts=false;
  const endpoint=location.origin+location.pathname;
  let client,owner=null,pending=null,mode="login",factor=null,totp=false,keys=[],busy=false,message="",failed=false;
  const blank=()=>({mine:[],published:[],policy:{pass:6,template:"formal"}});
  let recovering=false,feed=blank(),consoleData=null,tab="overview";
  const accountName="Account|اکاؤنٹ|الحساب|Account";
  const roles={user:"User|صارف|مستخدم|User",masjid_admin:"Masjid admin|مسجد منتظم|مسؤول مسجد|Masjid admin",moderator:"Moderator|نگران|مشرف|Moderator",scholar:"Islamic scholar|عالم دین|باحث شرعي|Aalim",super_admin:"Super admin|اعلیٰ منتظم|المسؤول العام|Super admin"};
  const states={
    local:"Saved on this device|اس آلے پر محفوظ|محفوظ على الجهاز|Device par save ho gaya",
    storage:"Not saved. Export a backup before leaving.|محفوظ نہیں ہوا۔ بیک اپ لیں۔|لم يتم الحفظ. صدّر نسخة.|Save nahi hua. Backup lein.",
    stale:"This profile changed in another tab. Export your changes before signing out.|دوسرے ٹیب میں تبدیلی ہوئی۔ پہلے بیک اپ لیں۔|تغير الملف في نافذة أخرى. صدّر نسخة.|Doosre tab mein change hua. Backup lein.",
    saved:"Synced|محفوظ ہو گیا|تمت المزامنة|Sync ho gaya",saving:"Saving…|محفوظ ہو رہا ہے|جارٍ الحفظ|Save ho raha hai",
    fresh:"Empty cloud record|خالی کلاؤڈ ریکارڈ|السجل السحابي فارغ|Cloud record khaali",
    offline:"Unsaved. Reconnect or export before leaving.|بند کرنے سے پہلے دوبارہ کوشش یا بیک اپ کریں۔|تغييرات غير محفوظة. أعد الاتصال أو صدّر نسخة.|Band karne se pehle backup lein ya reconnect karein.",
    conflict:"Newer cloud copy. Export this tab’s changes before reloading.|کلاؤڈ ریکارڈ نیا ہے۔ پہلے بیک اپ لیں۔|نسخة أحدث. صدّر تغييراتك قبل التحميل.|Cloud record badal gaya. Pehle backup lein."
  };
  const staff=()=>admin&&!!owner&&owner.role!=="user";
  const result=async req=>{const r=await req;if(r.error)throw r.error;return r.data};
  const rpc=(op,payload={})=>result(client.rpc("raf_action",{op,payload}));
  const read=()=>result(client.from("raf_records").select("revision,document").maybeSingle());
  const published=kind=>feed.published.filter(x=>x.kind===kind);
  const passkeys=()=>config.passkeys&&window.PublicKeyCredential&&window.isSecureContext;
  const badge=()=>owner?`<small translate="no" data-cloud-status ${owner.state==="saving"?"data-saving":""}>${e(t(states[owner.state]))}</small>`:"";
  function setState(ctx,state){
    if(owner!==ctx)return;
    ctx.state=state;
    const problem=["stale","storage","offline","conflict"].includes(state);
    for(const el of document.querySelectorAll("[data-cloud-status]")){
      el.toggleAttribute("data-saving",state==="saving");el.textContent=t(states[state]);el.classList.toggle("cloud-warning",problem);
    }
    if(problem)api.toast(t(states[state]),"warning");
  }
  function leave(){
    const previous=owner;
    if(previous)clearTimeout(previous.timer);
    recovering=false;owner=pending=factor=consoleData=null;totp=false;keys=[];feed=blank();tab="overview";mode="login";message="";
    device=offlineInstall;
    if(previous)api.leave();
  }
  async function logout(){
    leave();api.navigate("account");
    if(!client)return;
    try{await client.auth.signOut({scope:"local"})}finally{session.clear()}
  }
  async function flush(ctx=owner){
    if(ctx?.running)return ctx.inFlight;
    if(!ctx||owner!==ctx||!ctx.dirty||["stale","conflict"].includes(ctx.state))return;
    let finish;ctx.inFlight=new Promise(done=>{finish=done});
    ctx.running=true;setState(ctx,"saving");const raw=ctx.dirty;
    try{
      const v=ctx.device?await RafDevice.write(ctx.device,ctx.rev,raw):await rpc("sync",{revision:ctx.rev,body:JSON.parse(raw)});
      if(ctx!==owner)return;
      ctx.rev=v.revision;if(ctx.dirty===raw)ctx.dirty=null;
      setState(ctx,ctx.dirty?"saving":ctx.device?"local":"saved");
    }catch(err){
      if(ctx!==owner)return;
      if(ctx.device){setState(ctx,err.message.includes("RAF_CONFLICT")?"stale":"storage");return}
      if(/RAF_DENIED|RAF_MFA_REQUIRED/.test(err.message)){await logout();api.toast(reason(err),"warning");return}
      setState(ctx,err.message.includes("RAF_CONFLICT")?"conflict":"offline");
    }finally{
      ctx.running=false;finish();
      if(owner===ctx&&ctx.dirty&&ctx.state==="saving")void flush(ctx);
    }
  }
  function save(raw){
    const ctx=owner;ctx.dirty=raw;
    if(["conflict","stale"].includes(ctx.state))return;
    setState(ctx,ctx.device||navigator.onLine?"saving":"offline");
    clearTimeout(ctx.timer);ctx.timer=setTimeout(()=>flush(ctx),ctx.device?0:350);
  }
  async function sync(discard=false){
    const ctx=owner;if(!ctx||ctx.running||admin)return;
    if(ctx.device){await flush(ctx);return}
    if(ctx.dirty&&!discard){
      if(ctx.state==="conflict")throw Error("RAF_CONFLICT");
      await flush(ctx);if(ctx!==owner||ctx.dirty)return;
    }
    const before=ctx.dirty,rev=ctx.rev;
    const access=await rpc("start");
    if(ctx!==owner)return;
    if(access.uid!==ctx.id||access.role!==ctx.role){await logout();return}
    const [doc,v]=await Promise.all([read(),rpc("feed")]);
    if(ctx!==owner||ctx.running||before!==ctx.dirty||rev!==ctx.rev)return;
    feed=v;
    if(discard||(doc?.revision||0)!==rev){
      if(!doc)throw Error("No remote copy");
      const data=api.validate(doc.document);
      ctx.rev=doc.revision;ctx.dirty=null;api.enter(ctx.id,data);
    }
    setState(ctx,ctx.rev?"saved":"fresh");api.render();
  }
  async function begin(user){
    if(!user?.id)throw Error("RAF_DENIED");
    pending=user;mode="continue";
    const access=await rpc("start");
    const verified=(await result(client.auth.mfa.listFactors())).totp?.find(x=>x.status==="verified");
    totp=!!verified;
    if(access.mfa){
      if(!verified)throw Error("RAF_MFA_REQUIRED");
      factor={id:verified.id};mode="mfa";api.navigate("account");return;
    }
    if(access.uid!==user.id)throw Error("RAF_DENIED");
    if(admin){
      if(!verified||!["scholar","moderator","masjid_admin","super_admin"].includes(access.role))throw Error("RAF_STAFF");
      const [dashboard,v]=await Promise.all([rpc("admin"),rpc("feed")]);
      consoleData=dashboard;feed=v;owner={id:user.id,email:user.email,role:access.role};
      pending=factor=null;mode="login";api.render();return;
    }
    if(recovering){mode="reset";factor=null;api.navigate("account");return}
    const [doc,v]=await Promise.all([read(),rpc("feed")]);
    const data=doc?api.validate(doc.document):api.fresh(user.user_metadata?.full_name,user.user_metadata?.learning_level);
    feed=v;
    owner={id:user.id,email:user.email,role:access.role,rev:doc?.revision||0,dirty:null,running:false,state:doc?"saved":"fresh"};
    pending=factor=null;mode="login";
    api.enter(user.id,data);api.navigate("home");
  }
  async function refreshAdmin(){
    if(!staff())return;
    const ctx=owner,next=await rpc("admin");if(ctx===owner)consoleData=next;
  }
  async function change(op,payload){
    const ctx=owner;
    await rpc(op,payload);
    const next=await rpc("feed");
    if(owner!==ctx)return;
    feed=next;
    if(api.view()==="admin")await refreshAdmin();
    message=t("Saved|محفوظ|تم الحفظ|Save ho gaya");
  }
  function reason(err){
    const msg=String(err?.message||err);
    const phrases={
      RAF_KEY_EMAIL:"Enter the email of your device account first.|پہلے اپنے اکاؤنٹ کی ای میل لکھیں۔|اكتب بريد حسابك أولًا.|Pehle apna email likhein.",
      RAF_KEY_MISSING:"Sign in with your password and add a passkey in Account.|پاس ورڈ سے لاگ ان کر کے اکاؤنٹ میں پاس کی بنائیں۔|سجل الدخول بكلمة المرور وأضف المفتاح من الحساب.|Password se login kar ke Account mein passkey banayein.",
      RAF_KEY_UNAVAILABLE:"No compatible passkey was used. Use your password.|ہم آہنگ پاس کی نہیں ملی۔ پاس ورڈ استعمال کریں۔|لم يُستخدم مفتاح متوافق. استخدم كلمة المرور.|Compatible passkey nahi mili. Password use karein.",
      RAF_STAFF:"This account does not have staff access.|عملے کی اجازت درکار ہے۔|هذا الحساب غير مخول للإدارة.|Staff access nahi hai.",
      RAF_DUPLICATE:"This email already has a device account. Sign in.|اس ای میل کا اکاؤنٹ پہلے سے ہے۔|الحساب موجود بالفعل.|Account pehle se hai. Login karein.",
      RAF_PASSWORD:"Use at least 12 characters.|کم از کم ۱۲ حروف لکھیں۔|اكتب 12 حرفًا على الأقل.|12 characters zaroori hain.",
      RAF_DENIED:"Access denied or account blocked.|رسائی نہیں۔|تم رفض الوصول.|Access nahi hai.",
      RAF_MFA_REQUIRED:"Authenticator verification required.|تصدیق ضروری ہے۔|المصادقة مطلوبة.|Tasdeeq zaroori hai.",
      RAF_CONFLICT:states.conflict,RAF_STALE:"Refresh before reviewing.|دوبارہ لوڈ کریں۔|حدّث أولًا.|Refresh karein.",
      RAF_ENROLL_FIRST:"Verify an authenticator before promotion.|پہلے دو مرحلہ تصدیق مکمل کریں۔|فعّل المصادقة الثنائية أولًا.|Pehle 2FA zaroori hai.",
      RAF_RECENT_LOGIN:"Sign in again and delete within ten minutes.|دوبارہ لاگ ان کر کے دس منٹ میں حذف کریں۔|أعد الدخول واحذف خلال عشر دقائق.|Dobara login kar ke 10 minute mein delete karein.",
      RAF_INVALID_ENTRY:"Check the reference, times or answers.|حوالہ، وقت یا جواب دیکھیں۔|تحقق من المصدر أو الوقت أو الإجابات.|Hawala aur maloomat dekhein.",
      "PKCE code verifier":"Request a new link and open it in this same browser.|نیا لنک منگوائیں اور اسی براؤزر میں کھولیں۔|اطلب رابطًا جديدًا وافتحه في هذا المتصفح.|Naya link mangwa kar isi browser mein kholein.",
      "Failed to fetch":"Check the connection.|رابطہ چیک کریں۔|تحقق من الاتصال.|Connection dekhein.",
      "Invalid login":"Check your email and password.|ای میل اور پاس ورڈ چیک کریں۔|تحقق من البريد وكلمة المرور.|Email aur password check karein."
    };
    for(const [k,v] of Object.entries(phrases))if(msg.includes(k))return t(v);
    if(device)return t("Check your details and allow browser storage.|معلومات اور اسٹوریج چیک کریں۔|تحقق من البيانات والتخزين.|Details aur storage check karein.");
    return err?.__isAuthError?msg.slice(0,220):t("Request failed. Check setup and input.|درخواست ناکام۔ تفصیل اور ترتیبات دیکھیں۔|تعذر الطلب. تحقق من الإعدادات.|Setup aur maloomat check karein.");
  }
  async function run(fn){
    if(busy)return;
    busy=true;message="";failed=false;document.body.classList.add("hub-busy");
    const status=document.querySelector("#hub-message");if(status)status.textContent=t("Please wait…|انتظار کریں…|انتظر…|Intezaar karein…");
    try{await fn()}catch(err){
      if((owner&&/RAF_DENIED|RAF_MFA_REQUIRED/.test(err.message))||mode==="continue")await logout().catch(()=>{});
      failed=true;message=reason(err);api.toast(message,"error");
    }finally{
      busy=false;document.body.classList.remove("hub-busy");
      if(["account","admin"].includes(api.view())){
        const node=document.getElementById("hub-message");
        if(failed&&node){
          node.className="xwarn";node.textContent=message;
          for(const input of document.querySelectorAll(".hub-form input[name=password],.hub-form input[name=code]"))input.value="";
        }else api.render();
      }
    }
  }
  const session=new Map();
  async function boot(){
    if(!enabled)return;
    if(!admin&&window.crypto?.subtle){
      RafDevice.exists().then(found=>{
        previousAccounts=found;
        const button=document.querySelector('[data-hub=source]');
        if(button)button.hidden=!found;
      }).catch(()=>{});
    }
    // Only a temporary PKCE verifier survives a redirect. No tokens or records in localStorage.
    const verifier="raf-pkce-"+new URL(config.url).host;
    const storage={
      getItem:key=>key.endsWith("-code-verifier")?localStorage.getItem(verifier):session.get(key)||null,
      setItem:(key,value)=>{if(key.endsWith("-code-verifier"))localStorage.setItem(verifier,value);else session.set(key,value)},
      removeItem:key=>{if(key.endsWith("-code-verifier"))localStorage.removeItem(verifier);else session.delete(key)}
    };
    client=window.supabase.createClient(config.url,config.publishableKey,{auth:{
      storage,storageKey:"raf-"+crypto.randomUUID(),flowType:"pkce",detectSessionInUrl:false,persistSession:true,autoRefreshToken:true,experimental:{passkey:!!config.passkeys}
    }});
    client.auth.onAuthStateChange(event=>{if(event==="SIGNED_OUT"&&owner){leave();api.navigate("account")}});
    const query=new URLSearchParams(location.search);
    if(!admin&&(query.has("code")||query.has("error"))){
      history.replaceState(null,"",endpoint);api.navigate("account");
      await run(async()=>{
        if(query.has("error"))throw Error("Invalid login");
        const auth=await result(client.auth.exchangeCodeForSession(query.get("code")));
        if(query.get("flow")==="recovery"||auth.redirectType==="recovery"){recovering=true;await begin(auth.user)}
        else await begin(auth.user);
      });
    }
    setInterval(async()=>{
      const ctx=owner;if(!ctx||ctx.device||document.hidden||busy||!navigator.onLine)return;
      try{
        const access=await rpc("start");
        if(owner!==ctx)return;
        if(access.uid!==ctx.id||access.role!==ctx.role){await logout();return}
        await flush(ctx);
        if(owner!==ctx)return;
        const v=await rpc("feed");if(owner===ctx)feed=v;
      }catch(err){if(owner===ctx&&/RAF_DENIED|RAF_MFA_REQUIRED/.test(err.message))await logout()}
    },60000);
  }
  window.addEventListener("beforeunload",ev=>{if(owner?.dirty){ev.preventDefault();ev.returnValue=""}});
  window.addEventListener("online",()=>{if(owner&&!busy)void run(()=>sync())});
  window.addEventListener("pagehide",ev=>{if(ev.persisted&&(owner||pending)){leave();session.clear();api.render()}});

  const login="Sign in|لاگ ان|تسجيل الدخول|Login",register="Register|رجسٹر کریں|إنشاء حساب|Register",exit="Sign out|لاگ آؤٹ|تسجيل الخروج|Logout";
  const refresh="Refresh|تازہ کریں|تحديث|Refresh",cancel="Cancel|منسوخ|إلغاء|Wapas",remove="Delete account|اکاؤنٹ حذف کریں|حذف الحساب|Account mitayein";
  const kinds={mosque:"Masjids|مساجد|المساجد|Masajid",dua:"Duas|دعائیں|الأدعية|Duain",hadith:"Hadith|حدیث|الحديث|Hadith",quiz:"Quiz|کوئز|اختبار|Quiz",notice:"Announcements|اعلانات|الإعلانات|Elaanaat",report:"Support|مدد|الدعم|Madad"};
  const labels={approved:"Approved|منظور|معتمد|Manzoor",pending:"Pending|زیر غور|قيد المراجعة|Zair e ghaur",rejected:"Rejected|مسترد|مرفوض|Mustarad",archived:"Archived|محفوظ شدہ|مؤرشف|Archive",resolved:"Resolved|حل شدہ|محلول|Hal ho gaya"};
  const categories={faith:"Worship|عبادات|العبادات|Ibadat",stories:"Prophets & stories|انبیا اور واقعات|الأنبياء والقصص|Anbiya",life:"Daily life|روزمرہ|الحياة|Rozmarrah",quran:"Quran & Juz|قرآن اور پارے|القرآن والأجزاء|Quran"};
  const btn=(cmd,label,ic="",value="",cls="")=>`<button type="button" data-hub="${cmd}" data-val="${e(value)}" class="xbtn ${cls}">${ic?icon(ic):""}${t(label)}</button>`;
  const submit=(label="Submit|جمع کریں|إرسال|Bhejein")=>`<button class="xbtn on" type="submit">${icon("arrow-right")}${t(label)}</button>`;
  const field=(label,name,type="text",extra="required maxlength=160")=>`<label>${t(label)}<input class="input-field" type="${type}" name="${name}" ${extra}></label>`;
  const select=(label,name,values,val)=>`<label>${t(label)}<select class="input-field" name="${name}">${Object.entries(values).map(([key,label])=>`<option value="${key}" ${key===val?"selected":""}>${t(label)}</option>`).join("")}</select></label>`;
  const form=(cmd,html,key="")=>`<form class="hub-form" data-hub-form="${cmd}" data-val="${e(key)}">${html}</form>`;
  const box=(ic,title,html)=>`<section class="card xpanel"><h3>${icon(ic)} ${t(title)}</h3>${html}</section>`;
  const row=v=>`<div class="xrow">${v}</div>`;
  const nav=(id,label,ic)=>`<button type="button" class="xbtn" data-nav="${id}">${icon(ic)}${t(label)}</button>`;
  const wrap=html=>`<div class="xstack hub" translate="no">${html}<div id="hub-message" role="status" class="${failed?"xwarn":"hub-info"}">${e(message)}</div></div>`;
  const ref=url=>/^https:\/\/(sunnah\.com|quran\.com|tanzil\.net)\/\S+$/.test(url)?api.source(url,url):"";
  const when=d=>`<small>${e(new Date(d).toLocaleString())}</small>`;
  const codeForm=()=>form("verify",(factor.qr?`<p>${t("Scan with an authenticator and save the setup key privately.|کوڈ اسکین کریں۔ کلید محفوظ رکھیں۔|امسح بتطبيق المصادقة واحفظ المفتاح بسرية.|Code scan karein. Key mehfooz rakhein.")}</p><img alt="QR" class="hub-qr" src="${e(factor.qr)}"><code dir="ltr">${e(factor.secret)}</code>`:"")+
    field("Authenticator code|تصدیقی کوڈ|رمز المصادقة|Authenticator code","code","text",'required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6"')+submit("Verify|تصدیق|تحقق|Tasdeeq"));
  function signedOut(){
    return rafEntrance({admin,enabled:enabled&&!device,device,prior:enabled&&previousAccounts,canSwitch:enabled&&!admin,mode,t,icon,btn,submit,field,form,codeForm,login,register,refresh,exit,message,failed,e});
  }
  const draft=k=>form("submit",field(k==="quiz"?"Question|سوال|السؤال|Sawal":"Title|عنوان|العنوان|Unwaan","title","text","maxlength=250 required")+
    (k==="quiz"?select("Category|قسم|القسم|Qism","category",categories)+field("Correct answer|درست جواب|الإجابة الصحيحة|Sahi jawab","correct")+
    [1,2,3].map(i=>field(t("Alternative|متبادل|بديل|Doosra jawab")+" "+i,"alt"+i)).join(""):"")+
    (["report","notice"].includes(k)?`<label>${t("Message|پیغام|الرسالة|Paigham")}<textarea class="input-field" name="message" required maxlength="1500"></textarea></label>`:
    field("Reference|حوالہ|المصدر|Hawala","source","url",'required maxlength=500 placeholder="https://sunnah.com/… · quran.com · tanzil.net" dir="ltr"'))+
    (k==="notice"?field("Publish at (local time, blank for now)|مقامی وقت، ابھی کے لیے خالی|وقت النشر المحلي أو اتركه فارغًا|Local waqt ya abhi ke liye khaali","publish_at","datetime-local",""):"")+submit(),k);
  function details(item,manage=false){
    const {id,body:b,kind:k,status}=item,owns=item.self||!manage;
    const review=manage&&!owns&&status==="pending"&&((k==="mosque"&&["moderator","super_admin"].includes(owner.role))||
      (["dua","hadith","quiz"].includes(k)&&owner.role==="scholar"));
    const archive=status==="approved"&&(manage&&(owner.role==="super_admin"||owner.role==="scholar")||k==="mosque"&&owns);
    return `<article class="hub-entry"><div class="xrow spread"><strong><bdi>${e(b.title||b.name)}</bdi></strong><small>${t(kinds[k])} · ${t(labels[status])}</small></div>
      ${k==="mosque"?`<p><bdi>${e(b.area)}</bdi></p><div class="xrow">${["Fajr","Dhuhr","Asr","Maghrib","Isha","Friday","second","until"].filter(p=>b[p]).map(p=>`<span>${api.local(p)} <bdi>${e(b[p])}</bdi></span>`).join("")}</div>`:""}
      ${b.message?`<p><bdi>${e(b.message)}</bdi></p>`:""}
      ${k==="quiz"?`<p>${t(categories[b.category])} · ✓ ${e(b.correct)} · ${[b.alt1,b.alt2,b.alt3].map(e).join(" / ")}</p>`:""}
      ${b.source?ref(b.source):""}${item.reply?`<p>${icon("reply")} ${e(item.reply)}</p>`:""}
      ${when(k==="notice"?item.visible_at:item.updated_at)}
      ${manage&&k==="report"&&status==="pending"?form("resolve",field("Response|جواب|الرد|Jawab","reply","text","required maxlength=800")+submit("Resolve|حل کریں|حل|Hal karein"),id):""}
      ${review?row(btn("approved","Approve|منظور کریں|اعتماد|Manzoor","check",id,"on")+btn("rejected","Reject|مسترد کریں|رفض|Reject","x",id)):""}
      ${archive?btn("archived","Archive|ہٹائیں|أرشفة|Hatayein","archive",id):""}
      </article>`;
  }
  const announcements=()=>published("notice").length?box("megaphone",kinds.notice,published("notice").map(item=>`<article class="hub-entry" translate="no"><strong>${e(item.body.title)}</strong>${when(item.published)}<p>${e(item.body.message)}</p></article>`).join("")):"";
  const backupExport="Export backup|بیک اپ لیں|تصدير النسخة|Backup lein";
  const backupRestore="Restore my backup|اپنا بیک اپ بحال کریں|استعادة نسختي|Apna backup restore karein";
  const backupButtons=()=>btn("export",backupExport,"download")+btn("restore",backupRestore,"upload");
  function backupDialog(cmd){
    const restoring=cmd==="restore",title=restoring?backupRestore:backupExport;
    const note=restoring?
      "Use a protected backup from this account and its backup password.|اسی اکاؤنٹ کا محفوظ بیک اپ اور بیک اپ کا پاس ورڈ درج کریں۔|اختر نسخة محمية لهذا الحساب وأدخل كلمة مرور النسخة.|Isi account ki protected file aur backup password dein.":
      "Choose a separate backup password of at least 12 characters. Keep it safe. This file only restores to this account.|بیک اپ کا الگ پاس ورڈ کم از کم ۱۲ حروف کا رکھیں۔ یہ فائل صرف اسی اکاؤنٹ میں بحال ہوگی۔|اختر كلمة مرور منفصلة للنسخة من 12 حرفًا على الأقل. النسخة لهذا الحساب فقط.|Backup ka alag password 12 ya zyada characters ka rakhein. File sirf isi account mein restore hogi.";
    const attr='required minlength="12" maxlength="512" autocomplete="off"';
    const controls=(restoring?field("Backup file|بیک اپ فائل|ملف النسخة|Backup file","file","file",'required accept=".json,application/json"'):"")+
      field("Backup password|بیک اپ پاس ورڈ|كلمة مرور النسخة|Backup password","secret","password",attr)+
      (restoring?"":field("Confirm backup password|پاس ورڈ دوبارہ لکھیں|تأكيد كلمة المرور|Password dobara likhein","repeat","password",attr))+
      '<div id="backup-error" role="alert" class="xwarn"></div>'+submit(title)+'<button type="button" class="xbtn" data-action="close-modal">'+t(cancel)+'</button>';
    api.openModal('<div class="hub xstack" translate="no"><h2 class="font-bold">'+t(title)+'</h2><bdi>'+e(owner.email)+'</bdi><p>'+t(note)+'</p>'+form("private-backup",controls,cmd)+'</div>');
  }
  async function processBackup(cmd,fd){
    const ctx=owner,scope=ctx.device?"device:"+ctx.device.id:"cloud:"+new URL(config.url).origin+":"+ctx.id;
    const node=document.getElementById("backup-error"),secret=fd.get("secret");
    const active=()=>owner===ctx&&node?.isConnected;
    if(!active()||typeof secret!=="string"||secret.length<12)return;
    const status=msg=>{if(active())node.textContent=t(msg)};
    if(cmd==="export"){
      if(secret!==fd.get("repeat"))return status("Passwords do not match.|پاس ورڈ مختلف ہیں۔|كلمتا المرور غير متطابقتين.|Passwords match nahi karte.");
      const data=await RafDevice.seal(scope,secret,JSON.stringify(api.snapshot()));
      if(!active())return;
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
      a.download="rijal-private-"+new Date().toISOString().slice(0,10)+".json";
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);api.closeModal();return;
    }
    if(cmd!=="restore")return;
    const revision=ctx.rev,before=api.snapshot();
    const busyMsg="Save your changes before restoring.|پہلے تبدیلیاں محفوظ کریں۔|احفظ التغييرات أولًا.|Pehle changes save karein.";
    if(ctx.dirty||ctx.running)return status(busyMsg);
    let restored;
    try{
      const file=fd.get("file");
      if(!file?.size||file.size>17*1024*1024)throw Error();
      const backup=api.parse(await file.text());
      const raw=await RafDevice.unseal(scope,secret,backup);
      restored=api.validate(api.parse(raw));
      for(const m of restored.mosques||[])m.shared=false;
    }catch{
      return status("Cannot restore. Check the account, backup password and protected file. Older unsigned files cannot be verified.|اکاؤنٹ، بیک اپ پاس ورڈ اور فائل چیک کریں۔ پرانی فائل کی تصدیق ممکن نہیں۔|تحقق من الحساب وكلمة مرور النسخة والملف. لا يمكن التحقق من النسخ القديمة.|Account, backup password aur file check karein. Purani file verify nahi ho sakti.");
    }
    if(!active())return;
    if(ctx.rev!==revision||ctx.running||ctx.dirty||before!==api.snapshot())return status(busyMsg);
    if(!confirm(t("Replace your current records with this backup?|موجودہ ریکارڈ کی جگہ بیک اپ لائیں؟|استبدال سجلاتك بهذه النسخة؟|Apna current record replace karein?")))return;
    api.enter(ctx.id,restored);save(JSON.stringify(restored));api.render();await flush(ctx);
  }
  function loadPreview(){
    const local=blank();
    try{
      const settings=JSON.parse(localStorage.getItem("raf-preview-settings-v1")||"{}");
      if([4,5,6,7,8].includes(settings.pass))local.policy.pass=settings.pass;
      if(settings.template==="illustrated")local.policy.template=settings.template;
      for(const item of (Array.isArray(settings.notices)?settings.notices:[]).slice(0,20)){
        if(typeof item?.title==="string"&&typeof item.message==="string"&&Date.parse(item.at)<=Date.now()){
          local.published.push({kind:"notice",body:{title:item.title.slice(0,100),message:item.message.slice(0,500)},published:item.at});
        }
      }
    }catch{}
    return local;
  }
  function accountView(){
    if(!owner)return signedOut();
    const hero=api.hero("shield-check",t(accountName),e(owner.email),row(btn("logout",exit,"log-out")));
    if(owner.device){
      feed=loadPreview();
      return wrap(hero+announcements()+box("lock-keyhole","Private account|ذاتی اکاؤنٹ|حساب خاص|Zaati account",
        badge()+'<p>'+t("Only your records are open. Sign out before someone else uses this device.|صرف آپ کا ریکارڈ کھلا ہے۔ آلہ کسی اور کو دینے سے پہلے لاگ آؤٹ کریں۔|سجلاتك فقط مفتوحة. سجّل الخروج قبل إعطاء الجهاز لشخص آخر.|Sirf aap ka record khula hai. Device dene se pehle sign out karein.")+'</p>'+
        row(backupButtons()+(RafWebKey.available()?owner.device.linked?btn("unlink-device-key","Remove passkey link|پاس کی ہٹائیں|فصل المفتاح|Passkey hatayein","unlink"):btn("link-device-key","Add passkey|پاس کی بنائیں|إضافة مفتاح مرور|Passkey banayein","fingerprint"):"")+(owner.state==="storage"?btn("sync","Retry|دوبارہ|إعادة المحاولة|Dobara"):""))));
    }
    const backup=box("cloud-check","Personal sync|ذاتی ریکارڈ|المزامنة الشخصية|Zaati sync",
      `<p>${badge()} · ${t(roles[owner.role])}</p><small>${t("Changes sync automatically. Keep this tab open until synced. Sign in again after reloading.|تبدیلیاں خود محفوظ ہوتی ہیں۔ تصدیق تک ٹیب کھلا رکھیں۔ دوبارہ کھولنے پر لاگ ان کریں۔|تتم المزامنة تلقائيًا. أبقِ الصفحة مفتوحة حتى الحفظ وسجل الدخول بعد التحديث.|Sync hone tak tab khula rakhein. Reload ke baad dobara login karein.")}</small>`+
      row(btn("sync","Sync now|محفوظ کریں|مزامنة|Sync","refresh-cw")+backupButtons()+btn("reload","Load cloud copy|کلاؤڈ نقل لائیں|تحميل نسخة|Cloud copy","cloud-download")));
    const security=box("lock-keyhole","Security|حفاظت|الأمان|Hifazat",
      factor?codeForm()+btn("unenroll",cancel):
        (totp?t("Authenticator active|تصدیق فعال|المصادقة مفعلة|Authenticator active"):btn("enroll","Enable two-factor authentication|دو مرحلہ تصدیق|تفعيل المصادقة الثنائية|2FA on karein","shield-plus"))+
        (passkeys()?row(btn("register-key","Add passkey|پاس کی شامل کریں|إضافة مفتاح مرور|Passkey banayein","fingerprint")+btn("keys","My passkeys|میری پاس کیز|مفاتيح المرور|Meri passkeys","key"))+
        keys.map((k,i)=>row(e(k.friendly_name||k.id)+btn("remove-key","Remove|ہٹائیں|إزالة|Hatayein","trash-2",i))).join(""):"")+
        (owner.role==="super_admin"?"":`<details><summary>${t(remove)}</summary><p>${t("Deletes this account, its private record and submissions permanently. Sign in again if over ten minutes have passed.|اکاؤنٹ، ذاتی ریکارڈ اور شراکت مستقل حذف ہو گی۔ دس منٹ بعد دوبارہ لاگ ان کریں۔|حذف دائم للحساب والسجل والمساهمات. أعد الدخول بعد عشر دقائق.|Account, records aur submissions hamesha ke liye delete honge. 10 minute baad dobara login karein.")}</p>${form("delete",field("Type DELETE|DELETE لکھیں|اكتب DELETE|DELETE likhein","phrase","text",'pattern="DELETE" required autocomplete="off"')+submit(remove))}</details>`));
    const support=box("message-square",kinds.report,`<small>${t("Moderators can see reports. Omit private worship details.|نگران رپورٹ دیکھ سکتے ہیں۔ نجی عبادت کی تفصیل نہ لکھیں۔|يرى المشرفون البلاغات. لا تذكر تفاصيل عبادتك الخاصة.|Moderator report dekhte hain. Ibadat ka record na bhejein.")}</small>`+draft("report"));
    const propose=box("send","Submit for review|جائزے کے لیے بھیجیں|إرسال للمراجعة|Review ke liye bhejein",
      ["dua","hadith","quiz"].map(k=>`<details><summary>${t(kinds[k])}</summary>${draft(k)}</details>`).join("")+nav("mosques",kinds.mosque,"landmark"));
    return wrap(hero+`<div class="hub-grid"><div class="xstack">${backup}${security}</div><div class="xstack">${support}${propose}</div></div>`+
      (feed.mine.length?box("history","My submissions|میری درخواستیں|مساهماتي|Meri submissions",feed.mine.map(i=>details(i)).join("")):"")+announcements());
  }

  function adminView(){
    if(!staff())return signedOut();
    return api.dashboard({t,e,icon,box,btn,submit,form,select,row,wrap,when,draft,details,kinds,roles,labels,refresh,exit,tab,owner,consoleData,policy:feed.policy});
  }
  async function unlockDevice(opened,email){
    opened.device.linked=await RafWebKey.has(opened.device.id).catch(()=>false);
    const data=api.validate(opened.data);
    feed=loadPreview();
    owner={device:opened.device,id:crypto.randomUUID(),email,role:"user",rev:opened.rev,state:"local",dirty:null,running:false};
    mode="login";api.enter(owner.id,data);api.navigate("home");
  }
  async function passwordFlow(fd){
    const email=String(fd.get("email")||"").trim(),password=fd.get("password");
    const level=fd.get("level");
    const name=fd.get("fullname")?.trim().slice(0,40);
    if(mode==="register"&&(!name||admin||device&&enabled))throw Error("RAF_DENIED");
    if(device){
      const opened=await RafDevice.open(email,password,mode==="register"?api.fresh(name,level):null);
      if(mode==="register"&&fd.get("linkKey")&&RafWebKey.available()){
        try{await RafWebKey.link(opened.device.id,password)}
        catch{alert(t("Account created. Passkey unavailable. Keep your password.|اکاؤنٹ بن گیا۔ پاس کی دستیاب نہیں۔ پاس ورڈ محفوظ رکھیں۔|تم إنشاء الحساب. المفتاح غير متاح. احتفظ بكلمة المرور.|Account ban gaya. Passkey nahi bani. Password sambhal kar rakhein."))}
      }
      return unlockDevice(opened,email);
    }
    const check=t("Check your email and open the link in this browser.|ای میل کا لنک اسی براؤزر میں کھولیں۔|افتح رابط البريد في هذا المتصفح.|Email link isi browser mein kholein.");
    if(mode==="forgot"){
      await result(client.auth.resetPasswordForEmail(email,{redirectTo:endpoint+"?flow=recovery"}));message=check;mode="login";
    }else if(mode==="reset"){
      const {user}=await result(client.auth.updateUser({password}));recovering=false;await begin(user);
    }else if(mode==="register"){
      const auth=await result(client.auth.signUp({email,password,options:{emailRedirectTo:endpoint,data:{full_name:name,learning_level:level}}}));
      if(auth.session)await begin(auth.user);else{message=check;mode="login"}
    }else await begin((await result(client.auth.signInWithPassword({email,password}))).user);
  }
  async function sendMosque(id){
    const m=api.mosque(id);
    if(!owner||!m)return;
    const existing=feed.mine.find(r=>r.kind==="mosque"&&r.body.name===m.name&&r.body.area===m.area&&r.status!=="archived");
    const msg=existing?"Submit a replacement? The previous listing will be hidden until approval.|نیا جدول جائزے کے لیے بھیجیں؟ پرانا چھپ جائے گا۔|استبدال الجدول وإعادة المراجعة؟ سيختفي القديم.|Purana schedule chhupa kar dobara bhejein?":"Publish the mosque name, area and times to signed-in users after review?|منظوری پر مسجد، علاقہ اور اوقات صارفین کو دکھائیں؟|نشر اسم المسجد والمنطقة والأوقات عند الموافقة؟|Manzoori par masjid, ilaqa aur auqaat share hon?";
    if(!confirm(t(msg)))return;
    await change("submit",{kind:"mosque",body:api.fields(m),id:existing?.id});
    api.toast(t(labels.pending),"info");api.render();
  }
  async function execute(cmd,v,fd){
    if(owner&&["source","mode","password","google","passkey","continue"].includes(cmd))return;
    const payload=fd?Object.fromEntries(fd):{};
    if(admin&&(!["password","verify","continue","logout","admin-refresh","panel","member","policy","submit","approved","rejected","archived","resolve"].includes(cmd)))return;
    if(!admin&&["admin-refresh","panel","member","policy","approved","rejected","resolve"].includes(cmd))return;
    if(device&&["google","passkey"].includes(cmd))return;
    if(!owner&&!["local-key","source","mode","password","google","passkey","verify","continue","logout"].includes(cmd))return;
    switch(cmd){
      case "local-key":{
        if(owner||!device||!RafWebKey.available())return;
        const email=document.querySelector('#auth-root input[name=email]').value.trim().toLowerCase();
        if(!email)throw Error("RAF_KEY_EMAIL");
        await unlockDevice(await RafWebKey.unlock(email),email);break;
      }
      case "unlink-device-key":{
        if(!owner?.device||!confirm(t("Unlink here? You will need your password. Remove the key separately from your password manager.|پاس کی ہٹائیں؟ اب پاس ورڈ درکار ہوگا۔ پاس ورڈ مینیجر سے بھی الگ ہٹائیں۔|فصل المفتاح؟ ستحتاج كلمة المرور. احذفه أيضًا من مدير كلمات المرور.|Passkey hatayein? Password chahiye hoga. Password manager se bhi hatayein.")))return;
        await RafWebKey.remove(owner.device.id);owner.device.linked=false;break;
      }
      case "link-device-key":{
        if(!owner?.device||!RafWebKey.available())return;
        api.openModal('<div class="hub xstack" translate="no"><h2>'+t("Confirm your device password|پاس ورڈ کی تصدیق|تأكيد كلمة مرور الجهاز|Password confirm karein")+'</h2>'+form("key-password",field("Password|پاس ورڈ|كلمة المرور|Password","confirmPass","password",'required autocomplete="current-password"')+submit("Create passkey|پاس کی بنائیں|إنشاء مفتاح مرور|Passkey banayein")+'<button type="button" class="xbtn" data-action="close-modal">'+t(cancel)+'</button>')+'</div>');break;
      }
      case "key-password":{
        if(!owner?.device||!RafWebKey.available())return;
        api.closeModal();await RafWebKey.link(owner.device.id,payload.confirmPass);
        owner.device.linked=true;message=t("Passkey saved in this browser.|پاس کی محفوظ ہو گئی۔|تم حفظ مفتاح المرور.|Passkey save ho gayi.");break;
      }
      case "source":
        if(!owner&&!pending&&enabled&&previousAccounts){mode="login";device=!device}
        break;
      case "mode":if(!pending&&!owner&&["login","register",...(enabled?["forgot"]:[])].includes(v))mode=v;break;
      case "password":await passwordFlow(fd);break;
      case "google":await result(client.auth.signInWithOAuth({provider:"google",options:{redirectTo:endpoint}}));break;
      case "passkey":await begin((await result(client.auth.signInWithPasskey())).user);break;
      case "register-key":await result(client.auth.registerPasskey());keys=await result(client.auth.passkey.list());break;
      case "keys":keys=await result(client.auth.passkey.list());message=keys.length?"":t("No passkeys|کوئی پاس کی نہیں|لا مفاتيح|Koi passkey nahi");break;
      case "remove-key":if(confirm(t("Remove this passkey?|پاس کی ہٹائیں؟|إزالة المفتاح؟|Passkey hatayein?"))){
        await result(client.auth.passkey.delete({passkeyId:keys[+v].id}));keys=await result(client.auth.passkey.list());
      }break;
      case "enroll":{
        const f=await result(client.auth.mfa.enroll({factorType:"totp",issuer:"Rijal Al-Fajr",friendlyName:"Rijal "+Date.now()}));
        factor={id:f.id,secret:f.totp.secret,qr:"data:image/svg+xml;charset=UTF-8,"+encodeURIComponent(f.totp.qr_code.slice(f.totp.qr_code.indexOf(",")+1))};
        break;
      }
      case "continue":await begin(pending);break;
      case "unenroll":await result(client.auth.mfa.unenroll({factorId:factor.id}));factor=null;break;
      case "verify":{
        const data=await result(client.auth.mfa.challengeAndVerify({factorId:factor.id,code:payload.code.trim()}));
        factor=null;totp=true;
        if(pending)await begin(data.user||pending);
        else message=t("Authenticator verified|تصدیق مکمل|تم التحقق|Tasdeeq mukammal");
        break;
      }
      case "logout":
        if(owner?.dirty)await flush();
        if(owner?.dirty&&!confirm(t("Unsaved changes will be lost. Sign out anyway?|غیر محفوظ تبدیلیاں ضائع ہوں گی۔ لاگ آؤٹ کریں؟|ستفقد التغييرات غير المحفوظة. متابعة؟|Unsaved changes zaya hongi. Logout karein?")))break;
        await logout();break;
      case "sync":await sync();break;
      case "reload":if(!owner.dirty||confirm(t("Discard unsynced changes and load the cloud copy?|غیر محفوظ تبدیلیاں ختم کریں؟|تجاهل التغييرات غير المحفوظة؟|Unsaved tabdeeliyan khatam karein?")))await sync(true);break;
      case "export":case "restore":backupDialog(cmd);break;
      case "private-backup":await processBackup(v,fd);break;
      case "delete":
        if(payload.phrase!=="DELETE"||!confirm(t(remove)+"?"))return;
        await rpc("delete");await logout().catch(()=>{});api.navigate("home");break;
      case "propose-mosque":await sendMosque(v);break;
      case "admin-refresh":await refreshAdmin();break;
      case "panel":tab=v;break;
      case "member":
        if(confirm(t("Apply this access change?|رسائی تبدیل کریں؟|تغيير الصلاحية؟|Access badlein?")))await change("member",{id:v,role:payload.role,blocked:payload.blocked==="true"});
        break;
      case "policy":await change("policy",payload);break;
      case "submit":{
        const {publish_at,...body}=payload;
        for(const k of Object.keys(body))body[k]=body[k].trim();
        await change("submit",{kind:v,body,publish_at:publish_at?new Date(publish_at).toISOString():null});break;
      }
      case "approved":case "rejected":case "archived":case "resolve":{
        const item=(api.view()==="admin"?consoleData.queue:feed.mine).find(r=>r.id===v);
        if(confirm(t(labels[cmd==="resolve"?"resolved":cmd])+"?"))await change("review",{id:v,status:cmd==="resolve"?"resolved":cmd,reply:payload.reply,version:item.updated_at});
        break;
      }
    }
  }
  document.addEventListener("submit",event=>{
    const f=event.target;if(!f.matches("[data-hub-form]"))return;
    event.preventDefault();void run(()=>execute(f.dataset.hubForm,f.dataset.val,new FormData(f)));
  });
  document.addEventListener("click",event=>{
    const b=event.target.closest("button[data-hub]");
    if(b)void run(()=>execute(b.dataset.hub,b.dataset.val));
  });
  return {enabled,boot,accountView,adminView,save,announcements,badge,accountName,
    backupButtons,get unlocked(){return !!owner},get device(){return device},get policy(){return feed.policy},
    profileLink:()=>`<div class="xrow" translate="no">${nav("account",accountName,"user-round")}${badge()}</div>`,
    mosques:()=>published("mosque").map(r=>({...r.body,id:"ms_"+r.id,shared:true,updated:r.published.slice(0,10)})).filter(api.validMosque),
    publishButton:id=>owner&&!owner.device?btn("propose-mosque","Submit for review|جائزے کے لیے بھیجیں|إرسال للمراجعة|Review ke liye bhejein","send",id):"",
    addQuiz(add){
      for(const item of published("quiz")){
        const b=item.body;add("cloud_"+item.id,b.category,b.title,b.correct,[b.alt1,b.alt2,b.alt3],ref(b.source));
      }
    },
    references(){
      const refs=[...published("dua"),...published("hadith")];
      return refs.length?box("book-check","Reviewed references|جائزہ شدہ حوالے|مراجع مراجعة|Reviewed hawalay",refs.map(r=>`<div class="hub-entry"><strong>${t(kinds[r.kind])} · ${e(r.body.title)}</strong>${ref(r.body.source)}</div>`).join("")):"";
    }
  };
}
