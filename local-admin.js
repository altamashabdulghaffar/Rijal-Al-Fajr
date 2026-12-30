// Browser preview only. A preview password never grants any server role.
function startLocalAdmin({settings,t,e,icon,root,auth}){
  const vault="raf-preview-admin-v1",store="raf-preview-settings-v1";
  const label="Local administration|مقامی انتظامیہ|إدارة محلية|Local administration";
  const scope="Preview for this browser only. Settings affect local accounts here. No access to private records or other devices.|صرف اس براؤزر کا پیش منظر۔ تبدیلیاں مقامی اکاؤنٹس تک محدود ہیں۔ ذاتی ریکارڈ یا دوسرے آلات تک رسائی نہیں۔|معاينة في هذا المتصفح فقط. الإعدادات للحسابات المحلية هنا بلا وصول للسجلات الخاصة أو الأجهزة الأخرى.|Sirf is browser ka preview. Settings yahan ke local accounts ke liye hain. Zaati record ya doosre devices tak rasai nahi.";
  const exit="Sign out|لاگ آؤٹ|خروج|Logout";
  const save="Save|محفوظ کریں|حفظ|Save karein";
  const login="Sign in|لاگ ان|تسجيل الدخول|Login";
  const notice="Announcements|اعلانات|الإعلانات|Announcements";
  const cert="Certificates|اسناد|الشهادات|Sanad";
  const setup="Set up local admin|مقامی ایڈمن بنائیں|إعداد مسؤول محلي|Local admin banayein";
  const button=(s,cmd="",ic="")=>`<button type="${cmd?'button':'submit'}" class="xbtn on" ${cmd?'data-local="'+cmd+'"':''}>${ic?icon(ic):""}${t(s)}</button>`;
  const tools=()=>`<div class="gate-tools">${rafTools(t,icon)}</div>`;
  const logo=`<div class="gate-logo"><img src="assets/icon192.png" alt=""><b>Rijal Al-Fajr</b></div>`;
  const field=(s,k,type,attrs="")=>`<label>${t(s)}<input class="input-field" type="${type}" name="${k}" ${attrs}></label>`;
  let account="",snapshot="",secret="",busy=false,epoch=0;
  function reset(){
    epoch++;account=snapshot=secret="";busy=false;render();
  }
  function gate(){
    const first=!localStorage.getItem(vault);
    if(first&&!secret)secret=otplib.generateSecret();
    let qr="";
    if(first){
      const code=qrcode(0,"M");
      code.addData("otpauth://totp/Rijal%20Al-Fajr:Local%20admin?issuer=Rijal%20Al-Fajr&secret="+secret);
      code.make();
      qr=`<details class="enrol"><summary>${icon("qr-code")} ${t("Scan with your authenticator|تصدیقی ایپ سے اسکین کریں|امسح بتطبيق المصادقة|Authenticator se scan karein")}</summary>
        <img alt="TOTP QR" src="${code.createDataURL(4,16)}"><code dir="ltr">${e(secret)}</code></details>`;
    }
    return `<div class="gate-frame staff-gate">${tools()}<div class="gate-card">
      <div class="gate-art">${logo}<div class="gate-intro"><span>${icon("shield-check")} ${t(label)}</span><h2>${t("Community tools|کمیونٹی کے اوزار|أدوات المجتمع|Community tools")}</h2></div></div>
      <div class="gate-body"><h1>${t(first?setup:login)}</h1><p>${t(scope)}</p>${rafPreviewNotice(t)}
        <div role="status" id="hub-message" class="xwarn"></div>
        <form class="hub-form" data-local-form="${first?"setup":"login"}">
        ${field("Admin email|ایڈمن ای میل|بريد المسؤول|Admin email","email","email",'required maxlength="254" autocomplete="username" dir="ltr"')}
        ${field(first?"Password · 12+ characters|پاس ورڈ · کم از کم ۱۲ حروف|كلمة المرور · ١٢ حرفًا على الأقل|Password · 12+ characters":"Password|پاس ورڈ|كلمة المرور|Password","password","password",'required minlength="12" maxlength="512" autocomplete="'+(first?'new':'current')+'-password" dir="ltr"')}
        ${qr}
        ${field("Authenticator code|ایپ کا کوڈ|رمز المصادقة|Authenticator code","code","text",'required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="000000" dir="ltr"')}
        ${button(first?setup:login,"","shield-check")}</form></div></div></div>`;
  }
  function read(){
    const data=JSON.parse(localStorage.getItem(store)||"{}");
    return {pass:[4,5,6,7,8].includes(data.pass)?data.pass:6,template:data.template==="illustrated"?"illustrated":"formal",
      notices:Array.isArray(data.notices)?data.notices.filter(n=>n&&typeof n.title==="string"&&typeof n.message==="string"&&Number.isFinite(Date.parse(n.at))).slice(0,20):[]};
  }
  function dashboard(){
    const data=read();
    return `<div class="hub"><aside>${logo}<div class="staff-brand">${t(label)}<small>${e(account)}</small></div>
      <div class="staff-logout">${button(exit,"exit","log-out")}</div></aside>
      <section class="staff-area"><div class="staff-bar"><h1 class="staff-role">${icon("shield-check")} ${t(label)}</h1>${tools()}</div>
      <p>${t(scope)}</p><div role="status" id="hub-message"></div>
      <div class="card xpanel xstack"><h2>${icon("award")} ${t(cert)}</h2>
      <form class="hub-form" data-local-form="policy"><div class="xgrid">
      <label>${t("Quiz pass mark|کامیابی کے نمبر|درجة النجاح|Pass marks")}<select dir="ltr" name="pass" class="input-field">${[4,5,6,7,8].map(i=>`<option value="${i}" ${data.pass===i?"selected":""}>${i} / 8</option>`).join("")}</select></label>
      <label>${t("Design|انداز|تصميم|Design")}<select name="template" class="input-field"><option value="formal">${t("Formal|رسمی|رسمي|Formal")}</option>
      <option value="illustrated" ${data.template==="illustrated"?"selected":""}>${t("Illustrated|تصویری|مزخرف|Illustrated")}</option></select></label></div>${button(save)}</form></div>
      <div class="card xpanel xstack"><h2>${icon("megaphone")} ${t(notice)}</h2>
      <form class="hub-form" data-local-form="notice">${field("Title|عنوان|العنوان|Title","title","text","required maxlength=100")}
      <label>${t("Message|پیغام|النص|Paigham")}<textarea name="message" class="input-field" required maxlength="500"></textarea></label>
      ${field("Schedule (optional) |وقت (اختیاری)|الموعد (اختياري)|Waqt (optional)","at","datetime-local")}
      ${button(save)}</form>
      ${data.notices.map((n,i)=>`<article class="hub-entry"><b>${e(n.title)}</b> · <bdi dir="ltr">${e(new Date(n.at).toLocaleString())}</bdi><p>${e(n.message)}</p>${button("Remove|ہٹائیں|إزالة|Hatayein","remove-"+i,"trash-2")}</article>`).join("")}</div></section></div>`;
  }
  function render(){
    auth.hidden=!!account;root.hidden=!account;
    auth.innerHTML=account?"":gate();root.innerHTML=account?dashboard():"";
    window.lucide?.createIcons();
  }
  function error(){
    document.getElementById("hub-message").textContent=t("Check your email, password, authenticator code and browser storage.|ای میل، پاس ورڈ، کوڈ اور براؤزر اسٹوریج چیک کریں۔|تحقق من البريد وكلمة المرور والرمز والتخزين.|Email, password, code aur browser storage check karein.");
  }
  function update(data){
    if(!account||snapshot!==localStorage.getItem(vault))return reset();
    localStorage.setItem(store,JSON.stringify(data));render();
    document.getElementById("hub-message").textContent=t("Saved in this browser. Reopen Account in the app.|محفوظ ہو گیا۔ ایپ میں اکاؤنٹ دوبارہ کھولیں۔|تم الحفظ. أعد فتح الحساب في التطبيق.|Save ho gaya. App mein Account dobara kholein.");
  }
  document.addEventListener("submit",async ev=>{
    ev.preventDefault();
    if(busy)return;
    const form=ev.target,mode=form.dataset.localForm,fields=Object.fromEntries(new FormData(form));
    const ticket=epoch;
    busy=true;
    try{
      if(!account){
        const email=fields.email.trim().toLowerCase(),binding="admin-preview:"+email,old=localStorage.getItem(vault);
        if((mode==="setup")!==!old||!email||fields.password.length<12)throw Error();
        const key=old?await RafDevice.unseal(binding,fields.password,JSON.parse(old)):secret;
        if(!key||!(await otplib.verify({secret:key,token:fields.code})).valid)throw Error();
        const value=old||JSON.stringify(await RafDevice.seal(binding,fields.password,key));
        if(epoch!==ticket||localStorage.getItem(vault)!==old)return reset();
        if(!old)localStorage.setItem(vault,value);
        account=email;snapshot=value;secret="";render();
      }else{
        const data=read();
        if(mode==="policy"){
          data.pass=Number(fields.pass);data.template=fields.template;
        }else if(mode==="notice"){
          if(!fields.title.trim()||!fields.message.trim()||data.notices.length>=20){
            document.getElementById("hub-message").textContent=t("Enter both fields. Limit 20 announcements.|دونوں خانے بھریں۔ حد ۲۰ اعلانات۔|املأ الحقلين. الحد ٢٠ إعلانًا.|Dono fields bharein. Limit 20 announcements.");return;
          }
          data.notices.unshift({title:fields.title.trim(),message:fields.message.trim(),at:new Date(fields.at||Date.now()).toISOString()});
        }else return;
        update(data);
      }
    }catch{error()}finally{busy=false}
  });
  document.addEventListener("click",ev=>{
    const cmd=ev.target.closest("[data-local]")?.dataset.local;
    if(cmd==="exit")reset();
    if(account&&cmd?.startsWith("remove-")){
      try{const data=read();data.notices.splice(Number(cmd.slice(7)),1);update(data)}catch{error()}
    }
  });
  addEventListener("pagehide",reset);
  addEventListener("storage",ev=>{if(!ev.key||ev.key===vault)reset()});
  rafPreferences(settings,render);
  try{render()}catch{auth.textContent=t("Allow browser storage and use localhost or HTTPS.|اسٹوریج اور HTTPS درکار ہیں۔|التخزين و HTTPS مطلوبان.|Storage allow karein aur HTTPS use karein.")}
}