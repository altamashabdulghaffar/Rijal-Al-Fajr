// Shared entrance. Only the user app loads the device account store.
function rafPreviewNotice(t){
  return location.hostname.endsWith(".github.io")?'<p class="gate-note" role="note">'+t("Public preview. Use test details only. Never use a real password or private records.|عوامی پیش منظر۔ صرف ٹیسٹ کی معلومات دیں۔ اصلی پاس ورڈ یا ذاتی ریکارڈ استعمال نہ کریں۔|معاينة عامة. استخدم بيانات اختبار فقط دون كلمات مرور حقيقية أو سجلات خاصة.|Public preview. Sirf test details use karein. Asli password ya zaati record na dein.")+'</p>':"";
}
function rafEntrance({admin,enabled,device,prior,canSwitch,mode,t,icon,btn,submit,field,form,codeForm,login,register,refresh,exit,message,failed,e}){
  const verify=mode==="mfa"||mode==="continue",reset=mode==="reset",signup=mode==="register",forgot=mode==="forgot";
  const available=enabled||device;
  const title=admin&&!available?"Administration|انتظامیہ|الإدارة|Intizam":
    verify?"Two-step verification|دو مرحلہ تصدیق|التحقق بخطوتين|Do marhala tasdeeq":
    reset?"Set a new password|نیا پاس ورڈ بنائیں|اختر كلمة مرور جديدة|Naya password banayein":
    forgot?"Reset your password|پاس ورڈ بحال کریں|استعادة كلمة المرور|Password reset karein":
    admin?"Staff sign in|انتظامیہ کا لاگ ان|دخول الإدارة|Staff login":
    signup?"Create your account|اکاؤنٹ بنائیں|أنشئ حسابك|Apna account banayein":
    "Welcome back|خوش آمدید|مرحبًا بعودتك|Khush aamdeed";
  const subtitle=verify?"Enter the six-digit code from your authenticator.|تصدیقی ایپ کا چھ ہندسوں کا کوڈ لکھیں۔|أدخل الرمز المكون من ستة أرقام.|Authenticator ka 6 digit code likhein.":
    admin?"Only approved staff with two-step verification can enter.|صرف مجاز عملہ دو مرحلہ تصدیق کے بعد داخل ہو سکتا ہے۔|للموظفين المصرح لهم مع التحقق بخطوتين فقط.|Sirf manzoor shuda staff 2FA ke saath login kar sakta hai.":
    forgot?"Open the email link in this browser.|ای میل کا لنک اسی براؤزر میں کھولیں۔|افتح الرابط في هذا المتصفح.|Email ka link isi browser mein kholein.":
    signup||reset?"Choose a password with at least 12 characters.|کم از کم ۱۲ حروف کا پاس ورڈ رکھیں۔|اختر كلمة مرور من 12 حرفًا على الأقل.|Kam az kam 12 characters ka password rakhein.":
    "Sign in to open your dashboard.|اپنا ڈیش بورڈ کھولنے کے لیے لاگ ان کریں۔|سجّل الدخول لفتح لوحتك.|Dashboard kholne ke liye login karein.";
  const back=btn("mode","Back to sign in|لاگ ان پر واپس|العودة للدخول|Login par wapas","arrow-left","login");
  const controls=()=>{
    if(!available)return `<p class="gate-note">${icon("server-off")}${t(admin?
      "Check the website configuration.|ترتیبات چیک کریں۔|تحقق من الإعدادات.|Website setup check karein.":
      "Check site configuration and use HTTPS or localhost.|ترتیبات چیک کریں اور HTTPS استعمال کریں۔|تحقق من الإعدادات واستخدم HTTPS.|Setup check karein aur HTTPS istemal karein.")}</p>`;
    if(verify)return (mode==="mfa"?codeForm():btn("continue",refresh))+btn("logout",exit);
    const email=field("Email address|ای میل|البريد الإلكتروني|Email","email","email",'required autocomplete="username" maxlength="254" dir="ltr" placeholder="name@example.com"');
    const pass=field("Password|پاس ورڈ|كلمة المرور|Password","password","password",'dir="ltr" required maxlength="512" '+(signup||reset?'minlength="12" autocomplete="new-password"':'autocomplete="current-password"'));
    const toggle=`<button type="button" id="show-pass" aria-label="${t("Show password|پاس ورڈ دکھائیں|إظهار كلمة المرور|Password dikhayein")}" aria-pressed="false">${icon("eye")}</button>`;
    const tabs=(!admin&&!forgot&&!reset&&!(device&&canSwitch))?`<div class="gate-tabs">${btn("mode",login,"","login",signup?"":"selected")}${btn("mode",register,"","register",signup?"selected":"")}</div>`:"";
    const label=forgot?"Send reset link|لنک بھیجیں|إرسال الرابط|Link bhejein":reset?title:signup?register:login;
    return tabs+form("password",(signup?field("Full name|پورا نام|الاسم الكامل|Poora naam","fullname","text",'required maxlength="60" autocomplete="name" dir="auto" pattern=".*\\S.*"'):"")+
      (signup?'<label>'+t("Learning age|سیکھنے کی عمر|الفئة العمرية|Seekhne ki umar")+'<select class="input-field" name="level"><option value="standard">13+</option><option value="junior">9–12</option><option value="kids">5–8</option></select></label>':"")+
      (reset?"":email)+(forgot?"":`<div class="gate-pass">${pass}${toggle}</div>`)+
      (enabled&&!admin&&mode==="login"?btn("mode","Forgot password?|پاس ورڈ بھول گئے؟|نسيت كلمة المرور؟|Password bhool gaye?","","forgot"):"")+(signup&&device&&RafWebKey.available()?'<label class="opt-key"><input type="checkbox" name="linkKey"> '+t("Also create a device passkey|پاس کی بھی بنائیں|إنشاء مفتاح مرور أيضًا|Passkey bhi banayein")+'</label>':"")+submit(label))+
      (forgot?back:reset?btn("logout",exit):"")+
      (enabled&&!admin&&(signup||mode==="login")?`<div class="gate-alt">${window.RAF_CLOUD.google?btn("google","Google","external-link"):""}${window.RAF_CLOUD.passkeys&&window.PublicKeyCredential?btn("passkey",signup?"Use existing passkey|موجودہ پاس کی استعمال کریں|استخدم مفتاحًا موجودًا|Maujooda passkey use karein":"Passkey|پاس کی|مفتاح مرور|Passkey","fingerprint"):""}</div>`:"")+
      (device&&!admin&&mode==="login"&&RafWebKey.available()?btn("local-key","Use device passkey|پاس کی سے لاگ ان|استعمل مفتاح المرور|Passkey login","fingerprint"):"")+
      (canSwitch&&mode==="login"?btn("source",device?"Use cloud sign in|کلاؤڈ لاگ ان|الدخول السحابي|Cloud login":"Sign in to a previous device account|پرانے مقامی اکاؤنٹ میں لاگ ان کریں|دخول حساب محلي سابق|Purana device account","hard-drive").replace("<button ","<button "+(prior?"":"hidden ")):"")+
      (device?`<p class="gate-note device-tip">${icon("shield-check")}<span><b>${t("Private on this browser|اسی براؤزر میں محفوظ|خاص بهذا المتصفح|Isi browser mein mehfooz")}</b>${t("Keep your password safe. Email recovery is unavailable.|پاس ورڈ سنبھالیں۔ ای میل سے بحالی ممکن نہیں۔|احفظ كلمة المرور. لا استعادة بالبريد.|Password sambhalein. Email se recovery nahi hai.")}</span></p>`:"");
  };
  return `<div class="gate-frame ${admin?"staff-gate":""}" translate="no">
    <div class="gate-tools">${rafTools(t,icon)}</div>
    <div class="gate-card">
      <div class="gate-art">
        <div class="gate-logo"><img alt="" src="assets/icon192.png"><b>Rijal Al-Fajr</b></div>
        <div class="gate-intro"><span>${icon(admin?"shield-check":"sunrise")}${t(admin?"Administration|انتظامیہ|الإدارة|Intizam":"Daily worship|روزانہ عبادت|العبادة اليومية|Rozana ibadat")}</span>
        <h2>${t(admin?"Community management|کمیونٹی کی نگرانی|إدارة المجتمع|Community management":"Salah, Qur’an and daily progress|نماز، قرآن اور روزانہ کی پیش رفت|الصلاة والقرآن والتقدم اليومي|Namaz, Qur’an aur rozana ki progress")}</h2></div>
      </div>
      <div class="gate-body">
        <h1>${t(title)}</h1><p>${t(subtitle)}</p>${rafPreviewNotice(t)}
        <div id="hub-message" role="status" class="${failed?"xwarn":"hub-info"}">${e(message)}</div>
        ${controls()}
      </div>
    </div>
  </div>`;
}
function rafTools(t,icon){
  const lang=document.documentElement.lang;
  return `<label>${icon("languages")}<select id="gate-language" aria-label="${t("Language|زبان|اللغة|Zaban")}">${Object.entries({en:"English",ur:"اردو",ar:"العربية",ru:"Roman Urdu"}).map(([key,label])=>`<option value="${key}" ${(lang==="ur-Latn"?"ru":lang)===key?"selected":""}>${label}</option>`).join("")}</select></label><button id="gate-theme" aria-label="${t("Change theme|تھیم بدلیں|تغيير المظهر|Theme badlein")}">${icon(document.documentElement.dataset.theme==="dark"?"sun":"moon")}</button>`;
}
function rafPreferences(settings,render){
  const html=document.documentElement;
  function apply(){
    html.lang=settings.language==="ru"?"ur-Latn":settings.language;
    html.dir=["ar","ur"].includes(settings.language)?"rtl":"ltr";
    html.dataset.theme=settings.theme;
  }
  apply();
  document.addEventListener("change",ev=>{
    if(ev.target.id!=="gate-language")return;
    const form=document.querySelector("#auth-root form");
    const values=form&&new FormData(form);
    settings.language=ev.target.value;apply();render();
    if(values)for(const [k,v] of values){
      const input=document.querySelector("#auth-root form")?.elements.namedItem(k);
      if(input?.type==="checkbox")input.checked=true;else if(input)input.value=v;
    }
  });
  document.addEventListener("click",ev=>{
    const toggle=ev.target.closest("#show-pass"),theme=ev.target.closest("#gate-theme");
    if(toggle){
      const input=toggle.closest(".gate-pass").querySelector("input");
      input.type=input.type==="password"?"text":"password";
      toggle.setAttribute("aria-pressed",String(input.type==="text"));
    }
    if(theme){
      settings.theme=settings.theme==="dark"?"light":"dark";apply();
      theme.innerHTML='<i data-lucide="'+(settings.theme==="dark"?"sun":"moon")+'"></i>';
      lucide.createIcons();
    }
  });
  return apply;
}