const prefix='rijal-al-fajr:'+self.registration.scope+':';
const cacheName=prefix+'v7.3';
const paths=['./index.html','./manifest.webmanifest','./design.css','./light.css','./community.css','./cloud.css','./cloud.js','./entry.js','./entry.css','./device.js','./webkey.js','./assets/hisn.js','./assets/everyday.js','./cloud-config.js','./assets/supabase.js','./assets/morning.svg','./languages.js','./assets/icon192.png','./assets/icon512.png','./assets/base.css','./assets/adhan.js','./assets/lucide.js','./assets/chart.js','./assets/dawn.svg','./assets/naskh.woff2','./assets/jakarta.woff2','./assets/quran.js','./SOURCES.md'];
const urls=new Set(paths.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  // A static host may render Markdown at a different path.
  const credits=new URL('SOURCES.md',self.registration.scope).href;
  await cache.addAll([...urls].filter(u=>u!==credits).map(u=>new Request(u,{cache:'reload'})));
  await cache.add(credits).catch(()=>{});
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const u=new URL(event.request.url);
  u.search='';
  const key=u.href===self.registration.scope?new URL('index.html',u).href:u.href;
  // A site can enable Auth after guests have already installed the PWA.
  if(key===new URL('cloud-config.js',self.registration.scope).href){
    event.respondWith((async()=>{
      const cache=await caches.open(cacheName);
      try{
        const fresh=await fetch(event.request,{cache:'no-cache'});
        if(fresh.ok)await cache.put(key,fresh.clone()).catch(()=>{});
        return fresh;
      }catch{return (await cache.match(key))||Response.error()}
    })());
    return;
  }
  if(urls.has(key))event.respondWith(caches.open(cacheName).then(async c=>(await c.match(key))||fetch(event.request)));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(clients.matchAll({type:'window'}).then(wins=>wins[0]?.focus()||clients.openWindow('./')));
});