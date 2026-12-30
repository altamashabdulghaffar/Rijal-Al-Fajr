// Dedicated staff application. No personal document, reader or local profile store is loaded.
(()=>{
  "use strict";
  const settings={language:"en",theme:"light"};
  const tr=s=>s.split("|")[["en","ur","ar","ru"].indexOf(settings.language)]||s.split("|")[0];
  const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  const sym=name=>'<i data-lucide="'+name+'"></i>';
  const source=url=>'<a class="xref" dir="ltr" rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+esc(url)+'</a>';
  const root=document.getElementById("staff-root"),auth=document.getElementById("auth-root");
  const times={Fajr:"Fajr|فجر|الفجر|Fajr",Dhuhr:"Dhuhr|ظہر|الظهر|Zuhr",Asr:"Asr|عصر|العصر|Asr",Maghrib:"Maghrib|مغرب|المغرب|Maghrib",Isha:"Isha|عشاء|العشاء|Isha",Friday:"Friday|جمعہ|الجمعة|Jummah",second:"Second Friday prayer|دوسری جماعت|الجمعة الثانية|Doosri Jummah",until:"Valid until|آخری تاریخ|صالح حتى|Aakhri tareekh"};
  function dashboard({t,e,icon,box,btn,submit,form,select,row,wrap,when,draft,details,kinds,roles,labels,refresh,exit,tab,owner,consoleData,policy}){
    const icons={overview:"layout-dashboard",users:"users",mosque:"landmark",dua:"book-heart",hadith:"book-open",quiz:"list-checks",cert:"award",notice:"megaphone",report:"inbox",audit:"history"};
    function mosqueForm(){
      const input=(name,label,type,other)=>'<label>'+t(label)+'<input class="input-field" name="'+name+'" type="'+type+'" '+other+'></label>';
      return '<details><summary>'+t("Submit a timetable|اوقات بھیجیں|إرسال جدول|Timetable bhejein")+'</summary>'+
        form("submit",input("name","Masjid|مسجد|المسجد|Masjid","text","required maxlength=80")+input("area","Area & city|علاقہ اور شہر|المنطقة والمدينة|Ilaqa aur shehar","text","required maxlength=100")+
        '<div class="xgrid">'+Object.entries(times).map(([key,label])=>input(key,label,key==="until"?"date":"time",["until","second"].includes(key)?"":"required")).join("")+'</div>'+submit(),"mosque")+'</details>';
    }
    const tabs={super_admin:["overview","users","mosque","dua","hadith","quiz","cert","notice","report","audit"],
      moderator:["overview","mosque","report"],scholar:["overview","dua","hadith","quiz"],masjid_admin:["overview","mosque"]}[owner.role];
    const titles={...kinds,overview:"Overview|جائزہ|نظرة عامة|Jaiza",users:"Users|صارفین|المستخدمون|Users",cert:"Certificates|اسناد|الشهادات|Sanad",audit:"Activity log|سرگرمی|سجل النشاط|Activity log"};
    const noRows=`<small>${t("No entries|کوئی اندراج نہیں|لا توجد سجلات|Koi entry nahi")}</small>`;
    let work="";
    if(consoleData){
      const {counts,queue,members,events}=consoleData;
      const list=queue.filter(r=>r.kind===tab);
      if(tab==="overview"){
        const tiles=counts?[[titles.users,counts.total],["Active · 30d|فعال ۳۰ دن|نشط ٣٠ يوم|Active · 30d",counts.active],["New · 7d|نئے ۷ دن|جديد ٧ أيام|New · 7d",counts.week]]:[];
        tiles.push([labels.pending,queue.filter(r=>r.status==="pending").length]);
        work=`<div class="hub-tiles">${tiles.map(([title,val])=>`<section class="card xpanel"><small>${t(title)}</small><h2>${val}</h2></section>`).join("")}</div>`+
          box("inbox",labels.pending,queue.filter(r=>r.status==="pending").map(r=>details(r,true)).join("")||noRows);
      }else if(tab==="users"){
        work=box("users",titles.users,`<small>${t("Staff must verify an authenticator before promotion.|عہدہ دینے سے پہلے تصدیقی ایپ ضروری ہے۔|تلزم المصادقة الثنائية قبل الترقية.|Role se pehle 2FA zaroori hai.")}</small>`+members.map(u=>`<article class="hub-entry"><strong><bdi>${e(u.email)}</bdi></strong><small>${e(u.id)} · ${when(u.joined)} · 2FA ${u.mfa?"✓":"—"}</small>
          ${u.id===owner.id?t(roles[u.role]):form("member",select("Role|کردار|الدور|Role","role",roles,u.role)+select("Access|رسائی|الوصول|Access","blocked",{"false":"Enabled|فعال|مفعّل|Active","true":"Blocked|بلاک|محظور|Blocked"},String(u.blocked))+submit("Apply|محفوظ کریں|تطبيق|Save"),u.id)}</article>`).join(""));
      }else if(tab==="cert"){
        work=box("award",titles.cert,form("policy",select("Quiz pass mark / 8|کامیابی کے نمبر|درجة النجاح|Pass mark","pass",Object.fromEntries([4,5,6,7,8].map(n=>[n,String(n)])),String(policy.pass))+
          select("Style|انداز|التصميم|Style","template",{formal:"Formal|رسمی|رسمي|Formal",illustrated:"Illustrated|تصویری|مصوّر|Illustrated"},policy.template)+
          `<small>${t("New signed-in quizzes only. Existing results keep their threshold.|صرف نئی کوششوں پر لاگو۔|للاختبارات الجديدة فقط.|Naye quiz par lagu.")}</small>`+submit("Save|محفوظ کریں|حفظ|Save")));
      }else if(tab==="audit"){
        work=box("history",titles.audit,events.map(a=>`<article class="hub-entry">${when(a.happened_at)}<strong>${e(a.action)}</strong><small dir="ltr">${e(a.actor)} → ${e(a.subject||"—")}</small></article>`).join("")||noRows);
      }else{
        const create=tab==="mosque"?mosqueForm():tab==="report"?"":draft(tab);
        work=box("list-checks",titles[tab],create+(list.map(r=>details(r,true)).join("")||noRows));
      }
    }

    const title=t("Administration|انتظامیہ|الإدارة|Intizam");
    const side='<aside><div class="gate-logo"><img alt="" src="assets/icon192.png"><div class="staff-brand"><b>Rijal Al-Fajr</b><small>'+title+'</small></div></div>'+
      '<nav class="staff-nav" aria-label="'+title+'">'+tabs.map(k=>btn("panel",titles[k],icons[k],k,tab===k?"on":"")).join("")+'</nav>'+
      '<div class="staff-logout"><small>'+e(owner.email)+'</small>'+btn("logout",exit,"log-out")+'</div></aside>';
    const main='<div class="staff-area"><div class="staff-bar"><span class="staff-role">'+icon("shield-check")+t(roles[owner.role])+'</span><div class="gate-tools">'+rafTools(t,icon)+'</div></div>'+
      '<div class="staff-title"><h1>'+t(titles[tab])+'</h1>'+btn("admin-refresh",refresh,"refresh-cw")+'</div><div id="staff-message"></div>'+work+'</div>';
    return wrap(side+main);
  }
  function render(){
    const ready=hub.unlocked;
    auth.hidden=ready;root.hidden=!ready;
    if(ready){
      auth.replaceChildren();root.innerHTML=hub.adminView();
      root.querySelector("#staff-message").replaceWith(root.querySelector("#hub-message"));
      const button=root.querySelector(".staff-nav .on");
      button?.setAttribute("aria-current","page");
      if(button&&innerWidth<=900)button.scrollIntoView({inline:"nearest",block:"nearest"});
    }else{
      root.replaceChildren();auth.innerHTML=hub.adminView();
    }
    window.lucide?.createIcons();
  }
  if(window.RAF_CLOUD&&!RAF_CLOUD.url&&!RAF_CLOUD.publishableKey){
    startLocalAdmin({settings,t:tr,e:esc,icon:sym,root,auth});
    return;
  }
  rafPreferences(settings,render);
  const hub=createRafCloud({admin:true,tr,esc,sym,source,local:k=>tr(times[k]||k),dashboard,
    render,view:()=>"admin",navigate:render,leave:render,toast:()=>{}});
  render();
  hub.boot().catch(()=>{document.getElementById("hub-message").textContent=tr("Connection failed|رابطہ نہیں ہو سکا|تعذر الاتصال|Connection fail hua")});
})();