'use strict';
/* عند قدمي يسوع للكنائس — النسخة المحمية (الإصدار ١ · نحو خدمة أفضل · فكرة Samuel Samaan)
   المؤسس صموئيل سمعان وحده ينشئ الكنائس من «مشاركة التطبيق»؛ الراعي يدعو
   أعضاء خادمين بصفة عضو فقط؛ بيانات كل كنيسة مغلقة حتى على المؤسس بعد
   تسليمها. الدخول والبيانات والتنزيل والإشعارات عبر ajf-churches-gateway. */
const KEY='ajf-churches-secure-v1'; // بيانات الكنيسة المفتوحة محليًا بلا أي رمز أو تجزئة
const CTX_KEY='ajf-churches-ctx';
const FOUNDER_KEY='ajf-churches-founder-legacy'; // مفتاح قديم يُمسح عند الفتح
const SESSION_KEY='ajf-churches-session-legacy'; // مفتاح قديم فيه رمز واضح: يُمسح عند الفتح ولا يُستعمل
const THEME_KEY='ajf-churches-theme';
const FOUNDER_NAME='صموئيل سمعان';
// رقم تواصل المؤسس ليس في الكود العام: سرّ على الخادم يُجلب بجلسة راعٍ
// أو مؤسس فقط (action: contact) ويبقى بالذاكرة وحدها، لا يُحفظ على الجهاز.
let founderContactPhone='';
let founderContactState='idle'; // idle|loading|ready|error
async function loadFounderContact(){
 if(founderContactPhone||founderContactState==='loading')return founderContactPhone;
 founderContactState='loading';
 const res=await gateway({action:'contact'});
 if(res.ok&&res.phone){founderContactPhone=String(res.phone);founderContactState='ready'}
 else founderContactState='error';
 render(true);
 return founderContactPhone;
}
const APP_VERSION=3; // بصمة الإصدار الظاهرة «الإصدار ١» بقرار المستخدم في 2026-12-30 مع الحفاظ على آخر تحديث كاملًا
const APP_MARK='نحو خدمة أفضل · فكرة Samuel Samaan';
function versionStamp(){return 'الإصدار '+String(APP_VERSION).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d])+' · '+APP_MARK}
function versionFooterHTML(){return `<footer class="versionFooter">${versionStamp()}<br>طلب التطبيق يتم من الأخ صموئيل سمعان</footer>`}

/* ---------- تحديث التطبيق إلى أحدث إصدار ---------- */
const APP_BUILD=3; // الإصدار ١ ثابت حتى يخبر جابر بتغييره؛ رقم داخلي للفحص فقط
const AJF_CFG=(typeof window!=='undefined'&&window.AJF_CONFIG)||{apiBase:'',appVersionCode:1,appVersionName:'1',versionUrl:'version.json'};
let appUpdateState={phase:'idle',message:'اضغط الزر للتحقق من وجود تحديث جديد.',remoteBuild:null,checkedAt:null,notesAr:'',forced:false};
let appUpdatePromise=null;
function appUpdateButtonLabel(){
 if(appUpdateState.phase==='checking')return 'جارٍ التحقق…';
 if(appUpdateState.phase==='available'||appUpdateState.forced)return 'تنزيل أحدث إصدار الآن';
 if(appUpdateState.phase==='error')return 'إعادة محاولة فحص التحديث';
 return 'التحقق من التحديث';
}
function appUpdatePanelHTML(){
 const busy=appUpdateState.phase==='checking';
 const checked=appUpdateState.checkedAt?`<span class="appUpdateChecked">آخر فحص: ${esc(appUpdateState.checkedAt)}</span>`:'';
 const alert=(appUpdateState.phase==='available'||appUpdateState.forced)
  ?`<p class="err" role="alert">يوجد إصدار أحدث${appUpdateState.notesAr?': '+esc(appUpdateState.notesAr):''} أحدث إصدار يحل محل ما قبله تمامًا، والتحديث فوق القديم بلا فقدان بيانات.</p>`:'';
 return `<section class="appUpdatePanel" aria-label="تحديث التطبيق">
  <div class="appUpdateText"><b>تحديث التطبيق</b>
  <span>النسخة الحالية: ${versionStamp()}</span>${alert}
  <span class="appUpdateStatus appUpdate-${appUpdateState.phase}" role="status" aria-live="polite">${esc(appUpdateState.message)}</span>${checked}</div>
  <button class="primary appUpdateBtn" id="appUpdateBtn" ${busy?'disabled':''}>${appUpdateButtonLabel()}</button>
 </section>`;
}
function setAppUpdateState(patch){
 appUpdateState=Object.assign({},appUpdateState,patch);
 // تحديث لوحة الفحص فقط، بلا إعادة رسم الشاشة حتى لا تُمحى الرموز المكتوبة
 const panel=document.querySelector('.appUpdatePanel');
 if(panel){const tmp=document.createElement('div');tmp.innerHTML=appUpdatePanelHTML();panel.replaceWith(tmp.firstElementChild);bindAppUpdate();}
 else if(typeof render==='function'&&document.getElementById('app'))render(true);
}
function appUpdateCheckedTime(){
 try{return new Date().toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'})}catch(e){return ''}
}
async function checkForAppUpdate(manual){
 if(appUpdatePromise)return appUpdatePromise;
 appUpdatePromise=(async()=>{
  setAppUpdateState({phase:'checking',message:'جارٍ التحقق من آخر إصدار…'});
  try{
   let info=null;
   const res=await gateway({action:'version'});
   if(res.ok)info=res;
   else{
    const r=await fetch(AJF_CFG.versionUrl||'version.json',{cache:'no-cache'});
    if(r.ok)info=await r.json();
   }
   if(!info)throw new Error('لا رد من الخادم');
   const v=AjfCore.normalizeVersionInfo(info,AJF_CFG.appVersionCode||APP_BUILD);
   if(v.updateAvailable||v.forcedUpdate){
    setAppUpdateState({phase:'available',remoteBuild:v.latestVersionCode,notesAr:v.notesAr,forced:v.forcedUpdate,checkedAt:appUpdateCheckedTime(),
     message:v.forcedUpdate?'هذه النسخة قديمة ولم تعد تفتح البيانات. نزّل أحدث إصدار، فهو يستبدل النسخ قبله تمامًا.':'يوجد تحديث جديد. اضغط زر التنزيل الواحد لتثبيته فوق القديم بلا فقدان بيانات.'});
    if(typeof toast==='function')toast('يوجد إصدار أحدث من التطبيق.','warn');
    if('Notification' in window&&Notification.permission==='granted'&&navigator.serviceWorker){
     try{const reg=await navigator.serviceWorker.ready;await reg.showNotification('عند قدمي يسوع',{body:'يوجد إصدار أحدث من التطبيق. افتح التطبيق ونزّله.'})}catch(e){}
    }
   }else{
    setAppUpdateState({phase:'latest',remoteBuild:v.latestVersionCode,notesAr:'',forced:false,checkedAt:appUpdateCheckedTime(),message:'النسخة محدثة إلى آخر إصدار ✓'});
   }
  }catch(e){
   setAppUpdateState({phase:'error',checkedAt:appUpdateCheckedTime(),message:'تعذّر التحقق من التحديث الآن. تحقق من الاتصال واضغط الزر للمحاولة مجددًا.'});
  }
 })().finally(()=>{appUpdatePromise=null});
 return appUpdatePromise;
}
async function downloadLatestApp(btn){
 if(!authSession||!authSession.sessionToken){
  toast('التنزيل محمي: سجّل الدخول أولًا ثم نزّل أحدث إصدار.','warn');return;
 }
 setBusy(btn,true,'جارٍ تجهيز رابط التنزيل…');
 const res=await gateway({action:'download-url'});
 setBusy(btn,false);
 if(!res.ok||!res.url){toast(res.detail||'تعذّر تجهيز رابط التنزيل.','err');return}
 toast('يبدأ التنزيل الآن. ثبّت الملف فوق القديم؛ بياناتك لا تضيع.');
 location.href=res.url;
}
function bindAppUpdate(){
 const btn=document.getElementById('appUpdateBtn');
 if(!btn)return;
 btn.onclick=()=>{
  if(appUpdateState.phase==='available'||appUpdateState.forced)downloadLatestApp(btn);
  else checkForAppUpdate(true);
 };
}
function initAppUpdate(){checkForAppUpdate(false)}
/* المظهر: فاتح/غامق ولوحات ألوان، يُحفظ على الجهاز فقط */
const PALETTES={navy:'كحلي وذهبي',olive:'زيتوني',burgundy:'عنابي',teal:'فيروزي',plum:'بنفسجي',slate:'رمادي أزرق',blackgold:'أسود وذهبي',burgundywhite:'كرمة العهد · خمري غامق وأبيض'};
function loadTheme(){try{const t=JSON.parse(localStorage.getItem(THEME_KEY)||'null');if(t&&(t.mode==='light'||t.mode==='dark')&&PALETTES[t.palette])return t}catch(e){}return {mode:'light',palette:'navy'}}
let theme=loadTheme();
function applyTheme(){document.documentElement.dataset.theme=theme.mode;document.documentElement.dataset.palette=theme.palette;document.documentElement.style.colorScheme=theme.mode;try{const meta=document.querySelector('meta[name="theme-color"]');const brand=getComputedStyle(document.documentElement).getPropertyValue('--brand').trim();if(meta&&brand)meta.setAttribute('content',brand)}catch(e){}try{localStorage.setItem(THEME_KEY,JSON.stringify(theme))}catch(e){}}
function themeHTML(){return `<div class="card"><h3>المظهر والألوان</h3>
<p class="note">اختيارك يُحفظ على هذا الجهاز.</p>
<div class="row"><button class="small ${theme.mode==='light'?'themeSel':''}" id="themeLightBtn">☀ مظهر فاتح</button><button class="small ${theme.mode==='dark'?'themeSel':''}" id="themeDarkBtn">☾ مظهر غامق</button></div>
<h3>لوحة الألوان</h3><div class="paletteGrid">${Object.keys(PALETTES).map(k=>`<button class="paletteBtn pal-${k} ${theme.palette===k?'themeSel':''}" data-palette="${k}"><span class="palSwatch"></span>${PALETTES[k]}${theme.palette===k?' ✓':''}</button>`).join('')}</div></div>`}
function bindTheme(){
 const l=document.getElementById('themeLightBtn'),d=document.getElementById('themeDarkBtn');
 if(l)l.onclick=()=>{theme.mode='light';applyTheme();render(true);};
 if(d)d.onclick=()=>{theme.mode='dark';applyTheme();render(true);};
 document.querySelectorAll('[data-palette]').forEach(b=>b.onclick=()=>{theme.palette=b.dataset.palette;applyTheme();render(true);});
}
applyTheme();
const REGISTRY_ROW='at-jesus-feet-churches-registry'; // اسم تاريخي للتوافق في النسخ الاحتياطية
let churchCtx=null;try{churchCtx=JSON.parse(localStorage.getItem(CTX_KEY)||'null')}catch(e){}
let ROW_ID=churchCtx&&churchCtx.churchId?'ajf-church-'+churchCtx.churchId:null;
let registry=null; // سجل المؤسس: وصفية الكنائس فقط، بلا رمز راعٍ ولا تجزئته
let founderSession=false;
let founderCred=null; // {code} فقط — لا رمز محفوظ على الجهاز أبدًا
let sessionCred=null; // {code,role} فقط
let authSession=null; // {sessionToken,account,church} — الجلسة حتى الخروج الصريح الملغي خادميًا
const sessionStore=(typeof AjfCore!=='undefined')?AjfCore.createSessionStore(localStorage):null;
function saveAuthSession(){try{if(authSession&&sessionStore)sessionStore.save(authSession)}catch(e){}}
function clearAuthSession(){authSession=null;try{if(sessionStore)sessionStore.clear()}catch(e){}}
function saveSessionCred(){saveAuthSession()}
function clearSessionCred(){try{localStorage.removeItem(SESSION_KEY)}catch(e){}}
function saveFounderCred(){saveAuthSession()}
function clearFounderCred(){try{localStorage.removeItem(FOUNDER_KEY)}catch(e){}}
let founderExists=null;
let pendingPastorInvite=null; // رسالة الراعي بالرمز المؤقت الحرفي، تظهر مرة واحدة
let mustSetPinInfo=null; // {account,church,tempCodeExpiresAt} جلسة مقيدة حتى تعيين الشخصي
let pendingChurchSeeds={};
let editChurchId=null;
let restoreState=null;
let restoreReport=null;
let registryMigrationPending=false;
let showShareAppForm=false; // «مشاركة التطبيق» عند المؤسس وحده
let setupLinkToken='';try{const h=new URLSearchParams(location.hash.replace(/^#/,''));
 setupLinkToken=h.get('setup')||new URLSearchParams(location.search).get('setup')||''}catch(e){}
let setupLinkInfo=null;let setupLinkError='';
function normalizeChurchSlug(v){return String(v||'').trim().toLowerCase().replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,'').slice(0,40)}
function validChurchSlug(v){return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/.test(v||'')}
function churchSlug(c){return normalizeChurchSlug(c&&(c.linkSlug||c.churchCode||c.id))}
let linkChurchSlug='';try{linkChurchSlug=normalizeChurchSlug(new URLSearchParams(location.search).get('church'))}catch(e){}
let linkChurch=null;
let linkChurchState=linkChurchSlug?'loading':'none'; // none|loading|found|invalid|error
function appLink(){return location.origin+appBasePath()}
function churchLink(c){const slug=typeof c==='string'?normalizeChurchSlug(c):churchSlug(c);return appLink()+(slug?'?church='+encodeURIComponent(slug):'')}
function currentChurchLink(){
 if(linkChurch)return churchLink(linkChurch);
 if(churchCtx&&(churchCtx.linkSlug||churchCtx.churchCode))return churchLink(churchCtx.linkSlug||churchCtx.churchCode);
 if(linkChurchSlug)return churchLink(linkChurchSlug);
 return appLink();
}
function normDigits(v){return String(v||'').replace(/[\u0660-\u0669\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)%16))}
function normalizePastorName(v){return String(v||'').trim().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[إأآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ')}
let dynamicManifestUrl='';
function applyChurchIdentity(c){
 const name=c&&c.churchName?c.churchName:'';
 document.title=name?'عند قدمي يسوع — '+name:'عند قدمي يسوع';
 let meta=document.querySelector('meta[name="apple-mobile-web-app-title"]');
 if(!meta){meta=document.createElement('meta');meta.name='apple-mobile-web-app-title';document.head.appendChild(meta)}
 meta.content=name||'عند قدمي يسوع';
 const link=document.querySelector('link[rel="manifest"]');
 if(!link)return;
 if(!name){link.href='manifest.webmanifest';return}
 // مانيفست خاص بالكنيسة حتى يظهر اسمها عند التثبيت ويبدأ التطبيق من رابطها الخاص
 const base=appBasePath();
 const manifest={name:'عند قدمي يسوع — '+name,short_name:name,lang:'ar',dir:'rtl',id:churchLink(c),start_url:churchLink(c),scope:location.origin+base,display:'standalone',background_color:'#0b2440',theme_color:'#0b2440',description:'نحو خدمة أفضل · فكرة Samuel Samaan — '+name,
 icons:[{src:location.origin+base+'icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}]};
 try{
  const url=URL.createObjectURL(new Blob([JSON.stringify(manifest)],{type:'application/manifest+json'}));
  if(dynamicManifestUrl)URL.revokeObjectURL(dynamicManifestUrl);
  dynamicManifestUrl=url;link.href=url;
 }catch(e){/* يبقى المانيفست العام عند تعذر إنشاء الخاص */}
}
async function resolveLinkChurch(){
 if(!linkChurchSlug){linkChurch=null;linkChurchState='none';return null}
 linkChurchState='loading';
 const res=await loadMeta({slug:linkChurchSlug});
 if(!res.ok){linkChurchState='error';return null}
 linkChurch=res.meta||null;
 linkChurchState=linkChurch?'found':'invalid';
 if(linkChurch)applyChurchIdentity(linkChurch);
 return linkChurch;
}
function churchCodeOf(c){return c?c.churchCode:''}
const DEFAULT_SERVICES=['الرياضة الروحية','الوعظ','الترنيم','العزف','الميديا','الاستقبال','الشبيبة الناشئة','الشبيبة الثانوية','الشبيبة الجامعية','خدمة الأولاد','التصوير'];
const ROLES=['الترنيم','الوعظ','العزف','الميديا','التصوير','الاستقبال','الأولاد'];
const ROLE_SERVICE={'الأولاد':'خدمة الأولاد'};
const MONTHS_AR=['كانون الثاني','شباط','آذار','نيسان','أيار','حزيران','تموز','آب','أيلول','تشرين الأول','تشرين الثاني','كانون الأول'];
function nowISO(){return new Date().toISOString()}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,10)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
// مصدر صورة آمن: data:image فقط ومهرّب، فلا يحقن عنوان/رابط خبيث معالج حدث
function safeImgSrc(v){return /^data:image\/[a-z0-9.+-]+[;,]/i.test(String(v||''))?esc(v):''}
/* SECURITY-CORE-START */
/* ---------- النسخة الاحتياطية المشفرة عند المؤسس ----------
   رموز الدخول على الخادم وحده مجزّأة PBKDF2؛ لا رمز ولا تجزئته في
   البيانات المتزامنة ولا على الجهاز. هنا تشفير ملف النسخة فقط. */
function bytesToHex(bytes){return Array.from(bytes).map(b=>b.toString(16).padStart(2,'0')).join('')}
function randomSalt(){
 try{
  const a=new Uint8Array(16);crypto.getRandomValues(a);return bytesToHex(a);
 }catch(e){
  let out='';for(let i=0;i<32;i++)out+='0123456789abcdef'[Math.floor(Math.random()*16)];
  return out+Date.now().toString(16);
 }
}
function sha256HexFallback(text){
 const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
 let bytes;
 try{bytes=new TextEncoder().encode(text)}catch(e){bytes=Uint8Array.from(unescape(encodeURIComponent(text)).split('').map(c=>c.charCodeAt(0)))}
 const bitLen=bytes.length*8;
 const padded=new Uint8Array((((bytes.length+9+63)>>6)<<6));
 padded.set(bytes);padded[bytes.length]=0x80;
 const view=new DataView(padded.buffer);
 view.setUint32(padded.length-4,bitLen>>>0);
 view.setUint32(padded.length-8,Math.floor(bitLen/4294967296));
 let h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
 const rotr=(x,n)=>((x>>>n)|(x<<(32-n)))>>>0;
 const w=new Uint32Array(64);
 for(let off=0;off<padded.length;off+=64){
  for(let i=0;i<16;i++)w[i]=view.getUint32(off+i*4);
  for(let i=16;i<64;i++){
   const s0=(rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>>3))>>>0;
   const s1=(rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>>10))>>>0;
   w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;
  }
  let[a,b,c,d,e,f,g,hh]=h;
  for(let i=0;i<64;i++){
   const S1=(rotr(e,6)^rotr(e,11)^rotr(e,25))>>>0;
   const ch=((e&f)^(~e&g))>>>0;
   const t1=(hh+S1+ch+K[i]+w[i])>>>0;
   const S0=(rotr(a,2)^rotr(a,13)^rotr(a,22))>>>0;
   const maj=((a&b)^(a&c)^(b&c))>>>0;
   const t2=(S0+maj)>>>0;
   hh=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
  }
  h=[(h[0]+a)>>>0,(h[1]+b)>>>0,(h[2]+c)>>>0,(h[3]+d)>>>0,(h[4]+e)>>>0,(h[5]+f)>>>0,(h[6]+g)>>>0,(h[7]+hh)>>>0];
 }
 return h.map(x=>x.toString(16).padStart(8,'0')).join('');
}
async function sha256Hex(text){
 try{
  if(crypto&&crypto.subtle&&crypto.subtle.digest){
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
   return bytesToHex(new Uint8Array(digest));
  }
 }catch(e){/* البديل النقي أدناه بنفس الناتج */}
 return sha256HexFallback(text);
}
async function migrateDbPins(data){
 if(!data||typeof data!=='object')return false;
 const had=hasPlainPinClient(data);
 if(had){const clean=stripPlainPins(data);for(const k of Object.keys(data))delete data[k];Object.assign(data,clean)}
 return had;
}
function stripPlainPins(value){
 if(Array.isArray(value))return value.map(stripPlainPins);
 if(value&&typeof value==='object'){
  const out={};
  for(const k of Object.keys(value)){
   if(k==='pin'||k==='pinHash'||k==='pinSalt')continue; // الاعتماد على الخادم وحده
   out[k]=stripPlainPins(value[k]);
  }
  return out;
 }
 return value;
}
function hasPlainPinClient(value){
 if(!value||typeof value!=='object')return false;
 for(const k of Object.keys(value)){
  const v=value[k];
  if((k==='pin'||k==='pinHash'||k==='pinSalt')&&v!==null&&v!==undefined&&String(v)!=='')return true;
  if(v&&typeof v==='object'&&hasPlainPinClient(v))return true;
 }
 return false;
}
function bytesToBase64(bytes){
 let bin='';const chunk=0x8000;
 for(let i=0;i<bytes.length;i+=chunk)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+chunk));
 return btoa(bin);
}
function base64ToBytes(b64){
 const bin=atob(String(b64||''));
 const out=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
 return out;
}
async function deriveBackupKey(password,salt,iterations){
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey(
  {name:'PBKDF2',salt:salt,iterations:iterations,hash:'SHA-256'},
  material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function encryptBackupPayload(payload,password){
 const salt=new Uint8Array(16);crypto.getRandomValues(salt);
 const iv=new Uint8Array(12);crypto.getRandomValues(iv);
 const iterations=210000;
 const key=await deriveBackupKey(password,salt,iterations);
 const plain=new TextEncoder().encode(JSON.stringify(payload));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},key,plain);
 return {
  kind:'at-jesus-feet-churches-backup-file',version:1,appVersion:1,
  stamp:payload.stamp||'',exportedAt:payload.exportedAt||null,
  kdf:{name:'PBKDF2',hash:'SHA-256',iterations:iterations,salt:bytesToBase64(salt)},
  cipher:{name:'AES-GCM',iv:bytesToBase64(iv)},
  data:bytesToBase64(new Uint8Array(cipher))
 };
}
async function decryptBackupEnvelope(envelope,password){
 if(!envelope||envelope.kind!=='at-jesus-feet-churches-backup-file'||!envelope.kdf||!envelope.cipher||!envelope.data)
  throw new Error('هذا الملف ليس ملف نسخة احتياطية من هذا التطبيق.');
 const salt=base64ToBytes(envelope.kdf.salt);
 const iv=base64ToBytes(envelope.cipher.iv);
 const iterations=Number(envelope.kdf.iterations)||210000;
 const key=await deriveBackupKey(password,salt,iterations);
 let plain;
 try{
  plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:iv},key,base64ToBytes(envelope.data));
 }catch(e){
  throw new Error('كلمة سر الملف غير صحيحة أو الملف تالف؛ لم يتغير أي شيء.');
 }
 const payload=JSON.parse(new TextDecoder().decode(plain));
 const problem=validateBackupPayload(payload);
 if(problem)throw new Error(problem+' لم يتغير أي شيء.');
 return payload;
}
function validateBackupPayload(payload){
 if(!payload||payload.kind!=='at-jesus-feet-churches-backup-data')return 'محتوى النسخة الاحتياطية غير صالح.';
 if(!payload.registry||!payload.registry.founder||!payload.registry.founder.code)return 'سجل المؤسس ناقص في النسخة الاحتياطية.';
 if(!Array.isArray(payload.registry.churches))return 'قائمة الكنائس ناقصة في النسخة الاحتياطية.';
 if(!Array.isArray(payload.churches))return 'بيانات الكنائس ناقصة في النسخة الاحتياطية.';
 for(const row of payload.churches){
  if(!row||!/^ajf-church-[A-Za-z0-9_-]+$/.test(String(row.rowId||'')))return 'صف كنيسة غير صالح في النسخة الاحتياطية.';
  if(row.data!==null&&row.data!==undefined&&typeof row.data!=='object')return 'بيانات كنيسة غير صالحة في النسخة الاحتياطية.';
 }
 return '';
}
/* SECURITY-CORE-END */
/* ---------- وسيط بيانات الكنائس: كل قراءة/كتابة عبره باعتماد الجلسة ----------
   لا قراءة ولا كتابة مباشرة بمفتاح anon، ولا رجوع صامت إليه عند فشل
   الوسيط؛ الفشل يظهر بسببِه ويبقى الحفظ المحلي منتظرًا المزامنة. */
/* وسيط ajf-churches-gateway: كل قراءة/كتابة بجلسة خادمية، بلا مفتاح anon
   وبلا رمز محفوظ. الفشل يظهر بسببِه ويبقى الحفظ المحلي منتظرًا المزامنة. */
async function gateway(payload){
 const body=Object.assign({},payload);
 delete body.rowId;
 if(!['login','founder-create','set-personal-pin','change-pin'].includes(body.action)){delete body.code;delete body.pin}
 if(authSession&&authSession.sessionToken&&!body.sessionToken)body.sessionToken=authSession.sessionToken;
 if(body.action==='read'||body.action==='write')body.clientVersionCode=AJF_CFG.appVersionCode||APP_BUILD;
 if(!AJF_CFG.apiBase)return {ok:false,status:0,reason:'not-configured',detail:'لم يُربط الوسيط الخادمي بعد.'};
 try{
  const ctrl=('AbortController' in window)?new AbortController():null;
  const timer=ctrl?setTimeout(()=>ctrl.abort(),15000):null;
  let r;
  try{r=await fetch(AJF_CFG.apiBase,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:ctrl?ctrl.signal:undefined})}
  finally{if(timer)clearTimeout(timer)}
  const data=await r.json().catch(()=>null);
  if(!data)return {ok:false,status:r.status,reason:'bad-response',detail:'ردّ الخادم غير مفهوم. حاول من جديد.'};
  if(r.ok&&data.ok)return Object.assign({ok:true,status:r.status},data);
  if(r.status===426)setAppUpdateState({phase:'available',forced:true,message:data.messageAr||data.detail||'هذه النسخة قديمة. نزّل أحدث إصدار.'});
  return {ok:false,status:r.status,reason:data.reason||data.error||('http-'+r.status),
   detail:data.detail||data.messageAr||(r.status===404?'الوسيط الخادمي غير منشور بعد (HTTP 404)؛ لا تُقرأ البيانات ولا تُكتب بدونه.':'ردّ الوسيط الخادمي بـ HTTP '+r.status+'.')};
 }catch(e){
  const timedOut=e&&(e.name==='AbortError');
  return {ok:false,status:0,reason:'network',detail:timedOut?'انتهت مهلة الاتصال بالخادم. تحقق من الإنترنت وحاول من جديد.':'لا يوجد اتصال الآن للوصول إلى الوسيط الخادمي.'};
 }
}
async function loadMeta(query){
 const res=await gateway(Object.assign({action:'meta'},query||{}));
 if(res.ok)founderExists=!!res.founderExists;
 return res;
}
function defaultServices(){return DEFAULT_SERVICES.map((name,i)=>({id:'svc-'+i,name:name,_u:null}))}
function seed(){return {pastor:null,members:[],services:defaultServices(),deletedServices:[],settings:{churchName:'',country:'',city:'',churchCode:'',churchId:'',roleServices:{},_u:null},schedule:{month:currentMonth(),months:{},_u:null},notifications:[],gallery:[],deletedGallery:[],deletedMembers:[],deletedNotifs:[],deletedReplies:[],pushRequests:[],deletedPushRequests:[],session:null,_rev:0}}
function servicesList(){return (db.services||[]).map(x=>x.name)}
function churchName(){return (db.settings&&db.settings.churchName)||(linkChurch&&linkChurch.churchName)||(churchCtx&&churchCtx.churchName)||'تنظيم خدمة الكنائس'}
function churchPlace(){const st=(db.settings&&db.settings.churchName)?db.settings:(linkChurch||churchCtx||{});return [st.city,st.country].filter(Boolean).join('، ')}
function currentMonth(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
function validMonth(m){return /^\d{4}-(0[1-9]|1[0-2])$/.test(m||'')}
function sundays(month){
 if(!validMonth(month))month=currentMonth();
 const[y,m]=month.split('-').map(Number);const out=[];const d=new Date(y,m-1,1);
 while(d.getMonth()===m-1){if(d.getDay()===0)out.push(y+'-'+String(m).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'));d.setDate(d.getDate()+1)}
 return out;
}
function normalize(d){
 const base=seed();const out=Object.assign(base,(d&&typeof d==='object')?d:{});
 if(!Array.isArray(out.services))out.services=defaultServices();
 const seenSvc=new Set();
 out.services=out.services.filter(x=>x&&x.id&&x.name&&!seenSvc.has(x.name)&&seenSvc.add(x.name))
  .map(x=>({id:String(x.id),name:String(x.name),_u:x._u||null}));
 if(!Array.isArray(out.deletedServices))out.deletedServices=[];
 if(!out.settings||typeof out.settings!=='object')out.settings=base.settings;
 if(!out.settings.roleServices||typeof out.settings.roleServices!=='object')out.settings.roleServices={};
 out.settings.churchName=out.settings.churchName||'';out.settings.country=out.settings.country||'';out.settings.city=out.settings.city||'';out.settings.churchCode=out.settings.churchCode||'';out.settings.churchId=out.settings.churchId||'';
 if(out.session&&typeof out.session==='object')delete out.session.pin; // لا رمز جلسة محفوظ أبدًا
 const svcNames=out.services.map(x=>x.name);
 if(!Array.isArray(out.members))out.members=[];
 out.members=out.members.filter(x=>x&&x.id).map(x=>Object.assign({services:[],role:'member',joinedAt:null,lastLogin:null,lastSeen:null,presenceAt:null,notifSeenAt:null,_u:null},x,{role:(x.isPastor||x.title==='راعٍ')?'pastor':'member',title:x.title||'عضو خادم',isPastor:!!(x.isPastor||x.title==='راعٍ'),services:Array.isArray(x.services)?x.services.filter(s=>svcNames.includes(s)):[]}));
 if(!Array.isArray(out.notifications))out.notifications=[];
 out.notifications=out.notifications.filter(n=>n&&n.id).map(n=>Object.assign({target:'الكل',targetPersonId:null,text:'',at:null,_u:null,replies:[]},n,{replies:Array.isArray(n.replies)?n.replies.filter(r=>r&&r.id):[]}));
 if(!Array.isArray(out.gallery))out.gallery=[];
 out.gallery=out.gallery.filter(g=>g&&g.id&&typeof g.dataUrl==='string'&&/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(g.dataUrl)&&g.dataUrl.length<=600000)
  .map(g=>({id:String(g.id),title:String(g.title||''),dataUrl:g.dataUrl,at:g.at||null,_u:g._u||g.at||null}));
 if(!Array.isArray(out.deletedGallery))out.deletedGallery=[];
 if(!Array.isArray(out.deletedMembers))out.deletedMembers=[];
 if(!Array.isArray(out.deletedNotifs))out.deletedNotifs=[];
 if(!Array.isArray(out.deletedReplies))out.deletedReplies=[];
 if(!Array.isArray(out.pushRequests))out.pushRequests=[];
 out.pushRequests=trimPushRequests(out.pushRequests.filter(x=>x&&x.id&&x.text).map(x=>Object.assign({kind:'member-reply',sourceId:null,notificationId:null,fromMemberId:null,fromName:'',dutyMonth:null,dutyDate:null,dutyRole:null,at:null,_u:null,status:'pending',claimedBy:null,claimedAt:null,attempts:0,nextAttemptAt:null,lastError:null,sentAt:null,recipients:null,sentVia:null},x,{text:String(x.text).slice(0,300),status:x.status==='sent'?'sent':'pending'})));
 if(!Array.isArray(out.deletedPushRequests))out.deletedPushRequests=[];
 if(!out.schedule||typeof out.schedule!=='object')out.schedule=base.schedule;
 if(!validMonth(out.schedule.month))out.schedule.month=currentMonth();
 if(!out.schedule.months||typeof out.schedule.months!=='object')out.schedule.months={};
 // ترحيل الصيغة القديمة schedule.rows إلى months[month]
 if(Array.isArray(out.schedule.rows)&&out.schedule.rows.length&&!out.schedule.months[out.schedule.month]){
  out.schedule.months[out.schedule.month]=out.schedule.rows;
 }
 delete out.schedule.rows;
 Object.keys(out.schedule.months).forEach(mk=>{
  if(!validMonth(mk)){delete out.schedule.months[mk];return}
  const rows=Array.isArray(out.schedule.months[mk])?out.schedule.months[mk]:[];
  const byDate={};rows.forEach(r=>{if(r&&r.date)byDate[r.date]=r});
  out.schedule.months[mk]=sundays(mk).map(date=>{
   const r=byDate[date]||{};
   const assignments={};const responses={};
   ROLES.forEach(role=>{
    let v=(r.assignments&&r.assignments[role])||'';
    // ترحيل التعيين بالاسم إلى رقم العضو
    if(v&&!out.members.some(x=>x.id===v)){const byName=out.members.find(x=>x.name===v);v=byName?byName.id:''}
    assignments[role]=v;
    const resp=r.responses&&r.responses[role];
    if(resp&&v&&resp.memberId===v&&(resp.status==='confirmed'||resp.status==='apologized'))responses[role]=resp;
   });
   return {date:date,assignments:assignments,responses:responses,_u:r._u||null};
  });
 });
 if(out.pastor&&typeof out.pastor!=='object')out.pastor=null;
 if(typeof out._rev!=='number')out._rev=0;
 return out;
}
function load(){try{const raw=localStorage.getItem(KEY);return raw?normalize(JSON.parse(raw)):null}catch(e){return null}}
let db=load()||seed();
let stack=[{screen:'home'}];
let installPrompt=null;
let viewMonth=null; // شهر المناسبات المعروض محليًا (للعضو لا يُحفظ مركزيًا)
let sessionGen=0; // يبطل نبضات الحضور بعد الخروج
let authGate=null; // null=بوابة الدخول | 'pastor'=دخول الراعي | 'member'=دخول العضو
let authError=''; // تبقى رسالة خطأ الدخول ظاهرة رغم إعادة الرسم بالمزامنة
let editNotifId=null,editReplyId=null;
let pendingGalleryFile=null,pendingGalleryPreview=''; // الصورة المختارة محفوظة بالذاكرة حتى لا تمسحها إعادة رسم بالخلفية
function setAuthError(msg){authError=msg;const e=document.getElementById('authErr');if(e)e.textContent=msg}
const busyActions=new Set();
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;render(true)});
function persist(){try{localStorage.setItem(KEY,JSON.stringify(stripPlainPins(JSON.parse(JSON.stringify(db)))))}catch(e){}}
/* ---------- إشعارات OneSignal الفورية ---------- */
const ONESIGNAL_APP_ID='3ff4f560-d425-4529-8902-74e48b778537';
const PUSH_KEY_STORAGE='at-jesus-feet-shared-onesignal-rest-key'; // مفتاح قديم على الجهاز: يُمسح ولا يُستعمل أبدًا
const PUSH_KEY_LEGACY=['at-jesus-feet-onesignal-rest-key','at-jesus-feet-churches-onesignal-rest-key'];
const PUSH_PENDING_STORAGE='at-jesus-feet-churches-pending-push';
const PUSH_DISMISS_KEY='at-jesus-feet-churches-push-dismissed';
/* داخل APK: جسر أصلي AJFNativePush (OneSignal Android SDK) لأن WebView
   على file:// لا Notification ولا serviceWorker ولا PushManager فيه.
   على الويب يبقى OneSignal Web كما هو تمامًا. */
function nativePush(){try{return (window.AJFNativePush&&typeof window.AJFNativePush.getStateJson==='function')?window.AJFNativePush:null}catch(e){return null}}
function nativePushState(){try{return JSON.parse(nativePush().getStateJson()||'{}')}catch(e){return {}}}
let pushState=nativePush()?(nativePushState().optedIn?'subscribed':(nativePushState().permission||'default')):(('Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window)?Notification.permission:'unsupported'); // default|granted|denied|subscribed|unsupported — يظهر دائمًا بحالته
let pushError='';
let pushLinkState=''; // '' لم يُتحقق بعد | 'linked' مرتبط برقم التعريف والخدمات | 'failed' فشل الربط وسببه في pushLinkError
let pushLinkError='';
let pushLinkSignature=''; // آخر ربط ناجح (رقم التعريف+الصفة+الخدمات) حتى لا نكرر الوسوم بلا داعٍ
const PUSH_RESULT_STORAGE='at-jesus-feet-churches-last-push-result';
let lastPushResult=null;try{lastPushResult=JSON.parse(localStorage.getItem(PUSH_RESULT_STORAGE)||'null')}catch(e){}
let oneSignalReady=null; // وعد التهيئة الجارية فقط؛ الفشل لا يُحفظ أبدًا حتى تنجح إعادة المحاولة
let oneSignalInstance=null;
function serviceTag(svc){let h=0;const str=String(svc);for(let i=0;i<str.length;i++)h=((h<<5)-h+str.charCodeAt(i))|0;return 'service_'+(h>>>0).toString(36)}
function pushSupported(){return !!nativePush()||('Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window)}
/* محوّل يجعل SDK الأصلي بواجهة OneSignal Web نفسها التي يستعملها باقي
   الكود: login برقم التعريف الخارجي، وسوم الخدمات، optIn، إذن. */
function nativePushAdapter(){
 const bridge=nativePush();
 const sub={
  get optedIn(){return !!nativePushState().optedIn},
  get id(){return nativePushState().subscriptionId||null},
  get token(){return nativePushState().token||null},
  optIn(){bridge.optIn()}
 };
 return {
  login(id){bridge.login(String(id));return Promise.resolve()},
  logout(){try{bridge.logout()}catch(e){}return Promise.resolve()},
  Notifications:{
   requestPermission(){
    return new Promise(resolve=>{
     let done=false;
     window.__ajfPushPermissionResult=granted=>{if(!done){done=true;resolve(!!granted)}};
     try{bridge.requestPermission()}catch(e){if(!done){done=true;resolve(false)}}
     setTimeout(()=>{if(!done){done=true;resolve(!!nativePushState().permissionGranted)}},30000);
    });
   }
  },
  User:{
   PushSubscription:sub,
   get externalId(){try{return bridge.getExternalId()||null}catch(e){return null}},
   addTags(tags){bridge.addTags(JSON.stringify(tags||{}));return Promise.resolve()},
   getTags(){try{return Promise.resolve(JSON.parse(bridge.getTagsJson()||'{}'))}catch(e){return Promise.resolve({})}}
  }
 };
}
function appBasePath(){
 // مجلد التطبيق الحالي، مثل /at-jesus-feet/ على GitHub Pages أو / محليًا
 const p=location.pathname;
 return p.endsWith('/')?p:p.slice(0,p.lastIndexOf('/')+1);
}
function loadOneSignalSdk(){
 return new Promise((resolve,reject)=>{
  if(window.OneSignal&&window.OneSignal.init){resolve(window.OneSignal);return}
  window.OneSignalDeferred=window.OneSignalDeferred||[];
  let settled=false;
  const done=os=>{if(!settled){settled=true;resolve(os)}};
  const fail=e=>{if(!settled){settled=true;reject(e)}};
  window.OneSignalDeferred.push(os=>done(os));
  // إن لم يصل SDK خلال المهلة (شبكة بطيئة/محجوبة) نعيد حقن السكربت مرة عند كل محاولة
  setTimeout(()=>{
   if(settled)return;
   if(window.OneSignal&&window.OneSignal.init){done(window.OneSignal);return}
   const s=document.createElement('script');
   s.src='https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
   s.async=true;
   s.onerror=()=>fail(new Error('تعذّر تحميل مكتبة الإشعارات من خادمها (cdn.onesignal.com). تحقق من الاتصال أو مانع الإعلانات.'));
   document.head.appendChild(s);
   setTimeout(()=>{if(!settled)fail(new Error('تأخر تحميل مكتبة الإشعارات. تحقق من الاتصال وحاول مجددًا.'))},15000);
  },6000);
 });
}
async function initOneSignalOnce(){
 if(oneSignalInstance)return oneSignalInstance;
 if(nativePush()){
  oneSignalInstance=nativePushAdapter();pushError='';refreshPushState(oneSignalInstance);
  return oneSignalInstance;
 }
 if(!pushSupported()){pushState='unsupported';return null}
 const OneSignal=await loadOneSignalSdk();
 const base=appBasePath();
 try{
  // توثيق OneSignal الحالي: serviceWorkerPath بلا شرطة مائلة أولى، والنطاق هو مجلد الملف
  await OneSignal.init({
   appId:ONESIGNAL_APP_ID,
   serviceWorkerPath:base.replace(/^\//,'')+'OneSignalSDKWorker.js',
   serviceWorkerParam:{scope:base},
   allowLocalhostAsSecureOrigin:true
  });
 }catch(e){
  const msg=(e&&e.message)?e.message:String(e);
  if(/already initialized/i.test(msg)){oneSignalInstance=OneSignal;refreshPushState(OneSignal);return OneSignal}
  throw new Error('رفضت خدمة الإشعارات التهيئة: '+msg);
 }
 oneSignalInstance=OneSignal;
 pushError='';
 refreshPushState(OneSignal);
 if(OneSignal.User&&OneSignal.User.PushSubscription&&OneSignal.User.PushSubscription.addEventListener)
  OneSignal.User.PushSubscription.addEventListener('change',async()=>{refreshPushState(OneSignal);if(pushState==='subscribed'&&me())await tagPushSubscription();render(true)});
 return OneSignal;
}
function initOneSignal(){
 if(oneSignalInstance)return Promise.resolve(oneSignalInstance);
 if(oneSignalReady)return oneSignalReady;
 oneSignalReady=initOneSignalOnce()
  .catch(e=>{
   pushError=(e&&e.message)?e.message:String(e);
   console.error('[push]',e);
   // عامل التطبيق للتثبيت والعمل دون اتصال حتى لو فشلت خدمة الإشعارات
   if('serviceWorker' in navigator)navigator.serviceWorker.register('OneSignalSDKWorker.js',{scope:'./'}).catch(err=>console.error('[sw]',err));
   return null;
  })
  .finally(()=>{oneSignalReady=null});
 return oneSignalReady;
}
async function initOneSignalWithRetry(attempts){
 let OS=null;
 for(let i=0;i<(attempts||3)&&!OS;i++){
  OS=await initOneSignal();
  if(!OS&&i<(attempts||3)-1)await new Promise(r=>setTimeout(r,1200*(i+1)));
 }
 return OS;
}
function refreshPushState(OS){
 try{
  const opted=OS&&OS.User&&OS.User.PushSubscription&&OS.User.PushSubscription.optedIn;
  if(opted)pushState='subscribed';
  else if(nativePush())pushState=nativePushState().permission||'default';
  else if('Notification' in window)pushState=Notification.permission;
 }catch(e){}
 return pushState;
}
function pushExternalId(m){return (churchCtx?churchCtx.churchId:'')+':'+String(m.code)}
function pushSignature(m){return [pushExternalId(m),isPastor()?'pastor':'member',(m.services||[]).slice().sort().join('|'),servicesList().join('|')].join('::')}
async function waitForPushSubscription(OS,timeoutMs){
 // الاشتراك يكتمل بشكل غير متزامن بعد optIn؛ لا نحكم بالفشل ولا نربط الوسوم قبل ظهوره فعلًا
 const deadline=Date.now()+(timeoutMs||10000);
 while(Date.now()<deadline){
  const sub=OS&&OS.User&&OS.User.PushSubscription;
  if(sub&&sub.optedIn&&(sub.id||sub.token))return true;
  if(sub&&sub.optedIn&&Date.now()>deadline-8000&&sub.id===undefined&&sub.token===undefined)return true;
  await new Promise(r=>setTimeout(r,400));
 }
 const sub=OS&&OS.User&&OS.User.PushSubscription;
 return !!(sub&&sub.optedIn);
}
async function tagPushSubscription(force){
 const m=me();if(!m)return {ok:false,reason:'no-session'};
 const OS=await initOneSignal();
 if(!OS){pushLinkState='failed';pushLinkError=pushError||'تعذّر تحميل خدمة الإشعارات.';render(true);return {ok:false,reason:'no-sdk',error:pushLinkError}}
 refreshPushState(OS);
 if(pushState!=='subscribed'){
  // لا نربط رقم التعريف والوسوم بمستخدم مجهول قبل اكتمال الاشتراك، وإلا ضاع الربط
  return {ok:false,reason:'not-subscribed'};
 }
 const sig=pushSignature(m);
 if(!force&&pushLinkState==='linked'&&pushLinkSignature===sig)return {ok:true,cached:true};
 try{
  if(!OS.login)throw new Error('مكتبة الإشعارات لا تدعم ربط رقم التعريف (login).');
  await OS.login(pushExternalId(m));
  const tags={member_code:String(m.code),church_id:churchCtx?churchCtx.churchId:'',role:isPastor()?'pastor':'member'};
  servicesList().forEach(svc=>{tags[serviceTag(svc)]=(m.services&&m.services.includes(svc))?'1':'0'});
  if(!OS.User||!OS.User.addTags)throw new Error('مكتبة الإشعارات لا تدعم الوسوم (addTags).');
  await OS.User.addTags(tags);
  // تحقق فعلي من الربط إن أتاحته المكتبة، بدل افتراض النجاح
  const ext=OS.User.externalId;
  if(ext!==undefined&&ext!==null&&String(ext)!==pushExternalId(m))
   throw new Error('لم يثبت ربط رقم التعريف: المسجّل عند خدمة الإشعارات «'+ext+'» بدل «'+m.code+'».');
  if(OS.User.getTags){
   const got=await OS.User.getTags();
   if(got&&((got.member_code!==undefined&&String(got.member_code)!==String(m.code))||(got.church_id!==undefined&&String(got.church_id)!==String(churchCtx?churchCtx.churchId:''))))
    throw new Error('لم تثبت وسوم الكنيسة والخدمات عند خدمة الإشعارات.');
  }
  pushLinkState='linked';pushLinkError='';pushLinkSignature=sig;
  render(true); // لا يبقى الشريط «جارٍ التحقق» بعد ربط مشترك سابق عند الدخول
  return {ok:true};
 }catch(e){
  pushLinkState='failed';pushLinkSignature='';
  pushLinkError=(e&&e.message)?e.message:String(e);
  console.error('[push-link]',e);
  render(true);
  return {ok:false,reason:'link',error:pushLinkError};
 }
}
async function enablePush(btn){
 if(!nativePush()&&'Notification' in window&&Notification.permission==='denied'){pushState='denied';render(true);toast('الإشعارات محظورة من إعدادات المتصفح لهذا الموقع. فعّلها من إعدادات الموقع في المتصفح ثم اضغط إعادة التفعيل.','err');return}
 if(!pushSupported()){toast('هذا المتصفح لا يدعم الإشعارات الفورية. على أندرويد جرّب Chrome، وعلى آيفون ثبّت التطبيق على الشاشة الرئيسية أولًا.','err');return}
 toast('جارٍ تفعيل الإشعارات الفورية…');
 const OS=await initOneSignalWithRetry(3);
 if(!OS){toast(pushError||'تعذّر تحميل خدمة الإشعارات الآن. تحقق من الاتصال وحاول مجددًا.','err');render(true);return}
 try{
  const granted=await OS.Notifications.requestPermission();
  if(!granted&&!(nativePush()?nativePushState().permissionGranted:('Notification' in window&&Notification.permission==='granted'))){
   refreshPushState(OS);render(true);
   toast(nativePush()?'لم يُسمح بالإشعارات. فعّلها من إعدادات التطبيق على الهاتف ثم اضغط إعادة التفعيل.':'لم يُسمح بالإشعارات. فعّلها من إعدادات المتصفح لهذا الموقع.','warn');return;
  }
  if(OS.User&&OS.User.PushSubscription&&OS.User.PushSubscription.optIn)await OS.User.PushSubscription.optIn();
  const opted=await waitForPushSubscription(OS,12000);
  if(!opted){refreshPushState(OS);pushError='سُمح بالإشعارات لكن لم يكتمل الاشتراك عند خدمة الإشعارات خلال المهلة.';render(true);toast(pushError+' اضغط إعادة التفعيل.','warn');return}
  const link=await tagPushSubscription(true);
  refreshPushState(OS);
  try{localStorage.removeItem(PUSH_DISMISS_KEY)}catch(e){}
  render(true);
  if(!link.ok){toast('الاشتراك تم، لكن فشل ربطه برقم تعريفك وخدماتك: '+(link.error||pushLinkError||'')+' اضغط إعادة التفعيل.','err');return}
  pushError='';
  toast('تم تفعيل الإشعارات الفورية وربطها برقم تعريفك وخدماتك ✓');
 }catch(e){pushError=(e&&e.message)?e.message:String(e);console.error('[push]',e);toast('تعذّر تفعيل الإشعارات الفورية: '+pushError,'err');render(true)}
}

async function ensurePushLinkedHere(){
 // قبل أي إشعار تجريبي: تفعيل/إعادة ربط اشتراك هذا الجهاز برقم تعريف
 // الشخص داخل هذه النسخة بالذات. الاشتراك في نسخة أخرى (برقم تعريف بلا
 // معرّف كنيسة مثلًا) لا يكفي، وبدون هذا الربط يرد OneSignal بـ HTTP 200
 // وid فارغ أي لا مشترك مطابق، فلا يصل شيء رغم نجاح الطلب ظاهريًا.
 if(!pushSupported())return {ok:false,detail:'هذا المتصفح لا يدعم الإشعارات الفورية على هذا الجهاز.'};
 if(!nativePush()&&'Notification' in window&&Notification.permission==='denied')
  return {ok:false,detail:'الإشعارات محظورة من إعدادات المتصفح لهذا الموقع. فعّلها من إعدادات الموقع ثم أعد المحاولة.'};
 await enablePush();
 if(pushState==='subscribed'&&pushLinkState==='linked')return {ok:true};
 return {ok:false,detail:pushLinkError||pushError||'لم يكتمل تفعيل الإشعارات الفورية وربطها برقم تعريفك على هذا الجهاز بعد. اضغط «إعادة تفعيل الإشعارات الفورية» ثم أعد الإرسال التجريبي.'};
}
function oneSignalNoRecipientDetail(){
 return 'لا مشترك فوري مطابق بعد: الإشعارات الفورية غير مفعّلة أو غير مرتبطة برقم التعريف على جهاز المستقبِل في هذه النسخة. فعّلها من زر «تفعيل/إعادة تفعيل الإشعارات الفورية» على ذلك الجهاز ثم أعد الإرسال.';
}
function pushBannerHTML(){
 // زر الإشعارات الفورية ظاهر دائمًا بحالته الصحيحة، ولا يختفي بصمت أبدًا
 const states={
  subscribed:['الإشعارات الفورية مفعّلة على هذا الجهاز ✓','إعادة تفعيل الإشعارات الفورية'],
  granted:['الإشعارات مسموحة، اضغط لإتمام الاشتراك حتى تصلك حتى والتطبيق مطفي.','إتمام تفعيل الإشعارات الفورية'],
  denied:[nativePush()?'الإشعارات الفورية محظورة من إعدادات التطبيق على الهاتف. فعّلها من إعدادات التطبيق ثم اضغط إعادة التفعيل.':'الإشعارات الفورية محظورة من إعدادات المتصفح لهذا الموقع. فعّلها من إعدادات الموقع ثم اضغط إعادة التفعيل.','إعادة تفعيل الإشعارات الفورية'],
  unsupported:['هذا المتصفح لا يدعم الإشعارات الفورية. على أندرويد جرّب Chrome، وعلى آيفون ثبّت التطبيق على الشاشة الرئيسية أولًا.','تفعيل الإشعارات الفورية'],
  default:['فعّل الإشعارات الفورية لتصلك إشعارات الراعي حتى والتطبيق مطفي.','تفعيل الإشعارات الفورية']
 };
 const st=states[pushState]||states.default;
 let main=st[0],btn=st[1];
 if(pushState==='subscribed'&&pushLinkState==='linked')main='الإشعارات الفورية مفعّلة ومرتبطة برقم تعريفك وخدماتك على هذا الجهاز ✓';
 else if(pushState==='subscribed'&&pushLinkState==='failed'){main='الإشعارات مفعّلة على الجهاز، لكن ربطها برقم تعريفك وخدماتك فشل، فلن تصلك الإشعارات الخاصة أو إشعارات خدمتك.';btn='إعادة ربط الإشعارات الفورية'}
 else if(pushState==='subscribed')main='الإشعارات الفورية مفعّلة على هذا الجهاز، وجارٍ التحقق من ربطها برقم تعريفك وخدماتك…';
 const errText=pushLinkState==='failed'&&pushLinkError?pushLinkError:pushError;
 return `<div class="pushBanner"><span>${main}${pushState==='denied'?pushDeniedStepsHTML():''}${errText?'<br><span class="pushErr">سبب الفشل: '+esc(errText)+'</span>':''}</span><span class="row"><button class="primary" id="enablePushBtn">${btn}</button></span></div>`;
}
function pushSettingsHTML(){
 const labels={subscribed:'مفعّلة على هذا الجهاز ✓',granted:'مسموحة، اضغط التفعيل لإتمام الاشتراك',denied:nativePush()?'محظورة — فعّلها من إعدادات التطبيق على الهاتف':'محظورة من المتصفح — فعّلها من إعدادات المتصفح لهذا الموقع',default:'غير مفعّلة بعد',unsupported:'هذا المتصفح لا يدعمها — جرّب Chrome',unknown:'جارٍ التحقق…'};
 const linkLabel=pushState!=='subscribed'?'غير مرتبط بعد':pushLinkState==='linked'?'مرتبط برقم تعريفك وخدماتك ✓':pushLinkState==='failed'?'فشل الربط برقم تعريفك وخدماتك':'جارٍ التحقق من الربط…';
 const errText2=pushLinkState==='failed'&&pushLinkError?pushLinkError:pushError;
 let html=`<div class="card"><h3>الإشعارات الفورية</h3><p class="sub">الحالة: ${labels[pushState]||labels.unknown}</p><p class="sub">الربط: ${linkLabel}</p>${errText2?`<p class="err">سبب الفشل: ${esc(errText2)}</p>`:''}
 <button class="primary" id="enablePushBtn2">${pushState==='subscribed'?(pushLinkState==='failed'?'إعادة ربط الإشعارات الفورية':'إعادة تفعيل الإشعارات الفورية'):'تفعيل الإشعارات الفورية'}</button></div>`;
 html+=pushKeySetupHTML('settings',false);
 return html;
}
function getPushRestKey(){
 // لا مفتاح إرسال على أي جهاز: الإرسال عبر الوسيط الخادمي وحده،
 // وأي مفتاح قديم محفوظ يُمسح عند أول فحص.
 try{[PUSH_KEY_STORAGE].concat(PUSH_KEY_LEGACY).forEach(k=>localStorage.removeItem(k))}catch(e){}
 return '';
}
function setPushRestKey(){return false}
function deletePushRestKey(){getPushRestKey()}
function pushKeyFingerprint(){return ''}
function pendingPushContextId(){
 return true?(churchCtx?churchCtx.churchId:''):'main';
}
function getPendingPush(){
 try{
  const list=JSON.parse(localStorage.getItem(PUSH_PENDING_STORAGE)||'[]');
  return Array.isArray(list)?list.filter(x=>x&&x.id&&x.text):[];
 }catch(e){return []}
}
function savePendingPush(list){
 try{localStorage.setItem(PUSH_PENDING_STORAGE,JSON.stringify((list||[]).slice(-20)))}catch(e){}
}
function queuePendingPush(item){
 const list=getPendingPush().filter(x=>x.id!==item.id);
 list.push(Object.assign({contextId:pendingPushContextId(),at:nowISO()},item));
 savePendingPush(list);
 return list.length;
}
function removePendingPush(id){savePendingPush(getPendingPush().filter(x=>x.id!==id))}
function pendingPushForHere(){
 return getPendingPush().filter(x=>!x.contextId||x.contextId===pendingPushContextId());
}
let pendingPushRetrying=false;
function trimPushRequests(list){
 const out=(list||[]).slice().sort((a,b)=>new Date(a.at||0)-new Date(b.at||0));
 while(out.length>100){
  const sentIdx=out.findIndex(x=>x.status==='sent');
  out.splice(sentIdx>=0?sentIdx:0,1); // نحذف الأقدم المُرسل أولًا، والمنتظر آخر ما يُحذف
 }
 return out;
}
function pendingSyncedPushCount(){
 return (db.pushRequests||[]).filter(x=>x&&x.status!=='sent').length;
}
function pendingPushCount(){return pendingSyncedPushCount()+pendingPushForHere().length}
async function retryPendingPush(showToast){
 const synced=await processSyncedPushRequests(true);
 if(showToast)toast(synced.sent?'أُرسل '+synced.sent+' إشعار فوري منتظر ✓':'لا إشعارات فورية منتظرة أُرسلت الآن؛ المنتظر يُعاد تلقائيًا.',synced.sent?'ok':'warn');
 return synced;
}
/* وسيط الإرسال: ajf-churches-gateway بمفتاح مضبوط سرًا على الخادم.
   المستلمون يُحسبون خادميًا ونص الإشعار الفوري عام بلا محتوى حساس:
   خدمة من قسم الإشعارات فقط، وعضو محدد من قسم الأعضاء، وردّ العضو
   إلى الراعي فقط. بلا ضبط على الخادم يظهر الفشل بصدق ويبقى الطلب منتظرًا. */
const PUSH_RELAY_FUNCTION='ajf-churches-gateway';
const PUSH_DEVICE_KEY='at-jesus-feet-push-device-id';
const PUSH_RELAY_STATE_KEY='at-jesus-feet-churches-relay-state';
let pushRelayState=null;try{pushRelayState=JSON.parse(localStorage.getItem(PUSH_RELAY_STATE_KEY)||'null')}catch(e){}
function setPushRelayState(state,detail){
 pushRelayState={state:state,detail:detail||'',at:nowISO()};
 try{localStorage.setItem(PUSH_RELAY_STATE_KEY,JSON.stringify(pushRelayState))}catch(e){}
}
function pushDeviceId(){
 try{
  let v=localStorage.getItem(PUSH_DEVICE_KEY);
  if(!v){v=uid();localStorage.setItem(PUSH_DEVICE_KEY,v)}
  return v;
 }catch(e){return 'device'}
}
function pastorPushCodes(){
 const codes=[];
 if(db.pastor&&db.pastor.code)codes.push(String(db.pastor.code));
 (db.members||[]).filter(x=>x.role==='pastor'&&x.code).forEach(x=>codes.push(String(x.code)));
 return [...new Set(codes)];
}
function queuePushRequest(kind,details){
 if(!Array.isArray(db.pushRequests))db.pushRequests=[];
 if(kind==='pastor-test'){
  const pendingTest=db.pushRequests.find(x=>x.kind==='pastor-test'&&x.status!=='sent');
  if(pendingTest)return pendingTest; // لا تتراكم تجريبيات منتظرة تنطلق دفعة واحدة
 }
 const id=kind+'-'+details.sourceId;
 let req=db.pushRequests.find(x=>x.id===id);
 if(req&&req.status==='sent')return req;
 const now=nowISO();
 req=Object.assign(req||{},{id:id,kind:kind,sourceId:details.sourceId,notificationId:details.notificationId||null,
  fromMemberId:details.fromMemberId||null,fromName:details.fromName||'',
  dutyMonth:details.dutyMonth||null,dutyDate:details.dutyDate||null,dutyRole:details.dutyRole||null,
  text:String(details.text||'').slice(0,300),
  at:(req&&req.at)||now,_u:now,status:'pending',claimedBy:null,claimedAt:null,attempts:(req&&req.attempts)||0,
  nextAttemptAt:null,lastError:null,recipients:null,sentVia:null});
 if(!db.pushRequests.some(x=>x.id===id))db.pushRequests.push(req);
 db.pushRequests=trimPushRequests(db.pushRequests);
 return req;
}
function pushAppUrl(){
 try{
  if(typeof currentChurchLink==='function')return currentChurchLink();
 }catch(e){}
 return location.origin+appBasePath();
}
async function relayPushRequest(req){
 if(!authSession||!authSession.sessionToken)return {ok:false,reason:'need_login',detail:'يلزم تسجيل الدخول أولًا.'};
 let body=null;
 if(req.kind==='pastor-test')body={action:'push-test'};
 else if(req.kind==='member-reply'||req.kind==='duty-response')body={action:'push-send',kind:'reply'};
 else if(req.kind==='pastor-notification'||req.kind==='pastor-reply'){
  const n=(db.notifications||[]).find(x=>x&&x.id===req.notificationId);
  if(!n)return {ok:false,reason:'no-source',detail:'الإشعار غير موجود على هذا الجهاز بعد.'};
  body=n.targetPersonId?{action:'push-send',kind:'member',memberId:n.targetPersonId}
                       :{action:'push-send',kind:'service',service:n.target};
 }else return {ok:false,reason:'unknown-kind',detail:'نوع إشعار غير معروف.'};
 const res=await gateway(body);
 if(res.ok){setPushRelayState('deployed','');return {ok:true,recipients:(typeof res.recipients==='number'?res.recipients:null),via:'relay'}}
 const notConfigured=res.reason==='push_not_configured'||res.status===503;
 setPushRelayState(notConfigured?'not-configured':'deployed',res.detail||'');
 return {ok:false,reason:res.reason,notDeployed:notConfigured,detail:res.detail};
}
function relayFallbackEligible(){return false} // لا احتياطي بمفتاح جهاز أبدًا
function markPushRequestSent(req,recipients,via){
 const cur=(db.pushRequests||[]).find(x=>x.id===req.id)||req;
 cur.status='sent';cur.sentAt=nowISO();cur._u=cur.sentAt;cur.claimedBy=null;cur.claimedAt=null;
 cur.lastError=null;cur.recipients=(typeof recipients==='number'?recipients:null);cur.sentVia=via||null;
 persist();
 return cur;
}
function notePushRequestFailure(req,detail,reason){
 const cur=(db.pushRequests||[]).find(x=>x.id===req.id)||req;
 cur.status='pending';cur.claimedBy=null;cur.claimedAt=null;
 cur.attempts=(cur.attempts||0)+1;
 const waitMs=reason==='in-progress'?30000:Math.min(3600000,300000*cur.attempts);
 cur.nextAttemptAt=new Date(Date.now()+waitMs).toISOString();
 cur.lastError=detail||reason||'تعذّر الإرسال الفوري.';
 cur._u=nowISO();persist();
 return cur;
}
async function attemptPushRequest(req){
 const relay=await relayPushRequest(req);
 if(relay.ok){markPushRequestSent(req,relay.recipients,'relay');await save();return relay}
 notePushRequestFailure(req,relay.detail||relay.reason,relay.reason);
 await save();
 return {ok:false,reason:relay.reason,detail:relay.detail,pending:true,notDeployed:!!relay.notDeployed};
}
function pushRequestDestLabel(req){
 if(req.kind==='pastor-test')return 'التجريبي إليك';
 if(req.kind==='member-reply'||req.kind==='duty-response')return 'إلى الراعي بردّ العضو';
 const n=(db.notifications||[]).find(x=>x&&x.id===req.notificationId);
 if(!n)return req.kind==='pastor-reply'?'بردّ الراعي':'للأعضاء';
 const dest=n.targetPersonId?'للشخص المحدد':n.target==='الكل'?'للكل':'لخدمة «'+n.target+'»';
 return (req.kind==='pastor-reply'?'بردّ الراعي ':'')+dest;
}
async function deliverPushRequest(req,destLabel){
 // الطلب محفوظ ومتزامن قبل الاستدعاء؛ الوسيط يتحقق منه في قاعدة البيانات
 const res=await attemptPushRequest(req);
 const label=destLabel||pushRequestDestLabel(req);
 if(res.ok){
  recordPushResult(true,'نجح الإرسال الفوري '+label+(res.via==='device-key'?' بمفتاح هذا الجهاز الاحتياطي':' عبر الوسيط الخادمي')+(res.recipients!==null&&res.recipients!==undefined?' (المستلمون: '+res.recipients+')':'')+(res.duplicate?' — كان مُرسلًا من قبل فلم يُكرَّر':'')+'.');
 }else{
  recordPushResult(false,'تعذّر الإرسال الفوري '+label+' الآن: '+(res.detail||res.reason||'')+' حُفظ داخل التطبيق، وطلب الإشعار الفوري منتظر وسيُعاد تلقائيًا عند المزامنة أو عودة الاتصال'+(res.notDeployed?' أو بعد نشر الوسيط الخادمي مرة واحدة على الخادم':'')+'. لا حاجة للصق أي مفتاح على جهازك.');
 }
 return res;
}
async function notifyPastorOfMemberAction(req){
 return attemptPushRequest(req);
}
let syncedPushProcessing=false;
async function processSyncedPushRequests(force){
 if(syncedPushProcessing||!me())return {sent:0,kept:0,attempted:0};
 const now=Date.now();
 const due=(db.pushRequests||[]).filter(req=>{
  if(!req||req.status==='sent')return false;
  const pastorKind=req.kind&&req.kind.startsWith('pastor-');
  if(pastorKind&&req.kind!=='pastor-test'&&!isPastor())return false;
  if(!pastorKind&&!isPastor()&&req.fromMemberId!==db.session.id)return false;
  if(!force&&req.nextAttemptAt&&new Date(req.nextAttemptAt).getTime()>now)return false;
  if(req.claimedAt&&now-new Date(req.claimedAt).getTime()<=120000&&req.claimedBy!==pushDeviceId())return false;
  return true;
 });
 if(!due.length)return {sent:0,kept:0,attempted:0};
 syncedPushProcessing=true;
 let sent=0,kept=0,lastText='';
 try{
  for(const req of due){
   const res=await attemptPushRequest(req);
   if(res.ok){
    sent++;
    lastText='نجح الإرسال الفوري المنتظر '+pushRequestDestLabel(req)+(res.recipients!==null&&res.recipients!==undefined?' (المستلمون: '+res.recipients+')':'')+'.';
   }else{
    kept++;
    lastText='ما زال الإرسال الفوري المنتظر '+pushRequestDestLabel(req)+' متعذرًا: '+(res.detail||res.reason||'')+' وسيُعاد تلقائيًا.';
   }
  }
 }finally{syncedPushProcessing=false}
 if(lastText)recordPushResult(sent>0&&kept===0,lastText+(kept?' بقي '+kept+' طلبًا منتظرًا.':''));
 return {sent:sent,kept:kept,attempted:due.length};
}
function pushRelayStatusText(){
 if(!pushRelayState)return 'الوسيط الخادمي: لم يُفحص بعد على هذا الجهاز؛ أول إرسال يفحصه.';
 const when=pushRelayState.at?' (آخر فحص: '+fmtDate(pushRelayState.at)+')':'';
 if(pushRelayState.state==='deployed')return 'الوسيط الخادمي منشور ويعمل ✓ المفتاح مضبوط مرة واحدة على الخادم، ولا حاجة لأي مفتاح على جهازك.'+when;
 if(pushRelayState.state==='not-deployed')return 'الوسيط الخادمي غير منشور بعد على Supabase، فالإشعارات الفورية منتظرة وستُرسل تلقائيًا بعد نشره مرة واحدة على الخادم. لا تلصق مفتاحًا على جهازك.'+when;
 if(pushRelayState.state==='not-configured')return 'الوسيط الخادمي منشور لكن سرّ مفتاح OneSignal غير مضبوط عنده بعد، فالإشعارات الفورية منتظرة وستُرسل تلقائيًا بعد ضبطه مرة واحدة على الخادم.'+when;
 if(pushRelayState.state==='outdated')return 'الوسيط الخادمي المنشور نسخة قديمة لا تعرف كل أنواع الإرسال بعد؛ يلزم تحديثه مرة واحدة على الخادم، والطلبات المنتظرة ستُرسل تلقائيًا بعده.'+when;
 return 'تعذّر فحص الوسيط الخادمي آخر مرة'+(pushRelayState.detail?': '+pushRelayState.detail:'')+' الطلبات المنتظرة تُعاد تلقائيًا.'+when;
}
function pushKeySetupHTML(suffix,compact){
 const pending=pendingPushCount();
 if(compact){
  const warn=pushRelayState&&pushRelayState.state==='not-configured';
  return `<p class="${warn?'err':'note'}">${esc(pushRelayStatusText())}${pending?' يوجد '+pending+' طلب إشعار فوري منتظر وسيُعاد تلقائيًا.':''}</p>`;
 }
 return `<div class="card"><h3>الإشعارات الفورية والوسيط الخادمي</h3>
 <p class="note">${esc(pushRelayStatusText())}</p>
 <p class="note">من قسم الإشعارات الإرسال للخدمات فقط، ولعضو محدد من قسم الأعضاء، وردّ العضو يصل الراعي فقط. نص الإشعار الفوري عام بلا محتوى حساس، والتفاصيل داخل التطبيق بعد الدخول.</p>
 ${pending?`<p class="err">يوجد ${pending} طلب إشعار فوري منتظر. يُعاد تلقائيًا عند المزامنة والفتح وعودة الاتصال.</p>`:''}
 <div class="row"><button class="primary" data-test-push="1" style="width:auto">اختبار الإشعارات</button>${pending?'<button class="small" data-retry-pending-push="1">إعادة إرسال المنتظر الآن</button>':''}</div>
 ${lastPushResult?`<p class="${lastPushResult.ok?'sub':'err'}">نتيجة آخر إرسال فوري (${fmtDate(lastPushResult.at)}): ${esc(lastPushResult.text)}</p>`:''}
 </div>`;
}
function pastorKeyWarningHTML(){
 if(!isPastor()||!pushRelayState)return '';
 if(!['not-deployed','not-configured','outdated'].includes(pushRelayState.state))return '';
 const pending=pendingPushCount();
 return `<div class="card keyWarning" role="alert"><b>⚠ الوسيط الخادمي للإشعارات الفورية غير جاهز بعد</b>
 <p class="note">${esc(pushRelayStatusText())}
 الإشعارات تُحفظ داخل التطبيق كالمعتاد${pending?'، ويوجد '+pending+' طلب إشعار فوري منتظر سيُرسل تلقائيًا بعد تجهيز الوسيط':''}. لا حاجة للصق أي مفتاح على جهازك.</p>
 <button class="primary" data-go-push-settings>عرض حالة الإشعارات الفورية من الإعدادات</button></div>`;
}
function pushKeyStatus(){return 'missing'} // لا مفتاح على الجهاز أبدًا
function pushDeniedStepsHTML(){
 return `<br><span class="pushSteps">لتفعيلها: افتح التطبيق في Chrome، اضغط النقاط الثلاث ⋮، ثم «الإعدادات»، ثم «إعدادات الموقع»، ثم «الإشعارات»، واختر هذا الموقع واسمح. وإن كان التطبيق مثبّتًا: إعدادات الهاتف ← التطبيقات ← «عند قدمي يسوع» ← الإشعارات وفعّلها. ثم ارجع واضغط إعادة التفعيل.</span>`;
}
function recordPushResult(ok,text){
 lastPushResult={ok:!!ok,text:text,at:nowISO()};
 try{localStorage.setItem(PUSH_RESULT_STORAGE,JSON.stringify(lastPushResult))}catch(e){}
 return lastPushResult;
}
function cleanPushKey(v){
 return String(v||'').trim().replace(/^["']|["']$/g,'').replace(/^(Key|Basic|Bearer)\s+/i,'').trim();
}
async function sendPushNotification(){
 return {ok:false,reason:'no-device-key',detail:'لا إرسال من الجهاز مباشرة؛ الإرسال عبر الوسيط الخادمي وحده.'};
}
function bindPushButtons(){
 ['enablePushBtn','enablePushBtn2'].forEach(id=>{
  const b=document.getElementById(id);
  if(b)b.onclick=()=>guard(id,b,()=>enablePush(b));
 });
 const d=document.getElementById('dismissPushBtn');
 if(d)d.onclick=()=>{try{localStorage.setItem(PUSH_DISMISS_KEY,'1')}catch(e){}render(true)};
 document.querySelectorAll('[data-retry-pending-push]').forEach(btn=>{
  btn.onclick=()=>guard('retryPendingPush',btn,async()=>{
   const legacy=await retryPendingPush(false);
   const synced=await processSyncedPushRequests(true);
   const sent=legacy.sent+synced.sent,kept=pendingPushCount();
   toast(sent?'أُرسل '+sent+' إشعار فوري منتظر ✓'+(kept?' بقي '+kept+' منتظرًا.':''):(kept?'ما زال '+kept+' طلب إشعار فوري منتظرًا؛ '+pushRelayStatusText():'لا طلبات إشعار فوري منتظرة.'),sent&&!kept?'ok':'warn');
   render(true);
  });
 });
 document.querySelectorAll('[data-test-push]').forEach(testPush=>{
  testPush.onclick=()=>guard('testPush',testPush,async()=>{
   const m=me();if(!m)return;
   toast('جارٍ التأكد من ربط إشعارات هذا الجهاز برقم تعريفك ثم إرسال التجريبي…');
   const linked=await ensurePushLinkedHere();
   if(!linked.ok){recordPushResult(false,'تعذّر الإرسال الفوري التجريبي إليك الآن: '+linked.detail);toast(lastPushResult.text,'warn');render(true);return}
   const testReq=queuePushRequest('pastor-test',{sourceId:uid(),text:'اختبار الإشعارات'});
   persist();await save();
   const res=await deliverPushRequest(testReq,'التجريبي إليك');
   toast(lastPushResult.text,res.ok?'ok':'warn');render(true);
  });
 });
}

/* ---------- سجل المؤسس والكنائس عبر الوسيط ----------
   السجل للمؤسس فقط، ومدخلات الكنائس فيه بيانات وصفية بلا رمز راعٍ ولا
   تجزئته (تجزئة الراعي في صف كنيسته وحده). قبل الدخول لا تُقرأ بيانات أي
   كنيسة؛ اسم الكنيسة على رابطها الخاص يأتي من meta وصفية غير حساسة. */
function normalizeRegistry(r){
 const out=(r&&typeof r==='object')?r:{};
 if(!out.founder||typeof out.founder!=='object')out.founder=null;
 if(!Array.isArray(out.churches))out.churches=[];
 out.churches=out.churches.filter(c=>c&&c.id&&c.code).map(c=>Object.assign({country:'',city:'',churchName:'',pastorName:'',churchCode:'',linkSlug:'',active:true,createdAt:null,_u:null},c));
 const usedSlugs=new Set();
 out.churches.forEach(c=>{let slug=normalizeChurchSlug(c.linkSlug||c.churchCode||c.id);if(!validChurchSlug(slug)||usedSlugs.has(slug))slug=normalizeChurchSlug((c.churchCode||c.id)+'-'+c.id);c.linkSlug=slug;usedSlugs.add(slug)});
 if(!Array.isArray(out.deletedChurches))out.deletedChurches=[];
 return out;
}
async function loadRegistry(){
 if(!authSession||authSession.account.role!=='founder')
  return {ok:false,reason:'need_login',detail:'جلسة المؤسس غير مفتوحة.'};
 const res=await gateway({action:'registry-read'});
 if(!res.ok)return res;
 registry=normalizeRegistry(res.data);
 founderExists=true;
 loadFounderContact(); // لرسالة دعوة الراعي، بالذاكرة فقط
 return {ok:true,data:registry};
}
async function saveRegistry(){
 if(!registry||!authSession)return false;
 if(hasPlainPinClient(registry))return false;
 const res=await gateway({action:'registry-write',data:registry});
 if(res.ok&&res.data)registry=normalizeRegistry(res.data);
 return res.ok;
}
function setChurchContext(meta){
 linkChurch=meta;linkChurchSlug=churchSlug(meta);linkChurchState='found';
 churchCtx={churchId:meta.id,churchCode:meta.churchCode||'',linkSlug:linkChurchSlug,churchName:meta.churchName,city:meta.city,country:meta.country,pastorName:meta.pastorName};
 try{localStorage.setItem(CTX_KEY,JSON.stringify(churchCtx))}catch(e){}
 try{history.replaceState(null,'',churchLink(meta))}catch(e){}
 applyChurchIdentity(meta);
 ROW_ID='ajf-church-'+meta.id;
}
async function openChurch(meta,cred,role){
 setChurchContext(meta);
 const res=await gateway({action:'read'});
 if(!res.ok)return res;
 await migrateDbPins(res.data);
 db=normalize(res.data);
 const now=nowISO();
 db.settings=Object.assign({},db.settings,{churchName:meta.churchName,country:meta.country,city:meta.city,churchCode:meta.churchCode||db.settings.churchCode||'',churchId:meta.id,_u:now});
 let member=null;
 if(role==='pastor'){
  if(db.pastor)db.pastor.name=meta.pastorName;
 }else{
  member=db.members.find(x=>String(x.code)===String(cred.code))||null;
  if(!member)return {ok:false,reason:'bad-credentials',detail:'رقم التعريف أو الرمز غير صحيح في هذه الكنيسة.'};
 }
 sessionCred={code:String(cred.code),role:role};saveAuthSession();
 db.session=role==='pastor'?{type:'pastor'}:{type:'member',id:member.id};
 persist();
 return {ok:true,member:member};
}
// عند انقطاع الاتصال: الجلسة المحفوظة وبيانات هذا الجهاز فقط، بلا رمز دخول.
async function tryOfflineLocalLogin(meta,code,pin,role){
 if(!authSession||!authSession.account||String(authSession.account.code)!==String(code))return false;
 if(!db||!db.settings||String(db.settings.churchId||'')!==String(meta.id))return false;
 let member=null;
 if(role==='pastor'){
  if(!db.pastor||String(db.pastor.code)!==String(code))return false;
 }else{
  member=db.members.find(x=>String(x.code)===String(code))||null;
  if(!member)return false;
 }
 setChurchContext(meta);
 sessionCred={code:String(code),role:role};
 db.session=role==='pastor'?{type:'pastor'}:{type:'member',id:member.id};
 persist();
 return true;
}
function closeChurch(){
 // الخروج أو فشل الدخول لا يحوّل رابط الكنيسة الخاص إلى الرابط العام
 if(!linkChurch&&churchCtx&&churchCtx.churchName)linkChurch={id:churchCtx.churchId,churchCode:churchCtx.churchCode,linkSlug:churchCtx.linkSlug,churchName:churchCtx.churchName,city:churchCtx.city,country:churchCtx.country,pastorName:churchCtx.pastorName,active:true};
 if(linkChurch){linkChurchSlug=churchSlug(linkChurch);linkChurchState='found';applyChurchIdentity(linkChurch)}
 churchCtx=null;ROW_ID=null;sessionCred=null;clearAuthSession();pendingMemberInvite=null;founderContactPhone='';founderContactState='idle';
 try{localStorage.removeItem(CTX_KEY)}catch(e){}
 db=seed();db.session=null;persist();
}
function handleSessionForbidden(){
 // تغيّر الرمز أو أُوقف الحساب: تُغلق الجلسة وتُطلب إعادة الدخول بالرمز الحالي
 sessionCred=null;dirty=false;
 closeChurch();authGate=null;stack=[{screen:'home'}];render();
 toast('انتهت الجلسة أو أُوقفت الكنيسة. ادخل مجددًا برقم تعريفك ورمزك.','err');
}
/* ---------- المزامنة والدمج ---------- */
async function pullRemote(){
 if(!ROW_ID||!sessionCred)return {ok:false,data:null,reason:'no-session'};
 const res=await gateway({action:'read'});
 if(!res.ok)return {ok:false,data:null,reason:res.reason,detail:res.detail};
  const migrated=await migrateDbPins(res.data);
 return {ok:true,data:normalize(res.data),migrated:migrated};
}
function laterISO(a,b){if(!a)return b||null;if(!b)return a;return new Date(a)>new Date(b)?a:b}
function earlierISO(a,b){if(!a)return b||null;if(!b)return a;return new Date(a)<new Date(b)?a:b}
function mergeTombstones(a,b){
 const map={};
 (a||[]).concat(b||[]).forEach(t=>{if(t&&t.id&&(!map[t.id]||new Date(t.at)>new Date(map[t.id].at)))map[t.id]=t});
 return Object.values(map);
}
// تصفية محلية مطابقة لتصفية الخادم: بيانات عضو كاملة قديمة على الجهاز
// (من نسخة سابقة) لا تبقى ظاهرة ولا محفوظة بعد أول مزامنة/دخول.
function pruneMemberDb(){
 if(!sessionCred||sessionCred.role!=='member'||!db)return;
 const me=db.members.find(x=>String(x.code)===String(sessionCred.code));
 if(!me)return;
 const myServices=new Set(me.services||[]);
 db.pastor=db.pastor?{name:db.pastor.name||'',role:'pastor'}:null;
 db.members=db.members.filter(x=>x===me||(x.services||[]).some(sv=>myServices.has(sv)))
  .map(x=>x===me?x:{id:x.id,name:x.name,role:'member',services:x.services||[],joinedAt:x.joinedAt||null});
 db.notifications=(db.notifications||[])
  .filter(n=>n.targetPersonId?String(n.targetPersonId)===String(me.id):(n.target==='الكل'||myServices.has(n.target)))
  .map(n=>Object.assign({},n,{replies:(n.replies||[]).filter(r=>String(r.memberId)===String(me.id)||r.memberId==='pastor')}));
 const months=(db.schedule&&db.schedule.months)||{};
 Object.keys(months).forEach(mk=>{
  months[mk]=(months[mk]||[]).map(row=>{
   const assignments={},responses={};
   Object.keys(row.assignments||{}).forEach(role=>{
    const pid=row.assignments[role];
    const mine=String(pid)===String(me.id);
    assignments[role]=(mine||myServices.has(roleServiceName(role)))?pid:'';
    if(mine&&row.responses&&row.responses[role])responses[role]=row.responses[role];
   });
   return Object.assign({},row,{assignments:assignments,responses:responses});
  });
 });
 db.deletedServices=[];db.deletedMembers=[];db.deletedNotifs=[];
 db.deletedGallery=[];db.pushRequests=[];db.deletedPushRequests=[];
 // deletedReplies تبقى: شواهد حذف ردوده هو تصل الخادم في الدمج
}
function mergeInto(remote){
 // دمج البيانات البعيدة مع المحلية دون فقدان: اتحاد الكيانات، والأحدث (_u) يغلب، والحذف بشواهد.
 if(!remote)return;
 const session=db.session;
 const local=db;
 const out=normalize(remote);
 // الراعي: الأحدث تعديلًا يغلب، والحضور الأحدث يُحفظ
 if(local.pastor&&out.pastor){
  const winner=(new Date(local.pastor._u||0)>new Date(out.pastor._u||0))?local.pastor:out.pastor;
  const presW=(new Date(local.pastor.presenceAt||0)>new Date(out.pastor.presenceAt||0))?local.pastor:out.pastor;
  out.pastor=Object.assign({},winner,{lastSeen:presW.lastSeen,presenceAt:presW.presenceAt||null,lastLogin:laterISO(local.pastor.lastLogin,out.pastor.lastLogin),notifSeenAt:laterISO(local.pastor.notifSeenAt,out.pastor.notifSeenAt)});
 }else if(local.pastor&&!out.pastor){out.pastor=local.pastor}
 // الخدمات: اتحاد بالمعرّف، الأحدث يغلب، والحذف بشواهد
 const svcMap={};
 (out.services||[]).forEach(x=>svcMap[x.id]=x);
 (local.services||[]).forEach(x=>{
  const r=svcMap[x.id];
  if(!r||new Date(x._u||0)>new Date(r._u||0))svcMap[x.id]=x;
 });
 out.deletedServices=mergeTombstones(out.deletedServices,local.deletedServices);
 out.services=Object.values(svcMap).filter(x=>{
  const tomb=out.deletedServices.find(t=>t.id===x.id);
  return !tomb||new Date(x._u||0)>new Date(tomb.at);
 });
 // الإعدادات: الأحدث يغلب
 if(local.settings&&(!out.settings||new Date(local.settings._u||0)>new Date(out.settings._u||0)))out.settings=local.settings;
 // الأعضاء: اتحاد برقم العضو
 const memberMap={};
 out.members.forEach(x=>memberMap[x.id]=x);
 local.members.forEach(x=>{
  const r=memberMap[x.id];
  if(!r){memberMap[x.id]=x;return}
  const winner=(new Date(x._u||0)>new Date(r._u||0))?x:r;
  const presWinner=(new Date(x.presenceAt||0)>new Date(r.presenceAt||0))?x:r;
  memberMap[x.id]=Object.assign({},winner,{
   lastSeen:presWinner.lastSeen,presenceAt:presWinner.presenceAt||null,lastLogin:laterISO(x.lastLogin,r.lastLogin),
   joinedAt:earlierISO(x.joinedAt,r.joinedAt),notifSeenAt:laterISO(x.notifSeenAt,r.notifSeenAt)});
 });
 out.deletedMembers=mergeTombstones(out.deletedMembers,local.deletedMembers);
 out.members=Object.values(memberMap).filter(x=>{
  const tomb=out.deletedMembers.find(t=>t.id===x.id);
  return !tomb||new Date(x._u||0)>new Date(tomb.at);
 });
 // الإشعارات وردودها: اتحاد
 const notifMap={};
 out.notifications.forEach(n=>notifMap[n.id]=n);
 local.notifications.forEach(n=>{
  const r=notifMap[n.id];
  if(!r){notifMap[n.id]=n;return}
  const winner=(new Date(n._u||n.at||0)>new Date(r._u||r.at||0))?n:r;
  const replyMap={};
  (r.replies||[]).concat(n.replies||[]).forEach(rp=>{
   const ex=replyMap[rp.id];
   if(!ex||new Date(rp._u||rp.at||0)>new Date(ex._u||ex.at||0))replyMap[rp.id]=rp;
  });
  winner.replies=Object.values(replyMap).sort((a,b)=>new Date(a.at)-new Date(b.at));
  notifMap[n.id]=winner;
 });
 out.deletedNotifs=mergeTombstones(out.deletedNotifs,local.deletedNotifs);
 out.deletedReplies=mergeTombstones(out.deletedReplies,local.deletedReplies);
 Object.values(notifMap).forEach(n=>{
  n.replies=(n.replies||[]).filter(rp=>{
   const tomb=out.deletedReplies.find(t=>t.id===rp.id);
   return !tomb||new Date(rp._u||rp.at||0)>new Date(tomb.at);
  });
 });
 out.notifications=Object.values(notifMap)
  .filter(n=>{const tomb=out.deletedNotifs.find(t=>t.id===n.id);return !tomb||new Date(n.at||0)>new Date(tomb.at)})
  .sort((a,b)=>new Date(a.at||0)-new Date(b.at||0));
 // طلبات إشعار الراعي بردّ العضو: اتحاد بالمعرّف، والأحدث يغلب، والحذف بشواهد
 const pushReqMap={};
 (out.pushRequests||[]).forEach(x=>pushReqMap[x.id]=x);
 (local.pushRequests||[]).forEach(x=>{
  const r=pushReqMap[x.id];
  if(!r||new Date(x._u||x.at||0)>new Date(r._u||r.at||0))pushReqMap[x.id]=x;
 });
 out.deletedPushRequests=mergeTombstones(out.deletedPushRequests,local.deletedPushRequests);
 out.pushRequests=Object.values(pushReqMap).filter(x=>{
  const tomb=out.deletedPushRequests.find(t=>t.id===x.id);
  return !tomb||new Date(x._u||x.at||0)>new Date(tomb.at);
 });
 out.pushRequests=trimPushRequests(out.pushRequests);
 // صور وجداول: اتحاد بالمعرّف، الأحدث يغلب، والحذف بشواهد
 const galleryMap={};
 (out.gallery||[]).forEach(g=>galleryMap[g.id]=g);
 (local.gallery||[]).forEach(g=>{
  const r=galleryMap[g.id];
  if(!r||new Date(g._u||g.at||0)>new Date(r._u||r.at||0))galleryMap[g.id]=g;
 });
 out.deletedGallery=mergeTombstones(out.deletedGallery,local.deletedGallery);
 out.gallery=Object.values(galleryMap)
  .filter(g=>{const tomb=out.deletedGallery.find(t=>t.id===g.id);return !tomb||new Date(g._u||g.at||0)>new Date(tomb.at)})
  .sort((a,b)=>new Date(b.at||0)-new Date(a.at||0));
 // المناسبات: كل الشهور محفوظة، ولكل أحد الأحدث يغلب والردود تُدمج
 const localSched=local.schedule||{months:{}};
 const months={};
 const allMonths=new Set(Object.keys(out.schedule.months).concat(Object.keys(localSched.months||{})));
 allMonths.forEach(mk=>{
  const rRows={};(out.schedule.months[mk]||[]).forEach(r=>rRows[r.date]=r);
  const lRows={};((localSched.months||{})[mk]||[]).forEach(r=>lRows[r.date]=r);
  months[mk]=sundays(mk).map(date=>{
   const r=rRows[date],l=lRows[date];
   if(!r)return l;if(!l)return r;
   const winner=(new Date(l._u||0)>new Date(r._u||0))?l:r;
   const responses={};
   ROLES.forEach(role=>{
    const cand=[r.responses&&r.responses[role],l.responses&&l.responses[role]]
     .filter(resp=>resp&&resp.memberId===winner.assignments[role]);
    if(cand.length)responses[role]=cand.sort((a,b)=>new Date(b.at)-new Date(a.at))[0];
   });
   return {date:date,assignments:Object.assign({},winner.assignments),responses:responses,_u:laterISO(r._u,l._u)};
  });
 });
 const schedWinner=(new Date(localSched._u||0)>new Date(out.schedule._u||0))?localSched:out.schedule;
 out.schedule={month:schedWinner.month,months:months,_u:laterISO(out.schedule._u,localSched._u)};
 out._rev=Math.max(out._rev||0,local._rev||0);
 out.session=session;
 db=normalize(out);db.session=session;
 pruneMemberDb();
 persist();
}
let pushPending=false,dirty=false,retryDelay=3000;
async function pushRemote(skipPull,credOverride){
 const cred=credOverride||sessionCred;
 if(!ROW_ID||!cred)return false;
 if(pushPending){dirty=true;return false}
 pushPending=true;
 try{
  if(!skipPull){
   const pulled=await pullRemote();
   if(!pulled.ok){
    if(['bad-credentials','church-inactive','founder-isolated','need_login','session_expired'].includes(pulled.reason)){pushPending=false;handleSessionForbidden();return false}
    throw new Error('pull failed');
   }
   if(pulled.data)mergeInto(pulled.data);
  }
  await migrateDbPins(db); // لا كتابة فيها رمز واضح أبدًا
  const data=stripPlainPins(JSON.parse(JSON.stringify(db)));delete data.session;
  const res=await gateway({action:'write',data:data});
  if(!res.ok){
   if(['bad-credentials','church-inactive','founder-isolated','need_login','session_expired'].includes(res.reason)){pushPending=false;handleSessionForbidden();return false}
   throw new Error('push '+(res.reason||res.status));
  }
  dirty=false;retryDelay=3000;persist();return true;
 }catch(e){dirty=true;return false}
 finally{
  pushPending=false;
  if(dirty&&sessionCred){const d=retryDelay;retryDelay=Math.min(retryDelay*2,30000);setTimeout(()=>{if(dirty&&sessionCred)pushRemote()},d)}
 }
}
function save(skipPull,credOverride){db._rev=(db._rev||0)+1;dirty=true;persist();return pushRemote(skipPull,credOverride)}
async function syncFromRemote(){
 if(!ROW_ID||!sessionCred||pushPending)return {ok:false};
 const pulled=await pullRemote();
 if(!pulled.ok){
  if(['bad-credentials','church-inactive','founder-isolated','need_login','session_expired'].includes(pulled.reason))handleSessionForbidden();
  return pulled;
 }
 if(pulled.data)mergeInto(pulled.data);
 if(pulled.migrated)dirty=true; // إعادة كتابة مجزّأة لحذف الرمز الواضح من الخادم
 if(dirty&&!pushPending)pushRemote();
 // لا نعيد الرسم أثناء فتح قائمة منسدلة حتى لا تنغلق بوجه المستخدم
 const ae=document.activeElement;
 const fileEl=document.getElementById('galleryFile');
 const fileChosen=!!(fileEl&&fileEl.files&&fileEl.files.length);
 if(!(ae&&ae.tagName==='SELECT')&&!fileChosen)render(true);
 processSyncedPushRequests().then(r=>{if(r&&r.sent)render(true)});
 return pulled;
}
/* ---------- واجهة مساعدة ---------- */
function hideToast(){const t=document.getElementById('toast');if(t){clearTimeout(t._h);t.className='toast'}}
function toast(text,type){
 let t=document.getElementById('toast');
 if(!t){t=document.createElement('div');t.id='toast';t.setAttribute('role','status');t.setAttribute('aria-live','polite');document.body.appendChild(t)}
 t.textContent=text;t.className='toast show '+(type||'ok');
 clearTimeout(t._h);t._h=setTimeout(()=>{t.className='toast'},3500);
}
function setBusy(btn,busy,label){
 if(!btn)return;
 if(busy){if(!btn.dataset.label)btn.dataset.label=btn.textContent;btn.disabled=true;btn.textContent=label||'جارٍ الحفظ…'}
 else{btn.disabled=false;if(btn.dataset.label){btn.textContent=btn.dataset.label;delete btn.dataset.label}}
}
async function saveAndReport(btn,okText){
 setBusy(btn,true);
 const ok=await save();
 setBusy(btn,false);
 toast(ok?okText:'حُفظ على الجهاز، وستتم المزامنة عند عودة الاتصال.',ok?'ok':'warn');
 return ok;
}
async function guard(key,btn,fn){
 if(busyActions.has(key))return;
 busyActions.add(key);setBusy(btn,true);
 try{await fn()}finally{busyActions.delete(key);setBusy(btn,false)}
}
function me(){
 if(!db.session||!sessionCred)return null;
 if(db.session.type==='pastor'){
  if(sessionCred.role!=='pastor')return null;
  if(db.pastor&&String(db.pastor.code)===String(sessionCred.code))return db.pastor;
  const co=db.members.find(x=>String(x.code)===String(sessionCred.code)&&(x.isPastor||x.title==='راعٍ'));
  return co||null;
 }
 const m=db.members.find(x=>x.id===db.session.id);
 if(!m||sessionCred.role!=='member'||String(m.code)!==String(sessionCred.code))return null;
 return m;
}
function isPastor(){return !!(db.session&&db.session.type==='pastor'&&me())}
// خصوصية الخدمات: الراعي يرى الكل، والعضو يرى شركاءه فقط في الخدمات التي يخدم فيها
function canSeeService(name){
 if(isPastor())return true;
 const m=me();return !!(m&&m.services.includes(name));
}
function roleServiceName(role){
 const map=(db.settings&&db.settings.roleServices)||{};
 return map[role]||ROLE_SERVICE[role]||role;
}
function visibleServiceMembers(name){
 return canSeeService(name)?db.members.filter(x=>x.services.includes(name)):[];
}
function nav(screen,params){hideToast();stack.push(Object.assign({screen:screen},params||{}));render()}
function back(){hideToast();if(stack.length>1)stack.pop();render()}
function goTab(screen){
 hideToast();
 stack=[{screen:screen}];
 syncFromRemote(); // أحدث بيانات عند فتح كل قسم، لا انتظار الدورة
 if(screen==='notifications')markNotifsSeen();
 if(screen==='contact')loadFounderContact();
 render();
}
function fmtDate(iso){
 if(!iso)return '—';
 const d=new Date(iso);if(isNaN(d))return '—';
 try{return d.toLocaleString('ar',{dateStyle:'medium',timeStyle:'short'})}catch(e){return iso}
}
function isOnline(x){
 const t=x&&(x.lastSeen||x.lastLogin);if(!t)return false;
 const diff=Date.now()-new Date(t).getTime();
 return diff<60000&&diff>-60000;
}
function agoText(iso){
 if(!iso)return 'لم يظهر بعد';
 const sec=Math.max(0,Math.floor((Date.now()-new Date(iso).getTime())/1000));
 if(sec<60)return 'الآن';
 const min=Math.floor(sec/60);
 if(min<60)return 'منذ '+(min===1?'دقيقة':min===2?'دقيقتين':min<=10?min+' دقائق':min+' دقيقة');
 const hr=Math.floor(min/60);
 if(hr<24)return 'منذ '+(hr===1?'ساعة':hr===2?'ساعتين':hr<=10?hr+' ساعات':hr+' ساعة');
 const day=Math.floor(hr/24);
 return 'منذ '+(day===1?'يوم':day===2?'يومين':day<=10?day+' أيام':day+' يومًا');
}
function membersCountText(n){
 if(n===0)return 'لا أعضاء';
 if(n===1)return 'عضو واحد';
 if(n===2)return 'عضوان';
 if(n<=10)return n+' أعضاء';
 return n+' عضوًا';
}
function presenceHTML(x){
 if(isOnline(x))return '<span class="presence online"><span class="dot"></span>متصل الآن</span>';
 const t=x.lastSeen||x.lastLogin;
 return '<span class="presence offline"><span class="dot"></span>'+(t?'آخر ظهور '+agoText(t):'لم يدخل بعد')+'</span>';
}
function onlineCount(){return db.members.filter(isOnline).length}
function logoHTML(size,cls){return `<img class="churchLogo ${cls||''}" src="icon.svg" width="${size}" height="${size}" alt="صليب">`}
function authHeaderHTML(){return `<div class="brand authBrand">${logoHTML(84,'authLogo')}<div><div class="title">عند قدمي يسوع</div><div class="sub">للكنائس</div><div class="versionStamp">${versionStamp()}</div></div></div>`}
function monthRows(month){
 if(!db.schedule.months[month])db.schedule.months[month]=sundays(month).map(date=>({date:date,assignments:Object.fromEntries(ROLES.map(r=>[r,''])),responses:{},_u:null}));
 return db.schedule.months[month];
}
function shownMonth(){return validMonth(viewMonth)?viewMonth:db.schedule.month}
function dateLabel(iso){
 const[y,m,d]=iso.split('-').map(Number);
 return 'الأحد '+d+' '+MONTHS_AR[m-1]+' '+y;
}
function monthLabel(month){const[y,m]=month.split('-').map(Number);return MONTHS_AR[m-1]+' '+y}
function memberName(id){const m=db.members.find(x=>x.id===id);return m?m.name:''}
function myNotifications(){
 const m=me();if(!m)return[];
 if(isPastor())return db.notifications;
 return db.notifications.filter(n=>n.targetPersonId? n.targetPersonId===db.session.id : (n.target==='الكل'||m.services.includes(n.target)));
}
function unseenCount(){
 const m=me();if(!m)return 0;
 const seen=m.notifSeenAt?new Date(m.notifSeenAt).getTime():0;
 if(isPastor()){
  return db.notifications.reduce((sum,n)=>sum+(n.replies||[]).filter(r=>r.memberId!=='pastor'&&new Date(r.at).getTime()>seen).length,0);
 }
 return myNotifications().filter(n=>new Date(n.at).getTime()>seen).length;
}
function markNotifsSeen(){
 const m=me();if(!m)return;
 m.notifSeenAt=nowISO();persist();
 // حفظ هادئ دون رسائل؛ الدمج قبل الدفع يحمي من فقدان تعديلات الغير
 save();
}
function dutyResponsesOf(memberId){
 const out=[];if(!memberId)return out;
 Object.keys(db.schedule.months).sort().forEach(mk=>{
  (db.schedule.months[mk]||[]).forEach(r=>{
   ROLES.forEach(role=>{
    if(r.assignments[role]===memberId)out.push({date:r.date,role:role,resp:r.responses?r.responses[role]:null});
   });
  });
 });
 return out;
}
function respBadge(resp){
 if(!resp)return '<span class="badge gray">لم يرد بعد</span>';
 if(resp.status==='confirmed')return '<span class="badge green">أكّد الحضور ✓</span>';
 return '<span class="badge red">اعتذر'+(resp.reason?' — '+esc(resp.reason):'')+'</span>';
}
/* ---------- الرسم ---------- */
function captureInputs(){
 const vals={};
 document.querySelectorAll('#app input[id],#app select[id],#app textarea[id]').forEach(el=>{if(el.type!=='file')vals[el.id]=el.value});
 document.querySelectorAll('#app input.mSvc').forEach(el=>{vals['svc:'+el.value]=el.checked});
 document.querySelectorAll('#app input[type=radio][name]:checked').forEach(el=>{vals['radio:'+el.name]=el.value});
 if(vals.pCode&&!vals.loginCode)vals.loginCode=vals.pCode;
 const ae=document.activeElement;
 const focus=(ae&&ae.id&&document.getElementById('app').contains(ae))
  ?{id:ae.id,start:typeof ae.selectionStart==='number'?ae.selectionStart:null,end:typeof ae.selectionEnd==='number'?ae.selectionEnd:null}:null;
 return {vals:vals,focus:focus};
}
function restoreInputs(saved){
 if(!saved)return;
 const vals=saved.vals;
 document.querySelectorAll('#app input[id],#app select[id],#app textarea[id]').forEach(el=>{
  if(el.type!=='file'&&vals[el.id]!==undefined&&vals[el.id]!==''){try{el.value=vals[el.id]}catch(e){}}
 });
 document.querySelectorAll('#app input.mSvc').forEach(el=>{if(vals['svc:'+el.value]!==undefined)el.checked=vals['svc:'+el.value]});
 document.querySelectorAll('#app input[type=radio][name]').forEach(el=>{if(vals['radio:'+el.name]!==undefined)el.checked=el.value===vals['radio:'+el.name]});
 if(saved.focus){
  const el=document.getElementById(saved.focus.id);
  if(el&&document.activeElement!==el){
   el.focus({preventScroll:true});
   if(saved.focus.start!==null&&el.setSelectionRange){try{el.setSelectionRange(saved.focus.start,saved.focus.end)}catch(e){}}
  }
 }
}
function render(preserve){
 const savedInputs=preserve?captureInputs():null;
 const app=document.getElementById('app');const top=document.getElementById('topbar');const navEl=document.getElementById('bottomnav');
 const m=me();
 if(mustSetPinInfo){
  top.innerHTML='';navEl.innerHTML='';
  app.innerHTML=mustSetPinHTML()+versionFooterHTML();
  bindMustSetPin();restoreInputs(savedInputs);return;
 }
 if(founderSession&&founderCred&&!m){
  top.innerHTML=`<div class="brand">${logoHTML(76,'headerLogo')}<div><div class="title">عند قدمي يسوع</div><div class="sub">المؤسس: الأخ ${FOUNDER_NAME}</div><div class="versionStamp">${versionStamp()}</div></div></div>`;
  navEl.innerHTML='';
  app.innerHTML=appUpdatePanelHTML()+founderHTML()+versionFooterHTML();
  bindFounder();bindAppUpdate();restoreInputs(savedInputs);return;
 }
 if(!m){
  if(db.session){db.session=null;persist()}
  top.innerHTML='';navEl.innerHTML='';
  app.innerHTML=(setupLinkToken?setupLinkHTML():founderExists===false&&!linkChurch?setupHTML():loginHTML('auto'))+appUpdatePanelHTML()+versionFooterHTML();
  bindAuth();bindAppUpdate();restoreInputs(savedInputs);return;
 }
 const cur=stack[stack.length-1];
 top.innerHTML=`<div class="brand">${logoHTML(76,'headerLogo')}<div><div class="title">عند قدمي يسوع</div><div class="sub">${esc(churchName())}${churchPlace()?' — '+esc(churchPlace()):''}</div><div class="versionStamp">${versionStamp()}</div></div></div><div class="who"><div>${esc(m.name)}</div><span class="badge">${isPastor()?'الراعي':'عضو'}</span></div>`;
 const tabs=[['home','الخدمات'],['schedule','المناسبات'],['notifications','الإشعارات'],['gallery','صور وجداول'],['search','بحث']];
 if(isPastor())tabs.push(['members','الأعضاء'],['joined','المنضمون'],['contact','تواصل معنا']);
 tabs.push(['settings','الإعدادات']);
 const unseen=unseenCount();
 navEl.innerHTML=tabs.map(t=>`<button class="tab ${cur.screen===t[0]||(t[0]==='home'&&cur.screen==='service')||(t[0]==='members'&&cur.screen==='memberForm')?'active':''}" data-tab="${t[0]}">${t[1]}${t[0]==='notifications'&&unseen?' <span class="tabBadge">'+unseen+'</span>':''}</button>`).join('');
 navEl.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>goTab(b.dataset.tab));
 let html='';
 if(cur.screen==='home')html=homeHTML();
 else if(cur.screen==='service')html=serviceHTML(cur.name);
 else if(cur.screen==='schedule')html=scheduleHTML();
 else if(cur.screen==='notifications')html=notificationsHTML();
 else if(cur.screen==='gallery')html=galleryHTML();
 else if(cur.screen==='members')html=isPastor()?membersHTML():homeHTML();
 else if(cur.screen==='memberForm')html=isPastor()?memberFormHTML(cur.id):homeHTML();
 else if(cur.screen==='joined')html=isPastor()?joinedHTML():homeHTML();
 else if(cur.screen==='contact')html=isPastor()?contactHTML():homeHTML();
 else if(cur.screen==='search')html=searchHTML();
 else if(cur.screen==='settings')html=settingsHTML();
 else html=homeHTML();
 app.innerHTML=pushBannerHTML()+html+(stack.length>1?`<div class="bottomBack"><button class="back" id="backBtnBottom">→ رجوع</button></div>`:'')+versionFooterHTML();bind(cur);bindPushButtons();bindAppUpdate();restoreInputs(savedInputs);
}
function backBtn(){return stack.length>1?`<button class="back" id="backBtn">→ رجوع</button>`:''}
let searchQuery='';
function searchHTML(){
 const m=me();const myServices=isPastor()?null:(m?m.services:[]);
 const visibleIds=new Set(myNotifications().map(n=>n.id));
 const r=AjfCore.searchAll(db,searchQuery,{myServices:myServices,visibleNotification:n=>visibleIds.has(n.id)});
 const total=AjfCore.countResults(r);
 return `${backBtn()}<h2>بحث</h2><div class="card"><label>ابحث بالاسم أو الخدمة أو نص إشعار أو عنوان صورة<input id="globalSearchInput" placeholder="اكتب كلمة البحث…" autocomplete="off" value="${esc(searchQuery)}"></label>
 <p class="note">${searchQuery?(total?'وجدنا '+total+' نتيجة.':'لا نتائج مطابقة.'):'شاشة بحث مستقلة؛ النتائج ضمن صلاحيتك فقط.'}</p></div>
 ${r.members.length?`<h3>أعضاء</h3>${r.members.map(x=>`<div class="card row"><b>${esc(x.name)}</b><span class="sub">${x.services.length?x.services.map(esc).join('، '):'—'}</span></div>`).join('')}`:''}
 ${r.services.length?`<h3>خدمات</h3>${r.services.map(x=>`<div class="card"><button class="svcOpen" data-service="${esc(x.name)}"><b>${esc(x.name)}</b></button></div>`).join('')}`:''}
 ${r.notifications.length?`<h3>إشعارات</h3>${r.notifications.map(n=>`<div class="card"><span class="badge gold">${esc(notifTargetLabel(n))}</span><p>${esc(n.text)}</p></div>`).join('')}`:''}
 ${r.gallery.length?`<h3>صور وجداول</h3>${r.gallery.map(g=>`<div class="card"><b>${esc(g.title)}</b><div class="sub">${fmtDate(g.at)}</div></div>`).join('')}`:''}`;
}
/* بيان حماية ظاهر للرعاة والمستخدمين في بوابة الدخول وشاشاته، بصياغة صادقة بلا مبالغة */
function securityStatementHTML(){return '<div class="card securityStatement" role="note"><b>🔒 محمي بموجب شفرة ورموز</b><p class="note">لا يدخل راعٍ إلا برمز مؤقت حرفي من المؤسس صموئيل سمعان، ولا يدخل عضو إلا برمز مؤقت من راعي كنيسته، يدخل به مرة واحدة ثم يعيّن رمزه الشخصي بنفسه فيموت المؤقت ولا يعمل ثانية. الرموز محفوظة مجزّأة على الخادم لا نصًا واضحًا ولا على جهازك، وبيانات كل كنيسة منفصلة عن غيرها ومغلقة حتى على المؤسس بعد تسليمها، ولا تُقرأ ولا تُكتب إلا بجلسة صحيحة عبر وسيط الحماية، والتنزيل محمي بعد الدخول. الراعي يصدر الرمز المؤقت لأعضاء كنيسته فقط باسمها ورابطها، ولا يمرّر التطبيق لكنيسة أخرى. حافظ على رمزك ولا تشاركه مع أحد.</p></div>'}
function fmtExpiry(iso){try{return new Date(iso).toLocaleString('ar',{dateStyle:'full',timeStyle:'short'})}catch(e){return iso||''}}
function mustSetPinHTML(){
 const info=mustSetPinInfo||{};const acc=info.account||{};
 return `<div class="auth">${authHeaderHTML()}
 <h2>عيّن رمزك الشخصي بنفسك</h2>
 <p class="note">أهلًا ${esc(acc.displayName||'')}. دخلت بالرمز المؤقت من المؤسس، وقبل أي بيانات يجب أن تعيّن رمزك الشخصي بنفسك الآن. بعد الحفظ يموت الرمز المؤقت ولن يعمل ثانية، وتدخل من الآن برقم تعريفك ${esc(acc.code||'')} ورمزك الشخصي فقط.</p>
 <label>رمزك الشخصي الجديد (8 خانات على الأقل)<input id="mustPin" type="password" maxlength="64" autocomplete="off"></label>
 <label>اكتب الرمز نفسه مرة ثانية<input id="mustPin2" type="password" maxlength="64" autocomplete="off"></label>
 <p class="err" id="authErr" role="alert">${esc(authError)}</p>
 <button class="primary" id="mustPinBtn">حفظ رمزي الشخصي وفتح التطبيق</button>
 <button class="danger small" id="mustPinLogoutBtn">تسجيل الخروج</button></div>`;
}
function bindMustSetPin(){
 enterKey(['mustPin','mustPin2'],'mustPinBtn');
 const out=document.getElementById('mustPinLogoutBtn');
 if(out)out.onclick=async()=>{await gateway({action:'logout'});mustSetPinInfo=null;clearAuthSession();authGate=null;render();toast('تم تسجيل الخروج.')};
 const btn=document.getElementById('mustPinBtn');
 if(btn)btn.onclick=()=>guard('mustPin',btn,async()=>{
  const pin=normDigits(document.getElementById('mustPin').value),pin2=normDigits(document.getElementById('mustPin2').value);
  if(pin.length<8){setAuthError('الرمز قصير، اختر 8 خانات على الأقل.');return}
  if(pin!==pin2){setAuthError('الرمزان غير متطابقين.');return}
  const res=await gateway({action:'set-personal-pin',newPin:pin});
  if(!res.ok){setAuthError(res.detail||'تعذّر حفظ الرمز.');return}
  const info=mustSetPinInfo;mustSetPinInfo=null;authError='';
  if(authSession){authSession.account=res.account;authSession.church=res.church||info.church;saveAuthSession()}
  const meta=res.church||info.church;const role=res.account.role;
  if(!meta){setAuthError('تم حفظ رمزك. ادخل الآن برقم تعريفك ورمزك الشخصي.');render();return}
  const opened=await openChurch(meta,{code:res.account.code},role);
  if(!opened.ok){setAuthError(opened.detail||'تم حفظ رمزك، وتعذّر فتح بيانات الكنيسة. ادخل برقم تعريفك ورمزك الشخصي.');render(true);return}
  const person=me();const now=nowISO();
  if(person){if(role==='member'&&!person.joinedAt)person.joinedAt=now;person.lastLogin=now;person.lastSeen=now;person.presenceAt=now}
  await save();authGate=null;stack=[{screen:'home'}];viewMonth=null;render();tagPushSubscription();
  toast('تم تعيين رمزك الشخصي ومات الرمز المؤقت. أهلًا بك في '+meta.churchName+'.');
 });
}
function backupHTML(prefix){
 const isFounderScreen=prefix==='f';
 const state=restoreState&&restoreState.prefix===prefix?restoreState:null;
 const report=restoreReport&&restoreReport.prefix===prefix?restoreReport:null;
 return `<div class="card backupCard"><h3>نسخة احتياطية كاملة</h3>
 <p class="note">ملف النسخة الاحتياطية مع كلمة سرّه مفتاح طوارئ كامل لبيانات التطبيق كلها، فاحفظهما منفصلين وبعيدًا عن بعضهما. هذا استثناء مقصود للطوارئ عن عزل المؤسس اليومي عن بيانات الكنائس؛ لا يُستعمل إلا عند تسجيل الخروج أو وجود ثغرة.</p>
 ${isFounderScreen?`<label>كلمة سر ملف النسخة الاحتياطية (8 خانات على الأقل، لا تُحفظ)<input id="fBackupPass" type="password" maxlength="100" autocomplete="off"></label>
 <label>تأكيد كلمة سر الملف<input id="fBackupPass2" type="password" maxlength="100" autocomplete="off"></label>
 <p class="err" id="fBackupErr" role="alert"></p>
 <button class="primary" id="backupExportBtn">تنزيل نسخة احتياطية كاملة مشفّرة</button>
 <p class="note">يضم الملف سجل المؤسس وبيانات الكنائس كاملة مع التاريخ وبصمة «${versionStamp()}»، ويُشفَّر على جهازك فقط AES-GCM بمفتاح PBKDF2 من كلمة السر التي تختارها الآن.</p>`:''}
 <h3>استعادة من ملف</h3>
 ${isFounderScreen?'':'<p class="note">الاستعادة تتم من شاشة المؤسس بعد دخوله، بتأكيد صريح وتقرير لكل كنيسة.</p>'}
 <label>ملف النسخة الاحتياطية<input id="${prefix}RestoreFile" type="file" accept=".json,application/json"></label>
 <label>كلمة سر الملف<input id="${prefix}RestorePass" type="password" maxlength="100" autocomplete="off"></label>
 <p class="err" id="${prefix}RestoreErr" role="alert"></p>
 <button class="primary" id="${prefix}RestoreCheckBtn">فحص الملف وفك تشفيره</button>
 ${state?`<div class="restoreSummary"><b>ملخص النسخة الاحتياطية</b>
 <div class="sub">تاريخ النسخة: ${fmtDate(state.summary.exportedAt)} · البصمة: ${esc(state.summary.stamp||versionStamp())}</div>
 <div class="sub">الكنائس: ${state.summary.churchCount}${state.summary.churchNames.length?' — '+state.summary.churchNames.map(esc).join('، '):''}</div>
 <p class="err">الاستعادة تكتب فوق بيانات التطبيق الحالية صفًا صفًا. لا تنفّذها إلا إن كنت متأكدًا.</p>
 <div class="row"><button class="danger" id="${prefix}RestoreConfirmBtn">تأكيد صريح: تنفيذ الاستعادة الآن</button>
 <button class="small" id="${prefix}RestoreCancelBtn">إلغاء بلا أي تغيير</button></div></div>`:''}
 ${report?`<div class="restoreReport"><b>تقرير الاستعادة</b>${report.lines.map(l=>`<div class="sub">${esc(l)}</div>`).join('')}</div>`:''}
 </div>`;
}
async function readBackupFile(file){
 if(file.text)return file.text();
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result||''));
  reader.onerror=()=>reject(new Error('تعذّرت قراءة الملف.'));
  reader.readAsText(file);
 });
}
function bindBackup(prefix){
 const exportBtn=document.getElementById('backupExportBtn');
 if(exportBtn)exportBtn.onclick=()=>guard('backupExport',exportBtn,async()=>{
  const pass=document.getElementById('fBackupPass').value;
  const pass2=document.getElementById('fBackupPass2').value;
  const err=document.getElementById('fBackupErr');
  if(pass.length<8){err.textContent='كلمة سر الملف قصيرة، اختر 8 خانات على الأقل.';return}
  if(pass!==pass2){err.textContent='كلمة سر الملف وتأكيدها غير متطابقتين.';return}
  if(!founderCred){err.textContent='جلسة المؤسس غير مفتوحة.';return}
  const res=await gateway({action:'backup-export'});
  if(!res.ok){err.textContent=res.detail||'تعذّر جلب بيانات النسخة الاحتياطية.';return}
  const payload={kind:'at-jesus-feet-churches-backup-data',version:1,appVersion:APP_VERSION,
   stamp:versionStamp(),exportedAt:nowISO(),registry:res.registry,churches:res.churches};
  const envelope=await encryptBackupPayload(payload,pass);
  const blob=new Blob([JSON.stringify(envelope)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download='at-jesus-feet-churches-backup-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  document.getElementById('fBackupPass').value='';document.getElementById('fBackupPass2').value='';
  toast('نُزّلت النسخة الاحتياطية الكاملة المشفّرة. احفظ الملف وكلمة سرّه منفصلين وبعيدًا عن بعضهما.');
 });
 const checkBtn=document.getElementById(prefix+'RestoreCheckBtn');
 if(checkBtn)checkBtn.onclick=()=>guard('restoreCheck'+prefix,checkBtn,async()=>{
  const err=document.getElementById(prefix+'RestoreErr');
  const fileEl=document.getElementById(prefix+'RestoreFile');
  const file=fileEl&&fileEl.files&&fileEl.files[0];
  const pass=document.getElementById(prefix+'RestorePass').value;
  if(prefix!=='f'&&(!authSession||authSession.account.role!=='founder')){err.textContent='الاستعادة من جلسة المؤسس فقط. ادخل كالمؤسس أولًا ثم استعد من شاشته.';return}
  if(!file){err.textContent='اختر ملف النسخة الاحتياطية أولًا.';return}
  if(!pass){err.textContent='أدخل كلمة سر الملف.';return}
  let payload;
  try{
   const envelope=JSON.parse(await readBackupFile(file));
   payload=await decryptBackupEnvelope(envelope,pass);
  }catch(e){
   restoreState=null;
   err.textContent=(e&&e.message)?e.message:'كلمة سر الملف غير صحيحة أو الملف تالف؛ لم يتغير أي شيء.';
   return;
  }
  payload=JSON.parse(JSON.stringify(stripPlainPins(payload)));
  restoreState={prefix:prefix,payload:payload,summary:{
   exportedAt:payload.exportedAt||null,stamp:payload.stamp||'',
   churchCount:payload.registry.churches.length,
   churchNames:payload.registry.churches.map(c=>c.churchName||'')}};
  restoreReport=null;
  render(true);
  toast('فُك تشفير الملف بنجاح. راجع الملخص ثم أكّد صراحة إن أردت الاستعادة.');
 });
 const cancelBtn=document.getElementById(prefix+'RestoreCancelBtn');
 if(cancelBtn)cancelBtn.onclick=()=>{restoreState=null;render(true);toast('أُلغيت الاستعادة بلا أي تغيير.')};
 const confirmBtn=document.getElementById(prefix+'RestoreConfirmBtn');
 if(confirmBtn)confirmBtn.onclick=()=>guard('restoreConfirm'+prefix,confirmBtn,async()=>{
  if(!restoreState||restoreState.prefix!==prefix)return;
  const state=restoreState;
  if(!confirm('تأكيد صريح: استعادة النسخة الاحتياطية بتاريخ '+fmtDate(state.summary.exportedAt)+' وكتابتها فوق بيانات التطبيق الحالية صفًا صفًا؟'))return;
  const res=await gateway({action:'restore',confirm:true,registry:state.payload.registry,churches:state.payload.churches});
  const lines=res.ok?(res.lines||['✓ انتهت الاستعادة.']):['✗ فشلت الاستعادة — '+(res.detail||res.reason)];
  const regRes=res;
  restoreState=null;
  restoreReport={prefix:prefix,lines:lines};
  if(regRes.ok&&founderSession)await loadRegistry();
  render(true);
  toast(regRes.ok?'انتهت الاستعادة، راجع تقرير كل صف.':'فشلت الاستعادة، راجع التقرير.',regRes.ok?'ok':'err');
 });
}
function founderHTML(){
 const churches=registry?registry.churches:[];
 return `${securityStatementHTML()}<h2>كنائس التطبيق (${churches.length})</h2>
 <div class="card isolationNotice"><b>بيانات كل كنيسة مغلقة عليك بعد تسليمها لراعيها.</b>
 <p class="note">أنت تنشئ الكنيسة وتعدّل بياناتها الوصفية وتوقفها أو تحذفها فقط؛ لا زر فتح أو دخول إلى بيانات كنيسة، ولا عرض لرمز راعٍ، ولا دخول كراعٍ، ولا دخول كراعٍ إلى بياناتها. أنت وحدك تصدر للراعي رمزًا مؤقتًا حرفيًا يظهر مرة واحدة عند الإصدار وينتهي بعد 72 ساعة؛ يدخل به مرة واحدة ثم يعيّن رمزه الشخصي بنفسه فيموت المؤقت، فلا تعرف رمزه الشخصي أبدًا ولا يظهر لك. إصدار مؤقت جديد يلغي القديم وكل جلسات الحساب.</p>
 ${registryMigrationPending?'<p class="err">ترحيل حماية رموز قديمة لم يكتمل بعد لتعذر الوصول إلى الوسيط؛ سيُعاد تلقائيًا عند تحميل السجل مجددًا، ولا تُكتب بيانات برموز واضحة.</p>':''}</div>
 <p class="note">رمزك الخاص بك وحدك لا يُعطى لأي راعٍ. خيار «مشاركة التطبيق» يظهر عندك وحدك؛ وحين تختاره تحدد البلد والمدينة واسم الكنيسة واسم الراعي ورقم تعريفه ورابط كنيسته الخاص، وتصدر له أنت وحدك رمزًا مؤقتًا حرفيًا مربوطًا به وبكنيسته، فلا يعمل لغيره ولا لكنيسة أخرى، ويدخل به مرة واحدة ثم يعيّن رمزه الشخصي بنفسه.</p>
 ${pendingPastorInvite?`<div class="card gold-bg"><h3>رسالة الدعوة إلى الكنيسة — تظهر مرة واحدة فقط</h3>
 <p class="note">انسخها الآن وأرسلها إلى الراعي؛ فيها رقمه والرمز المؤقت الحرفي ومهلته، ولن تظهر مجددًا بعد إغلاقها. إن ضاعت أصدر مؤقتًا جديدًا فيلغي هذا.</p>
 <textarea id="pendingInviteText" rows="12" readonly>${esc(pendingPastorInvite.text)}</textarea>
 <div class="row"><button class="primary" id="copyPendingInviteBtn">نسخ رسالة الدعوة</button>
 <button class="danger small" id="closePendingInviteBtn">أغلقها نهائيًا</button></div></div>`:''}
 <button class="primary" id="shareAppBtn">مشاركة التطبيق</button>
 ${showShareAppForm?`<div class="card"><h3>مشاركة التطبيق مع راعٍ جديد</h3>
 <p class="note">حدّد البلد والمدينة واسم الكنيسة واسم الراعي ورقم تعريفه ورابط كنيسته الخاص. سيصدر له رمز مؤقت حرفي منك وحدك يظهر مرة واحدة في رسالة الراعي، يدخل به مرة واحدة ثم يعيّن رمزه الشخصي بنفسه.</p>
 <label>البلد<input id="chCountry" maxlength="60"></label>
 <label>المدينة<input id="chCity" maxlength="60"></label>
 <label>اسم الكنيسة<input id="chName" maxlength="80"></label>
 <label>اسم الراعي<input id="chPastor" maxlength="60"></label>
 <label>رقم تعريف الراعي<input id="chCode" inputmode="numeric" maxlength="20"></label>
 <label>رابط الكنيسة الخاص (حروف إنجليزية وأرقام وشرطة)<input id="chSlug" maxlength="40" dir="ltr" placeholder="مثال: kafrbo"></label>
 <p class="note">سيظهر الرابط هكذا: ${esc(appLink())}?church=<span dir="ltr">kafrbo</span>، ومشاركة الراعي تكون لهذا الرابط فقط لا للرابط العام.</p>
 <p class="err" id="chErr" role="alert"></p>
 <button class="primary" id="addChurchBtn">إنشاء الكنيسة وإصدار الرمز المؤقت للراعي</button></div>`:''}
 ${churches.map(c=>`<div class="card"><div class="row"><b>${esc(c.churchName)}</b><span class="badge ${c.active?'green':'gray'}">${c.active?'مفعّلة':'موقوفة'}</span></div>
 <div class="sub">${esc(c.city)}، ${esc(c.country)} · الراعي: ${esc(c.pastorName)}</div>
 <div class="sub">رمز الكنيسة للأعضاء: ${esc(c.churchCode)} · رقم تعريف الراعي: ${esc(c.code)} · رمز الراعي الشخصي: يعيّنه بنفسه ولا يظهر للمؤسس أبدًا</div>
 <div class="sub">رابط الكنيسة الخاص: <span dir="ltr">${esc(churchLink(c))}</span></div>
 <div class="row">
 <button class="small" data-ch-link="${esc(c.id)}">نسخ رابط الكنيسة</button>
 <button class="primary small" data-ch-temp="${esc(c.id)}">نسخ رسالة الدعوة إلى الكنيسة</button>
 <button class="small" data-ch-edit="${esc(c.id)}">تعديل البيانات الوصفية</button>
 <button class="small" data-ch-toggle <button class="small" data-ch-toggle="${esc(c.id)}">${c.active?'إيقاف':'تفعيل'}</button>
 <button class="danger small" data-ch-del="${esc(c.id)}">حذف</button></div>
 ${editChurchId===c.id?`<div class="editChurchForm"><h3>تعديل بيانات «${esc(c.churchName)}» الوصفية</h3>
 <label>البلد<input id="editCountry" maxlength="60" value="${esc(c.country)}"></label>
 <label>المدينة<input id="editCity" maxlength="60" value="${esc(c.city)}"></label>
 <label>اسم الكنيسة<input id="editName" maxlength="80" value="${esc(c.churchName)}"></label>
 <label>اسم الراعي<input id="editPastor" maxlength="60" value="${esc(c.pastorName)}"></label>
 <label>رابط الكنيسة الخاص<input id="editSlug" maxlength="40" dir="ltr" value="${esc(c.linkSlug)}"></label>
 <p class="note">لا يتضمن التعديل رمز الراعي ولا بيانات الكنيسة الداخلية؛ تغيير اسم الراعي أو الرابط يغيّر ما يدخل به الراعي بعدها.</p>
 <p class="err" id="editChurchErr" role="alert"></p>
 <div class="row"><button class="primary" id="saveChurchEditBtn">حفظ البيانات الوصفية</button>
 <button class="small" id="cancelChurchEditBtn">إلغاء</button></div></div>`:''}
 </div>`).join('')||'<p class="empty">لا كنائس بعد.</p>'}
  ${backupHTML('f')}
 <div class="card"><h3>رمز المؤسس الخاص</h3>
 <p class="note">لصموئيل سمعان المؤسس رمز خاص به وحده، لا يظهر للرعاة ولا للأعضاء ولا يُرسل مع أي دعوة.</p>
 <div class="sub">رقم تعريف المؤسس: ${esc(registry&&registry.founder?registry.founder.code:'')}</div>
 <label>رمز المؤسس الحالي<input id="founderCurPin" type="password" maxlength="30" autocomplete="off"></label>
 <label>رمز المؤسس الجديد<input id="founderNewPin" type="password" maxlength="30" autocomplete="off"></label>
 <p class="err" id="founderPinErr" role="alert"></p><p class="note" id="founderPinOk" role="status" style="font-weight:700"></p>
 <button class="primary" id="changeFounderPinBtn">تغيير رمز المؤسس الخاص</button></div>
 ${themeHTML()}
 <button class="danger" id="founderLogoutBtn">تسجيل خروج المؤسس</button>`;
}
function pastorInviteText(c,tempCode,tempCodeExpiresAt){
 const NL=String.fromCharCode(10);
 return ['سلام المسيح أخ '+c.pastorName+'،','',
 'أقدّم لك تطبيق «عند قدمي يسوع» لمساعدتك في خدمة '+c.churchName+' ('+c.city+'، '+c.country+') على شكل أفضل وأسهل.','',
 'شو هو التطبيق؟',
 '• ينظّم خدمات الكنيسة وفريق الخدمة: الأعضاء وخدماتهم، وجدول الخدمة والمناسبات.',
 '• إشعارات فورية بينك وبين أعضاء فريق خدمتك، وكل عضو يرى ما يخصّه.',
 '• كنيستك لها رابطها الخاص باسمها، وبياناتها منفصلة تمامًا عن أي كنيسة أخرى.','',
 'رابط كنيستك الخاص:',churchLink(c),'',
 'بيانات دخولك:',
 'رقم التعريف: '+c.code,
 'الرمز المؤقت: '+tempCode,
 'مهلة الرمز المؤقت: حتى '+fmtExpiry(tempCodeExpiresAt)+' (72 ساعة من الإصدار)','',
 'كيف تدخل أول مرة؟',
 '١. افتح رابط كنيستك الخاص أعلاه.',
 '٢. ادخل برقم تعريفك والرمز المؤقت مرة واحدة.',
 '٣. سيطلب منك التطبيق فورًا تعيين رمزك الشخصي بنفسك (8 خانات على الأقل لا يعرفه غيرك)، وبعدها يموت الرمز المؤقت ولن يعمل ثانية.',
 '٤. من الآن تدخل برقم تعريفك ورمزك الشخصي فقط، وجلستك تبقى مسجلة على جهازك حتى تسجّل الخروج بنفسك.',
 '٥. لتثبيت التطبيق على شاشتك: من قائمة Chrome (النقاط الثلاث) اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، وفعّل الإشعارات الفورية من داخل التطبيق ووافق على السماح بها.','',
 'الحماية في التطبيق:',
 '• لا يدخل أحد إلا برقم تعريف ورمز: أنت برمز مؤقت مني، وأعضاء كنيستك برمز مؤقت منك أنت.',
 '• الرموز محفوظة مجزّأة على الخادم، لا نصًا واضحًا ولا على الجهاز، ورمزك الشخصي لا أراه ولا يقدر أحد رؤيته، وتغيّره بنفسك من الإعدادات.',
 '• بيانات كنيستك مغلقة عليّ بعد تسليمها لك، ومنفصلة عن بيانات أي كنيسة أخرى.',
 '• بعد 5 محاولات دخول خاطئة يُقفل الحساب مؤقتًا حمايةً له.','',
 'أعضاء كنيستك:',
 'أنت تضيف أعضاء فريق خدمتك داخل التطبيق وتصدر لكل واحد رمزًا مؤقتًا من عندك، فيدخل مرة واحدة ثم يعيّن رمزه الشخصي بنفسه. شارك رابط كنيستك الخاص معهم فقط، لا الرابط العام.',
 'أنت تشارك كنيستك فقط: لا تعطِ التطبيق لكنيسة أخرى، فالكنيسة الثانية تأخذه باسمها مني أنا فقط.','',
 'إن نسيت رمزك الشخصي اطلب مني رمزًا مؤقتًا جديدًا. وحافظ على رمزك ولا تشاركه مع أحد.',
 'أخوك صموئيل سمعان'].join(NL);
}
function memberTempText(c,res){
 const NL=String.fromCharCode(10);
 return ['سلام ونعمة '+res.displayName+'،',
 'أدعوك إلى تطبيق «عند قدمي يسوع» الخاص بـ'+c.churchName+' ('+c.city+'، '+c.country+').','',
 'رابط كنيستك الخاص:',churchLink(c),'',
 'الدخول: برقم التعريف والرمز فقط',
 'رقم التعريف: '+res.code,
 'الرمز المؤقت الحرفي: '+res.tempCode,
 'مهلة الرمز المؤقت: حتى '+fmtExpiry(res.tempCodeExpiresAt)+' (72 ساعة من الإصدار)','',
 'ادخل برقم تعريفك والرمز المؤقت مرة واحدة، وسيطلب منك التطبيق فورًا تعيين رمزك الشخصي بنفسك قبل أي بيانات؛ بعدها يموت الرمز المؤقت ولن يعمل ثانية. اختر رمزًا من 8 خانات على الأقل لا يعرفه غيرك، وفعّل الإشعارات الفورية من داخل التطبيق بعد الدخول.',
 'الرمز المؤقت ورمزك الشخصي خاصان بك وحدك، لا تشاركهما مع أحد. إن نسيت رمزك اطلب رمزًا مؤقتًا جديدًا من راعيك.'].join(NL);
}
async function copyText(text,okMsg){
 try{
  if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(text);
  else{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.focus();ta.select();const ok=document.execCommand&&document.execCommand('copy');ta.remove();if(!ok)throw new Error('copy')}
  toast(okMsg);return true;
 }catch(e){toast('تعذّر النسخ التلقائي. انسخ البيانات يدويًا.','err');return false}
}
function bindFounder(){
 bindTheme();bindBackup('f');
 const copyInvite=document.getElementById('copyPendingInviteBtn');
 if(copyInvite)copyInvite.onclick=()=>{if(pendingPastorInvite)copyText(pendingPastorInvite.text,'نُسخت رسالة الراعي، الصقها وأرسلها إليه الآن؛ لن تظهر مجددًا.')};
 const closeInvite=document.getElementById('closePendingInviteBtn');
 if(closeInvite)closeInvite.onclick=()=>{pendingPastorInvite=null;render();toast('أُغلقت الرسالة نهائيًا؛ الرمز المؤقت لا يظهر بعد الآن، وأصدر جديدًا عند الحاجة.')};
 const shareApp=document.getElementById('shareAppBtn');
 if(shareApp)shareApp.onclick=()=>{showShareAppForm=!showShareAppForm;render();if(showShareAppForm){const el=document.getElementById('chCountry');if(el)el.focus()}};
 const changeFounderPin=document.getElementById('changeFounderPinBtn');
 if(changeFounderPin)changeFounderPin.onclick=()=>guard('changeFounderPin',changeFounderPin,async()=>{
  const cur=document.getElementById('founderCurPin').value,next=document.getElementById('founderNewPin').value;
  const err=document.getElementById('founderPinErr'),ok=document.getElementById('founderPinOk');
  err.textContent='';if(ok)ok.textContent='';
  if(next.length<8){err.textContent='رمز المؤسس الجديد قصير، اختر 8 خانات على الأقل.';return}
  const res=await gateway({action:'change-pin',currentPin:normDigits(cur),newPin:normDigits(next)});
  if(!res.ok){err.textContent=res.detail||'تعذّر تغيير الرمز.';return}
  document.getElementById('founderCurPin').value='';document.getElementById('founderNewPin').value='';
  if(ok)ok.textContent='✅ تم تغيير الرمز بنجاح';
  toast('تم تغيير الرمز بنجاح');
 });
 const add=document.getElementById('addChurchBtn');
 if(add)add.onclick=()=>guard('addChurch',add,async()=>{
  const v=id=>document.getElementById(id).value.trim();
  const country=v('chCountry'),city=v('chCity'),name=v('chName'),pastor=v('chPastor'),code=v('chCode'),slug=normalizeChurchSlug(v('chSlug'));
  const err=document.getElementById('chErr');
  if(!country||!city||!name||!pastor||!code||!slug){err.textContent='املأ كل الحقول: البلد والمدينة والكنيسة واسم الراعي ورقم التعريف ورابط الكنيسة الخاص.';return}
  if(!validChurchSlug(slug)){err.textContent='رابط الكنيسة غير صالح: 3 إلى 40 حرفًا إنجليزيًا صغيرًا أو رقمًا أو شرطة، ويبدأ وينتهي بحرف أو رقم.';return}
  const res=await gateway({action:'church-create',country:country,city:city,churchName:name,pastorName:pastor,pastorCode:code,linkSlug:slug});
  if(!res.ok){err.textContent=res.detail||'تعذّر إنشاء الكنيسة، تحقق من الاتصال.';return}
  await loadRegistry();
  showShareAppForm=false;
  pendingPastorInvite={churchId:res.church.id,text:pastorInviteText(res.church,res.tempCode,res.tempCodeExpiresAt)};
  render();toast('أُنشئت كنيسة «'+name+'» وفُعّلت. انسخ رسالة الراعي بالرمز المؤقت الآن؛ تظهر مرة واحدة فقط.');
 });
 document.querySelectorAll('[data-ch-link]').forEach(el=>el.onclick=()=>{
  const c=registry.churches.find(x=>x.id===el.dataset.chLink);
  if(c)copyText(churchLink(c),'نُسخ رابط كنيسة «'+c.churchName+'» الخاص.');
 });
 document.querySelectorAll('[data-ch-temp]').forEach(el=>el.onclick=()=>guard('temp'+el.dataset.chTemp,el,async()=>{
  const c=registry.churches.find(x=>x.id===el.dataset.chTemp);if(!c)return;
  if(!confirm('تجهيز رسالة دعوة راعي «'+c.churchName+'»؟ سيُصدر رمز مؤقت جديد يلغي أي رمز مؤقت سابق وكل جلسات الراعي الحالية، وتظهر الرسالة مرة واحدة لتنسخها وترسلها إليه.'))return;
  const res=await gateway({action:'founder-issue-temp-code',churchId:c.id,role:'pastor'});
  if(!res.ok){toast(res.detail||'تعذّر إصدار الرمز المؤقت.','err');return}
  pendingPastorInvite={churchId:c.id,text:pastorInviteText(res.church,res.tempCode,res.tempCodeExpiresAt)};
  render();toast('رسالة الدعوة جاهزة. اضغط «نسخ رسالة الدعوة» والصقها للراعي الآن؛ تظهر مرة واحدة فقط.');
 }));
 document.querySelectorAll('[data-ch-edit]').forEach(el=>el.onclick=()=>{editChurchId=editChurchId===el.dataset.chEdit?null:el.dataset.chEdit;render()});
 const cancelEdit=document.getElementById('cancelChurchEditBtn');
 if(cancelEdit)cancelEdit.onclick=()=>{editChurchId=null;render()};
 const saveEdit=document.getElementById('saveChurchEditBtn');
 if(saveEdit)saveEdit.onclick=()=>guard('saveChurchEdit',saveEdit,async()=>{
  const v=id=>document.getElementById(id).value.trim();
  const country=v('editCountry'),city=v('editCity'),name=v('editName'),pastor=v('editPastor'),slug=normalizeChurchSlug(v('editSlug'));
  const err=document.getElementById('editChurchErr');
  if(!country||!city||!name||!pastor||!slug){err.textContent='املأ البلد والمدينة واسم الكنيسة واسم الراعي ورابطها الخاص.';return}
  if(!validChurchSlug(slug)){err.textContent='رابط الكنيسة غير صالح: 3 إلى 40 حرفًا إنجليزيًا صغيرًا أو رقمًا أو شرطة.';return}
  const loaded=await loadRegistry();
  if(!loaded.ok){render(true);const e2=document.getElementById('editChurchErr');if(e2)e2.textContent=loaded.detail||'لا يوجد اتصال الآن.';return}
  const c=registry.churches.find(x=>x.id===editChurchId);
  if(!c){editChurchId=null;render();return}
  if(registry.churches.some(x=>x.id!==c.id&&churchSlug(x)===slug)){render(true);const e2=document.getElementById('editChurchErr');if(e2)e2.textContent='رابط الكنيسة مستعمل لكنيسة أخرى.';return}
  Object.assign(c,{country:country,city:city,churchName:name,pastorName:pastor,linkSlug:slug,_u:nowISO()});
  const ok=await saveRegistry();
  if(ok)editChurchId=null;
  render();toast(ok?'حُفظت البيانات الوصفية للكنيسة.':'تعذّر الحفظ، تحقق من الاتصال.',ok?'ok':'err');
 });
 document.querySelectorAll('[data-ch-toggle]').forEach(el=>el.onclick=()=>guard('toggle'+el.dataset.chToggle,el,async()=>{
  const loaded=await loadRegistry();
  if(!loaded.ok){toast(loaded.detail||'لا يوجد اتصال الآن.','err');return}
  const c=registry.churches.find(x=>x.id===el.dataset.chToggle);if(!c){render();return}
  c.active=!c.active;c._u=nowISO();
  const ok=await saveRegistry();render();
  toast(ok?(c.active?'فُعّلت الكنيسة.':'أُوقفت الكنيسة، لن يقدر راعيها ولا أعضاؤها الدخول.'):'تعذّر الحفظ، تحقق من الاتصال.',ok?'ok':'err');
 }));
 document.querySelectorAll('[data-ch-del]').forEach(el=>el.onclick=()=>guard('delCh'+el.dataset.chDel,el,async()=>{
  const c=registry.churches.find(x=>x.id===el.dataset.chDel);
  if(!confirm('حذف كنيسة «'+(c?c.churchName:'')+'» من السجل؟ لن يقدر راعيها ولا أعضاؤها الدخول بعدها.'))return;
  const loaded=await loadRegistry();
  if(!loaded.ok){toast(loaded.detail||'لا يوجد اتصال الآن.','err');return}
  registry.churches=registry.churches.filter(x=>x.id!==el.dataset.chDel);
  registry.deletedChurches.push({id:el.dataset.chDel,at:nowISO()});
  delete pendingChurchSeeds[el.dataset.chDel];
  const ok=await saveRegistry();render();
  toast(ok?'حُذفت الكنيسة من السجل.':'تعذّر الحفظ، تحقق من الاتصال.',ok?'ok':'err');
 }));
 const out=document.getElementById('founderLogoutBtn');
 if(out)out.onclick=async()=>{
  await gateway({action:'logout'});clearAuthSession();
  showShareAppForm=false;founderSession=false;founderCred=null;registry=null;
  pendingPastorInvite=null;pendingChurchSeeds={};editChurchId=null;restoreState=null;
  clearFounderCred();
  authGate=null;render();toast('تم تسجيل خروج المؤسس.');
 };
}
function loginHTML(role){
 return `<div class="auth">${authHeaderHTML()}
 <h2>تسجيل الدخول</h2><p class="note">ادخل رقم تعريفك ورمزك فقط، مؤسسًا كنت أو راعيًا أو عضوًا؛ الخادم يعرف صفة حسابك.</p>
 <label>رقم التعريف<input id="loginCode" inputmode="numeric" autocomplete="username" maxlength="20"></label>
 <label>الرمز<input id="loginPin" type="password" autocomplete="off" maxlength="64"></label>
 ${linkChurch?'':`<details><summary>خيارات إضافية</summary><label>رمز الكنيسة (للعضو فقط إن لم يكن الرابط خاصًا بكنيستك)<input id="loginChurchCode" autocomplete="off" maxlength="20" placeholder="مثال: CH-XXXXX"></label></details>`}
 <p class="err" id="authErr" role="alert">${esc(authError)}</p><button class="primary" id="loginBtn">تسجيل الدخول</button>${backupHTML('a')}</div>`;
}
function setupHTML(){return `<div class="auth"><button class="back gateBack" id="gateBackBtn">→ رجوع إلى بوابة الدخول</button>${authHeaderHTML()}
<h2>أول خطوة: إنشاء حساب المؤسس</h2><p class="note">المؤسس هو الأخ صموئيل سمعان وحده. منه وحده تصدر الكنائس ودعوات رعائها، وبيانات كل كنيسة تُغلق عليه بعد تسليمها لراعيها.</p>
<label>اسم المؤسس<input id="pName" maxlength="60" value="صموئيل سمعان" readonly></label>
<label>رقم تعريف المؤسس<input id="pCode" inputmode="numeric" maxlength="20"></label>
<label>رمز المؤسس (8 خانات على الأقل)<input id="pPin" type="password" maxlength="64" autocomplete="off"></label>
<p class="err" id="authErr" role="alert">${esc(authError)}</p><button class="primary" id="setupBtn">إنشاء حساب المؤسس</button>${backupHTML('a')}</div>`}
function setupLinkHTML(){
 return `<div class="auth">${authHeaderHTML()}<h2>روابط الإعداد لم تعد تعمل</h2>
 <p class="err">الدخول برقم تعريفك والرمز المؤقت الحرفي من المؤسس صموئيل سمعان فقط، ثم تعيّن رمزك الشخصي بنفسك فيموت المؤقت.</p>
 <button class="primary" id="setupLinkBackBtn">إلى بوابة الدخول</button></div>`;
}
function enterKey(ids,btnId){
 ids.forEach(id=>{const el=document.getElementById(id);if(el)el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const b=document.getElementById(btnId);if(b)b.click()}})});
}
function bindAuth(){
 bindTheme();bindBackup('a');
 const slBack=document.getElementById('setupLinkBackBtn');
 if(slBack)slBack.onclick=()=>{setupLinkToken='';setupLinkInfo=null;setupLinkError='';try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}render()};
 const retryChurchLink=document.getElementById('retryChurchLinkBtn');
 if(retryChurchLink)retryChurchLink.onclick=async()=>{linkChurchState='loading';render();await resolveLinkChurch();render(true)};
 enterKey(['loginChurchCode','loginCode','loginPin'],'loginBtn');
 enterKey(['pCode','pPin'],'setupBtn');
 const login=document.getElementById('loginBtn');
 if(login)login.onclick=()=>guard('login',login,async()=>{
  const code=normDigits(document.getElementById('loginCode').value.trim());
  const pin=normDigits(document.getElementById('loginPin').value);
  const churchCodeEl=document.getElementById('loginChurchCode');
  const churchCode=linkChurch?'':(churchCodeEl?normDigits(churchCodeEl.value.trim()).toUpperCase():'');
  if(!code||!pin){setAuthError('أدخل رقم التعريف والرمز.');return}
  setAuthError('');
  const now=nowISO();
  const res=await gateway({action:'login',code:code,pin:pin,
   slug:linkChurchSlug||undefined,churchCode:churchCode||undefined});
  if(!res.ok){
   setAuthError(res.reason==='bad-credentials'?'رقم التعريف أو الرمز غير صحيح.':(res.detail||'تعذّر الدخول، تحقق من الاتصال.'));
   return}
  const role=res.account.role;
  authSession={sessionToken:res.sessionToken,expiresAt:res.expiresAt,account:res.account,church:res.church||null};
  saveAuthSession();
  if(res.mustSetPin){
   mustSetPinInfo={account:res.account,church:res.church||linkChurch,tempCodeExpiresAt:res.tempCodeExpiresAt};
   authGate=null;authError='';render();
   toast('دخلت بالرمز المؤقت. عيّن رمزك الشخصي بنفسك أولًا.');return;
  }
  if(role==='founder'){
   founderCred={code:code};founderSession=true;
   const loaded=await loadRegistry();
   if(!loaded.ok){setAuthError(loaded.detail||'تعذّر تحميل سجل الكنائس.');render(true);return}
   authGate=null;authError='';render();toast('أهلًا بك أيها المؤسس.');return;
  }
  const meta=res.church||linkChurch;
  if(!meta){setAuthError('تعذّر فتح بيانات الكنيسة.');render(true);return}
  const opened=await openChurch(meta,{code:code},role);
  if(!opened.ok){setAuthError(opened.detail||'تعذّر فتح بيانات الكنيسة.');render(true);return}
  const person=me();
  if(person){
   if(role==='member'&&!person.joinedAt)person.joinedAt=now;
   person.lastLogin=now;person.lastSeen=now;person.presenceAt=now;
  }
  await save();authGate=null;authError='';stack=[{screen:'home'}];viewMonth=null;render();tagPushSubscription();
  toast(role==='pastor'?'أهلًا بك، تم دخول الراعي إلى '+meta.churchName+'.':'أهلًا بك، تم دخول العضو بنجاح.');
 });
 const setup=document.getElementById('setupBtn');
 if(setup)setup.onclick=()=>guard('setup',setup,async()=>{
  const code=normDigits(document.getElementById('pCode').value.trim()),pin=normDigits(document.getElementById('pPin').value);
  if(!code||!pin){setAuthError('املأ رقم التعريف والرمز.');return}
  if(pin.length<8){setAuthError('الرمز قصير، اختر 8 خانات على الأقل.');return}
  const res=await gateway({action:'founder-create',code:code,pin:pin});
  if(!res.ok){
   if(res.reason==='founder-exists'){founderExists=true;render(true);toast('يوجد حساب مؤسس من قبل، ادخل برقمك ورمزك.','warn');return}
   setAuthError(res.detail||'تعذّر إنشاء حساب المؤسس.');return;
  }
  authSession={sessionToken:res.sessionToken,expiresAt:res.expiresAt,account:res.account,church:null};
  saveAuthSession();founderExists=true;founderCred={code:code};founderSession=true;
  registry={founder:{name:FOUNDER_NAME,code:code},churches:[],deletedChurches:[]};
  authGate=null;authError='';render();toast('تم إنشاء حساب المؤسس. أضف أول كنيسة من «مشاركة التطبيق».');
 });
}
function homeHTML(){
 const m=me();
 return `${appUpdatePanelHTML()}${pastorKeyWarningHTML()}<h2>خدمات الكنيسة</h2>${!isPastor()?`<p class="note">خدماتك: ${m.services.length?m.services.map(esc).join('، '):'لا خدمة معيّنة بعد'}</p>`:''}
 ${isPastor()?`<div class="card"><h3>إضافة خدمة جديدة</h3>
 <label>اسم الخدمة<input id="newServiceName" maxlength="60" placeholder="مثال: خدمة الزيارات"></label>
 <button class="primary" id="addServiceBtn">إضافة الخدمة</button></div>`:''}
 <div class="grid">${db.services.map(svc=>{const s=svc.name;const visible=canSeeService(s);const n=visible?db.members.filter(x=>x.services.includes(s)).length:0;const mine=!isPastor()&&m.services.includes(s);
 return `<div class="card svc"><button class="svcOpen" data-service="${esc(s)}"><b>${esc(s)}</b><span>${visible&&n?membersCountText(n):'فارغة حاليًا'}</span>${mine?'<span class="badge gold">أخدم فيها ★</span>':''}</button>
 ${isPastor()?`<span class="row"><button class="small" data-edit-service="${esc(svc.id)}">تعديل الاسم</button><button class="danger small" data-del-service="${esc(svc.id)}">حذف</button></span>`:''}</div>`}).join('')||'<p class="empty">لا خدمات بعد.</p>'}</div>`;
}
function serviceHTML(name){
 if(!servicesList().includes(name))return `${backBtn()}<p class="empty">خدمة غير موجودة.</p>`;
 const list=visibleServiceMembers(name);
 return `${backBtn()}<h2>${esc(name)}</h2><p class="note">${list.length?membersCountText(list.length)+' في هذه الخدمة':'فارغة حاليًا'}</p>
 ${list.length?list.map(x=>`<div class="card row"><b>${esc(x.name)}</b><span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></div>`).join(''):'<p class="empty">لا أعضاء معيّنين في هذه الخدمة بعد.</p>'}
 ${isPastor()?`<div class="card"><h3>تعديل هذه الخدمة</h3>
 <label>اسم الخدمة<input id="editServiceName" maxlength="60" value="${esc(name)}"></label>
 <div class="row"><button class="primary" id="saveServiceBtn" style="width:auto">حفظ الاسم</button>
 <button class="danger small" id="delServiceBtn">حذف الخدمة</button></div></div>
 <button class="primary" id="addToService">إضافة شخص جديد لهذه الخدمة</button>`:''}`;
}
function scheduleHTML(){
 const month=shownMonth();const rows=monthRows(month);const m=me();
 const myDuties=dutyResponsesOf(db.session.id||'').filter(d=>d.date.startsWith(month));
 const today=new Date();const todayStr=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
 return `<h2>مناسبات آحاد ${monthLabel(month)}</h2>
 <label>الشهر<input type="month" id="monthInput" value="${esc(month)}"></label>
 ${isPastor()?'<button class="danger small" id="clearMonthBtn">إخلاء كل مناسبات هذا الشهر</button>':''}
 ${myDuties.length?`<div class="card gold-bg"><b>مناسباتي هذا الشهر:</b>${myDuties.map(d=>`<div class="row"><span>${dateLabel(d.date)} — ${esc(d.role)}</span>${respBadge(d.resp)}</div>`).join('')}</div>`:''}
 ${rows.map((r,i)=>`<div class="card ${r.date===todayStr?'gold-bg':''}"><b>${dateLabel(r.date)}${r.date===todayStr?' — اليوم':''}</b>
 ${ROLES.map(role=>{
  const assignedId=r.assignments[role]||'';
  const resp=r.responses?r.responses[role]:null;
  if(isPastor()){
   const svcName=roleServiceName(role);
   const inSvc=db.members.filter(x=>x.services.includes(svcName));
   const others=db.members.filter(x=>!x.services.includes(svcName));
   const opt=x=>`<option value="${esc(x.id)}" ${assignedId===x.id?'selected':''}>${esc(x.name)}</option>`;
   return `<label class="roleRow">${role}<select data-row="${i}" data-role="${esc(role)}" aria-label="مناسبة ${esc(role)}"><option value="">—</option>
    ${inSvc.length?`<optgroup label="أعضاء ${esc(svcName)}">${inSvc.map(opt).join('')}</optgroup>`:''}
    ${others.length?`<optgroup label="بقية الأعضاء">${others.map(opt).join('')}</optgroup>`:''}</select></label>
    ${assignedId?`<div class="row respRow"><span class="sub">ردّ ${esc(memberName(assignedId))}:</span>${respBadge(resp)}</div>`:''}
    ${assignedId&&db.session.id&&assignedId===db.session.id?`<div class="dutyReply"><div class="row"><span class="sub">ردّك على هذه المناسبة:</span>${respBadge(resp)}</div><input id="reason-${i}-${esc(role)}" maxlength="200" placeholder="سبب الاعتذار (اختياري)" value="${resp&&resp.reason?esc(resp.reason):''}"><div class="row btnRow"><button class="small confirmBtn" data-duty="confirmed" data-row="${i}" data-role="${esc(role)}">✓ تأكيد الحضور</button><button class="small apologizeBtn" data-duty="apologized" data-row="${i}" data-role="${esc(role)}">اعتذار</button></div></div>`:''}`;
  }
  const mine=assignedId===db.session.id;
  const visible=mine||canSeeService(roleServiceName(role));
  return `<div class="row"><span>${role}</span><b class="${mine?'mine':''}">${esc(visible?(memberName(assignedId)||'—'):'—')}</b></div>
   ${mine?`<div class="dutyReply">
     <div class="row"><span class="sub">ردّك على هذه المناسبة:</span>${respBadge(resp)}</div>
     <input id="reason-${i}-${esc(role)}" maxlength="200" placeholder="سبب الاعتذار (اختياري)" value="${resp&&resp.reason?esc(resp.reason):''}">
     <div class="row btnRow">
      <button class="small confirmBtn" data-duty="confirmed" data-row="${i}" data-role="${esc(role)}">✓ تأكيد الحضور</button>
      <button class="small apologizeBtn" data-duty="apologized" data-row="${i}" data-role="${esc(role)}">اعتذار</button>
     </div></div>`:''}`;
 }).join('')}
 </div>`).join('')}`;
}
function notifTargetOptions(name,selected){
 // قسم الإشعارات للإرسال للخدمات فقط؛ الإرسال لعضو من قسم الأعضاء.
 const opt=(val,label)=>`<label class="targetOpt"><input type="radio" name="${esc(name)}" value="${esc(val)}" ${selected===val?'checked':''}><span>${label}</span></label>`;
 const sel=servicesList().includes(selected)?selected:servicesList()[0];
 return `<div class="targetList" role="radiogroup" aria-label="إلى أي خدمة يُرسل الإشعار">`
  +servicesList().map(sv=>opt(sv,'خدمة: '+esc(sv))).join('')
  +`</div><p class="note">للإرسال لعضو محدد: من قسم الأعضاء اضغط «إرسال إشعار» بجانب اسمه.</p>`;
}
function notifTargetValue(name){
 const el=document.querySelector('input[name="'+name+'"]:checked');
 return el?el.value:servicesList()[0];
}
function notifTargetLabel(n){
 if(n.targetPersonId)return 'خاص: '+(memberName(n.targetPersonId)||'شخص لم يعد مسجّلًا');
 return n.target;
}

/* ---------- صور وجداول (معرض يراه الكل) ---------- */
const MAX_GALLERY_ITEMS=12;
const MAX_IMAGE_CHARS=420000; // نحو 315 كيلوبايت للصورة بعد الضغط
const MAX_GALLERY_CHARS=3500000; // حدّ مجموع المعرض حتى لا تثقل المزامنة
function galleryChars(){return (db.gallery||[]).reduce((sum,g)=>sum+(g.dataUrl?g.dataUrl.length:0),0)}
function validateGalleryAdd(title,dataUrl){
 if(!title||!title.trim())return 'اكتب عنوان الصورة أولًا.';
 if(!dataUrl||!String(dataUrl).startsWith('data:image/'))return 'اختر صورة صحيحة أولًا.';
 if(dataUrl.length>MAX_IMAGE_CHARS)return 'الصورة كبيرة حتى بعد الضغط. اختر صورة أصغر.';
 if((db.gallery||[]).length>=MAX_GALLERY_ITEMS)return 'المعرض ممتلئ ('+MAX_GALLERY_ITEMS+' صور كحد أقصى). احذف صورة قديمة أولًا.';
 if(galleryChars()+dataUrl.length>MAX_GALLERY_CHARS)return 'مجموع حجم الصور بلغ الحد الأقصى للمزامنة. احذف صورة قديمة أولًا.';
 return '';
}
function compressImageFile(file){
 return new Promise((resolve,reject)=>{
  if(!file||!/^image\//.test(file.type||'')){reject(new Error('هذا الملف ليس صورة.'));return}
  const url=URL.createObjectURL(file);
  const img=new Image();
  if(window.createImageBitmap){
   createImageBitmap(file,{imageOrientation:'from-image'}).then(bmp=>{
    try{
     let w=bmp.width,h=bmp.height;const maxDim=1280;
     if(Math.max(w,h)>maxDim){const k=maxDim/Math.max(w,h);w=Math.round(w*k);h=Math.round(h*k)}
     let dataUrl='';
     for(let attempt=0;attempt<8;attempt++){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.drawImage(bmp,0,0,w,h);
      dataUrl=canvas.toDataURL('image/jpeg',Math.max(0.45,0.82-attempt*0.07));
      if(dataUrl.length<=MAX_IMAGE_CHARS)break;
      w=Math.max(320,Math.round(w*0.8));h=Math.max(240,Math.round(h*0.8));
     }
     URL.revokeObjectURL(url);
     if(dataUrl.length>MAX_IMAGE_CHARS)reject(new Error('الصورة كبيرة حتى بعد الضغط. اختر صورة أصغر.'));
     else resolve(dataUrl);
    }catch(e){URL.revokeObjectURL(url);reject(e)}
   }).catch(()=>{img.src=url});
   return;
  }
  img.onload=()=>{
   try{
    let w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
    if(!w||!h)throw new Error('تعذّرت قراءة الصورة.');
    const maxDim=1280;
    if(Math.max(w,h)>maxDim){const k=maxDim/Math.max(w,h);w=Math.round(w*k);h=Math.round(h*k)}
    let dataUrl='';
    for(let attempt=0;attempt<8;attempt++){
     const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
     const ctx=canvas.getContext('2d');
     ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
     dataUrl=canvas.toDataURL('image/jpeg',Math.max(0.45,0.82-attempt*0.07));
     if(dataUrl.length<=MAX_IMAGE_CHARS)break;
     w=Math.max(320,Math.round(w*0.8));h=Math.max(240,Math.round(h*0.8));
    }
    URL.revokeObjectURL(url);
    if(dataUrl.length>MAX_IMAGE_CHARS)reject(new Error('الصورة كبيرة حتى بعد الضغط. اختر صورة أصغر.'));
    else resolve(dataUrl);
   }catch(e){URL.revokeObjectURL(url);reject(e)}
  };
  img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('تعذّرت قراءة الصورة. جرّب صورة أخرى.'))};
  img.src=url;
 });
}
function galleryHTML(){
 const list=(db.gallery||[]).slice().sort((a,b)=>new Date(b.at||0)-new Date(a.at||0));
 return `<h2>صور وجداول</h2>
 <p class="note">صور وجداول تخص الخدمة، يراها الكل داخل التطبيق.</p>
 ${isPastor()?`<div class="card"><h3>إضافة صورة أو جدول</h3>
 <label>عنوان الصورة<input id="galleryTitle" maxlength="80" placeholder="مثال: جدول خدمة آحاد كانون الثاني"></label>
 <label>الصورة من الجهاز<input id="galleryFile" type="file" accept="image/*"></label>
 <div id="galleryChosen">${pendingGalleryFile?`<p class="note">الصورة المختارة: ${esc(pendingGalleryFile.name)} ✓ جاهزة للرفع.</p>${pendingGalleryPreview?`<img src="${esc(pendingGalleryPreview)}" alt="معاينة الصورة المختارة" style="max-width:100%;max-height:220px;border-radius:12px;display:block;margin:6px 0">`:''}<button class="small" id="clearGalleryFileBtn" type="button">إلغاء اختيار الصورة</button>`:''}</div>
 <p class="note">تُضغط الصورة تلقائيًا قبل الحفظ. الحد الأقصى ${MAX_GALLERY_ITEMS} صورة في المعرض، حتى لا تثقل المزامنة.</p>
 <p class="err" id="galleryErr" role="alert"></p>
 <button class="primary" id="addGalleryBtn">رفع الصورة</button></div>`:''}
 ${list.length?`<div class="galleryGrid">${list.map(g=>`<div class="card galleryItem">
  <img src="${safeImgSrc(g.dataUrl)}" alt="${esc(g.title)}" loading="lazy">
  <b>${esc(g.title)}</b><div class="sub">${fmtDate(g.at)}</div>
  ${isPastor()?`<label>تعديل العنوان<input id="galleryTitle-${esc(g.id)}" maxlength="80" value="${esc(g.title)}"></label>
  <div class="row"><button class="small" data-save-gallery="${esc(g.id)}">حفظ العنوان</button>
  <button class="danger small" data-del-gallery="${esc(g.id)}">حذف الصورة</button></div>`:''}
 </div>`).join('')}</div>`:'<p class="empty">لا صور بعد.</p>'}`;
}
function notificationsHTML(){
 const list=myNotifications().slice().reverse();const m=me();
 return `<h2>الإشعارات</h2>
 ${pastorKeyWarningHTML()}
 ${isPastor()?`<div class="card"><h3>إرسال إشعار</h3>
 <div class="targetField"><span class="targetLabel">إلى</span>${notifTargetOptions('nTarget',servicesList()[0])}</div>
 <p class="note">هنا الإرسال للخدمات فقط. للإرسال لعضو محدد، من قسم الأعضاء اضغط «إرسال إشعار» بجانب اسمه، وردّه يظهر لك فقط.</p>
 <label>النص<textarea id="nText" rows="3" maxlength="500"></textarea></label>
 ${pushKeySetupHTML('notif',true)}
 <p class="err" id="notifErr" role="alert"></p><button class="primary" id="sendNotif">إرسال الإشعار</button>
 ${lastPushResult?`<p class="${lastPushResult.ok?'sub':'err'}">نتيجة آخر إرسال فوري (${fmtDate(lastPushResult.at)}): ${esc(lastPushResult.text)}</p>`:''}</div>`:''}
 ${list.length?list.map(n=>{
  const replies=(n.replies||[]).filter(r=>isPastor()||r.memberId===db.session.id||r.memberId==='pastor');
  const editing=isPastor()&&editNotifId===n.id;
  return `<div class="card"><div class="row"><span class="badge gold">${esc(notifTargetLabel(n))}</span><span class="sub">${fmtDate(n.at)}</span></div>
  ${editing?`<div class="targetField"><span class="targetLabel">إلى</span>${notifTargetOptions('editTarget-'+esc(n.id),n.targetPersonId?'person:'+n.targetPersonId:n.target)}</div>
   <label>النص<textarea id="editText-${esc(n.id)}" rows="3" maxlength="500">${esc(n.text)}</textarea></label>
   <div class="row"><button class="primary" data-save-notif="${esc(n.id)}" style="width:auto">حفظ التعديل</button>
   <button class="small" data-cancel-notif="1">إلغاء</button></div>`
  :`<p>${esc(n.text)}</p>`}
  ${replies.length?`<div class="replies"><b class="sub">${isPastor()?'الردود ('+replies.length+')':'ردّي'}:</b>
   ${replies.map(r=>{
     const canEdit=isPastor()||r.memberId===db.session.id;
     const editingReply=canEdit&&editReplyId===r.id;
     return `<div class="reply"><b>${esc(r.name)}</b> <span class="sub">${fmtDate(r.at)}</span>
     ${editingReply?`<div class="replyBox"><input id="editReplyText-${esc(r.id)}" maxlength="300" value="${esc(r.text)}">
       <button class="small" data-save-reply="${esc(r.id)}" data-reply-notif="${esc(n.id)}">حفظ</button>
       <button class="small" data-cancel-reply="1">إلغاء</button></div>`
     :`<div>${esc(r.text)}</div>
       ${canEdit?`<span class="row"><button class="small" data-edit-reply="${esc(r.id)}">تعديل الرد</button>
       <button class="danger small" data-del-reply="${esc(r.id)}" data-reply-notif="${esc(n.id)}">حذف الرد</button></span>`:''}`}
     </div>`;
   }).join('')}</div>`:''}
  <div class="replyBox">
   <input id="reply-${esc(n.id)}" maxlength="300" placeholder="${isPastor()?'ردّ على الأعضاء…':'ردّ على الراعي…'}">
   <button class="small" data-reply="${esc(n.id)}">إرسال الرد</button>
  </div>
  ${isPastor()&&!editing?`<span class="row"><button class="small" data-edit-notif="${esc(n.id)}">تعديل الإشعار</button>
  <button class="danger small" data-del-notif="${esc(n.id)}" aria-label="حذف الإشعار">حذف</button></span>`:''}</div>`;
 }).join(''):'<p class="empty">لا إشعارات بعد.</p>'}`;
}
function roleBadge(x){return '<span class="badge'+((x.isPastor||x.title==='راعٍ')?' gold':'')+'">الصفة: '+esc(x.title||'عضو خادم')+'</span>'}
let pendingMemberInvite=null; // دعوة العضو بالرمز المؤقت من راعيه، بالذاكرة فقط
async function requestMemberInvite(x){
 const res=await gateway({action:'pastor-issue-member-temp-code',memberId:x.id,code:x.code});
 if(!res.ok){toast(res.detail||'تعذّر إصدار الرمز المؤقت للعضو.','err');return false}
 pendingMemberInvite={memberId:x.id,name:x.name,text:memberTempText(res.church,res)};
 toast('أُصدر الرمز المؤقت للعضو. انسخ الدعوة الآن؛ تظهر مرة واحدة فقط.');
 return true;
}
function memberInviteHTML(){
 if(!pendingMemberInvite)return '';
 return `<div class="card gold-bg"><h3>دعوة ${esc(pendingMemberInvite.name)} إلى كنيستك</h3>
 <p class="note">الرمز المؤقت يظهر مرة واحدة فقط وينتهي بعد 72 ساعة. انسخ الدعوة أو شاركها مع العضو الآن؛ يدخل مرة واحدة ثم يعيّن رمزه الشخصي بنفسه.</p>
 <textarea id="pendingMemberInviteText" rows="16" readonly>${esc(pendingMemberInvite.text)}</textarea>
 <div class="row"><button class="primary" id="copyMemberInviteBtn">نسخ الدعوة</button><button id="shareMemberInviteBtn">مشاركة الدعوة</button><button class="danger small" id="closeMemberInviteBtn">أغلقها نهائيًا</button></div></div>`;
}
function bindMemberInvite(){
 const copy=document.getElementById('copyMemberInviteBtn');
 if(copy)copy.onclick=()=>{if(pendingMemberInvite)copyText(pendingMemberInvite.text,'نُسخت الدعوة، الصقها وأرسلها إلى العضو الآن؛ لن تظهر مجددًا.')};
 const share=document.getElementById('shareMemberInviteBtn');
 if(share)share.onclick=async()=>{
  if(!pendingMemberInvite)return;
  if(navigator.share){try{await navigator.share({title:'دعوة إلى تطبيق عند قدمي يسوع',text:pendingMemberInvite.text});return}catch(e){if(e&&e.name==='AbortError')return}}
  copyText(pendingMemberInvite.text,'نُسخت الدعوة، الصقها وأرسلها إلى العضو الآن؛ لن تظهر مجددًا.');
 };
 const close=document.getElementById('closeMemberInviteBtn');
 if(close)close.onclick=()=>{pendingMemberInvite=null;render();toast('أُغلقت الدعوة نهائيًا؛ الرمز المؤقت لا يظهر بعد الآن، وأصدر جديدًا عند الحاجة.')};
}
function searchBoxHTML(){return `<label>بحث بالاسم<input id="searchInput" placeholder="اكتب اسم العضو…" autocomplete="off"></label>`}
let notifyMemberId=null;
function membersHTML(){
 return `<h2>الأعضاء (${db.members.length})</h2>${memberInviteHTML()}<p class="note"><span class="presence online"><span class="dot"></span>متصل الآن: ${onlineCount()}</span></p>
 ${db.pastor?`<div class="card"><div class="row"><b>${esc(db.pastor.name)}</b><span class="badge gold">الصفة: راعٍ</span></div><div class="sub">${presenceHTML(db.pastor)}</div><div class="sub">رقم التعريف: ${esc(db.pastor.code)}</div></div>`:''}
 ${db.members.length>5?searchBoxHTML():''}
 <button class="primary" id="addMember">إضافة عضو خادم</button><p class="note">تقدر تضيف أعضاء خادمين فقط؛ صفة الراعي من الأخ صموئيل سمعان وحده، ورمزك تغيّره بنفسك من الإعدادات. أنت تصدر الرمز المؤقت لأعضاء كنيستك فقط: عند إضافة عضو أو الضغط على «إصدار رمز مؤقت» بجانب اسمه تظهر دعوة جاهزة باسم كنيستك ورابطها الخاص ترسلها إليه، فيدخل مرة واحدة ثم يعيّن رمزه الشخصي بنفسه. لا تقدر إعطاء التطبيق لكنيسة أخرى؛ الكنيسة الثانية تأخذ التطبيق باسمها من المؤسس فقط.</p>
 ${db.members.map(x=>`<div class="card searchable" data-name="${esc(x.name)}"><div class="row"><b>${esc(x.name)}</b><span>${roleBadge(x)} <span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></span></div>
 <div class="sub">${presenceHTML(x)}</div>
 <div class="sub">رقم التعريف: ${esc(x.code)} · الرمز: يختاره العضو بنفسه ولا يظهر للراعي</div>
 <div class="sub">الخدمات: ${x.services.length?x.services.map(esc).join('، '):'—'}</div>
 <div class="row"><button class="small" data-notify-member="${esc(x.id)}">إرسال إشعار</button><button class="small" data-invite="${esc(x.id)}">إصدار رمز مؤقت</button><button class="small" data-edit="${esc(x.id)}">تعديل</button><button class="danger small" data-del="${esc(x.id)}" aria-label="حذف ${esc(x.name)}">حذف</button></div>${notifyMemberId===x.id?`<div class="replyBox"><input id="notifyText-${esc(x.id)}" maxlength="500" placeholder="نص الإشعار إلى ${esc(x.name)}…"><button class="small primary" data-send-member-notif="${esc(x.id)}">إرسال</button><button class="small" data-cancel-member-notif="1">إلغاء</button></div><p class="note">إشعار خاص لا يراه إلا أنت و${esc(x.name)}، ويقدر يردّ عليه وردّه يظهر لك فقط.</p>`:' '}</div>`).join('')||'<p class="empty">لا أعضاء بعد.</p>'}`;
}
function memberFormHTML(id){
 const x=id?db.members.find(m=>m.id===id):null;
 if(id&&!x)return `${backBtn()}<p class="empty">هذا العضو لم يعد موجودًا.</p>`;
 const preset=stack[stack.length-1].presetService;
 return `${backBtn()}<h2>${x?'تعديل عضو خادم':'إضافة عضو خادم'}</h2>
 <p class="note">حدّد صفة الشخص الذي يخدم معك. بعد الحفظ تقدر إصدار رمز مؤقت له من عندك وإرسال دعوته باسم كنيستك، ومن صفته «راعٍ» يتمتع بصلاحياتك الأساسية نفسها.</p>
 <label>الاسم<input id="mName" maxlength="60" value="${x?esc(x.name):''}"></label>
 <label>رقم التعريف<input id="mCode" inputmode="numeric" maxlength="20" value="${x?esc(x.code):''}"></label>
 <h3>الصفة</h3>
 <div class="row" id="mTitleRow" style="flex-wrap:wrap;justify-content:flex-start">${['راعٍ','مساعد الراعي','معلم مدارس أحد','شماس','خادم','عضو خادم'].map(t=>`<button type="button" class="small mTitleBtn" data-title="${t}" style="${(x&&x.title===t)||(!x&&t==='عضو خادم')?'background:var(--brand);color:#fff;font-weight:700':''}">${t}</button>`).join('')}</div>
 <label>أو صفة أخرى<input id="mTitleCustom" maxlength="40" placeholder="اكتب الصفة إن لم تكن أعلاه" value="${x&&x.title&&!['راعٍ','مساعد الراعي','معلم مدارس أحد','شماس','خادم','عضو خادم'].includes(x.title)?esc(x.title):''}"></label>
 <input type="hidden" id="mTitle" value="${x&&x.title?esc(x.title):'عضو خادم'}">
 <p class="note">من تختار صفته «راعٍ» يتمتع بصلاحيات الراعي الأساسية نفسها داخل كنيستك.</p>
 <h3>الخدمات</h3>
 ${servicesList().map(s=>`<label class="check"><input type="checkbox" class="mSvc" value="${esc(s)}" ${(x&&x.services.includes(s))||s===preset?'checked':''}> ${esc(s)}</label>`).join('')}
 <p class="err" id="formErr" role="alert"></p><button class="primary" id="saveMember">حفظ</button>`;
}
function joinedHTML(){
 const joined=db.members.filter(x=>x.joinedAt),notYet=db.members.filter(x=>!x.joinedAt);
 const today=new Date();const todayStr=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
 const card=x=>{
  const duties=dutyResponsesOf(x.id).filter(d=>d.date>=todayStr);
  return `<div class="card searchable" data-name="${esc(x.name)}"><div class="row"><b>${esc(x.name)}</b><span>${roleBadge(x)} <span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></span></div>
  <div class="sub">${presenceHTML(x)}</div>
  <div class="sub">رقم التعريف: ${esc(x.code)}</div>
  <div class="sub">أول دخول: ${fmtDate(x.joinedAt)} · آخر دخول: ${fmtDate(x.lastLogin)}</div>
  <div class="sub">الخدمات: ${x.services.length?x.services.map(esc).join('، '):'—'}</div>
  ${duties.length?`<div class="sub"><b>مناسباته القادمة وردوده:</b>${duties.map(d=>`<div class="row"><span>${dateLabel(d.date)} — ${esc(d.role)}</span>${respBadge(d.resp)}</div>`).join('')}</div>`:''}
  </div>`;
 };
 return `<h2>المنضمون</h2>
 <div class="stats"><div class="card stat"><b>${db.members.length}</b><span>مسجّل</span></div>
 <div class="card stat"><b>${joined.length}</b><span>انضم ودخل</span></div>
 <div class="card stat"><b>${notYet.length}</b><span>لم ينضم بعد</span></div>
 <div class="card stat"><b>${onlineCount()}</b><span>متصل الآن</span></div></div>
 ${db.members.length>5?searchBoxHTML():''}
 <h3>انضموا فعليًا (${joined.length})</h3>${joined.map(card).join('')||'<p class="empty">لا أحد بعد.</p>'}
 <h3>مسجّلون ولم ينضموا بعد (${notYet.length})</h3>${notYet.map(card).join('')||'<p class="empty">الكل انضم.</p>'}`;
}
function settingsHTML(){
 const m=me();
 const standalone=window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches;
 return `<h2>الإعدادات</h2>${securityStatementHTML()}<div class="card"><b>${esc(m.name)}</b><div class="sub">الصفة: ${isPastor()?'راعٍ':'عضو'} · رقم التعريف: ${esc(m.code)}</div>
 ${!isPastor()?`<div class="sub">خدماتي: ${m.services.length?m.services.map(esc).join('، '):'—'}</div>`:''}
 <div class="sub">${presenceHTML(m)}</div></div>
 ${appUpdatePanelHTML()}${pushSettingsHTML()}
 ${isPastor()?`<div class="card"><h3>بيانات الكنيسة (للراعي)</h3>
 <div class="sub">البلد: ${esc(db.settings.country||'—')} · المدينة: ${esc(db.settings.city||'—')}</div>
 <div class="sub">الكنيسة: ${esc(churchName())}</div>
 <div class="sub">رمز الكنيسة للأعضاء: ${esc(churchCtx?churchCtx.churchCode:'')}</div>
 <div class="sub">رابط كنيستك الخاص: <span dir="ltr">${esc(currentChurchLink())}</span></div>
 <p class="note">شارك رابط كنيستك فقط مع أعضاء فريق خدمتك، لا الرابط العام؛ فهو يفتح على اسم كنيستك وحدها.</p>
 <div class="row"><button class="small" id="shareChurchLinkBtn">مشاركة رابط الكنيسة</button><button class="small" id="copyChurchLinkBtn">نسخ رابط الكنيسة</button></div>
 <p class="note">بيانات الكنيسة الوصفية يحددها الأخ صموئيل سمعان عند تفعيلها، ولا تُغيَّر من هنا؛ لكن بيانات كنيستك الداخلية مغلقة عليه بعد التسليم، ورمزك تغيّره بنفسك من قسم «تغيير الرمز الشخصي» أدناه فلا يقدر رؤيته ولا إعادة ضبطه. أعضاء كنيستك تصدر لهم الرمز المؤقت أنت من قسم الأعضاء؛ ولتعديل البيانات الوصفية أو تطبيق لكنيسة أخرى تواصل مع المؤسس من قسم «تواصل معنا»، فالكنيسة الثانية تأخذ التطبيق باسمها منه فقط.</p>
 <button class="primary" id="exportPdfBtn">تصدير الخدمات والخدام PDF</button></div>`:''}
 ${themeHTML()}
 <div class="card"><h3>تغيير الرمز الشخصي</h3>
 <label>الرمز الحالي<input id="curPin" type="password" maxlength="30" autocomplete="off"></label>
 <label>الرمز الجديد<input id="newPin" type="password" maxlength="30" autocomplete="off"></label>
 <p class="err" id="pinErr" role="alert"></p><p class="note" id="pinOk" role="status" style="font-weight:700"></p>
 <button class="primary" id="changePinBtn">تغيير الرمز</button></div>
 ${standalone?'<p class="note">التطبيق مثبّت على هذا الجهاز.</p>':`<button class="primary" id="installBtn">تثبيت التطبيق على الشاشة الرئيسية</button><p class="note" id="installNote"></p>`}
 <p class="note">جلستك تبقى مسجلة على هذا الجهاز عند إعادة فتح التطبيق، ولا تنتهي إلا بهذا الزر الذي يلغيها من الخادم فورًا.</p><button class="danger" id="logoutBtn">تسجيل خروج</button>`;
}
function servicesPdfHTML(){
 const rows=db.services.map(svc=>{
  const list=db.members.filter(x=>x.services.includes(svc.name));
  return `<tr><td>${esc(svc.name)}</td><td>${list.length}</td><td>${list.map(x=>esc(x.name)).join('، ')||'—'}</td></tr>`;
 }).join('');
 return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>خدمات وخدام ${esc(churchName())}</title>
 <style>body{font-family:system-ui,Tahoma,sans-serif;color:#16233a;margin:32px}h1{text-align:center}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:10px;text-align:right}th{background:#0b2440;color:#fff}.sub{text-align:center;color:#555}</style></head>
 <body><h1>عند قدمي يسوع</h1><p class="sub">${esc(churchName())}${churchPlace()?' — '+esc(churchPlace()):''}</p>
 <p class="sub">الراعي: ${esc(db.pastor?db.pastor.name:'')} · ${versionStamp()}</p>
 <h2>الخدمات والخدام</h2><table><thead><tr><th>الخدمة</th><th>العدد</th><th>الخدام</th></tr></thead><tbody>${rows}</tbody></table>
 <p class="sub">طلب التطبيق يتم من الأخ صموئيل سمعان</p></body></html>`;
}
function exportServicesPDF(){
 if(!isPastor())return;
 const w=window.open('','_blank');
 if(!w){toast('حجب المتصفح نافذة التصدير. اسمح بالنوافذ المنبثقة لهذا الموقع وحاول مجددًا.','err');return}
 w.document.open();w.document.write(servicesPdfHTML());w.document.close();
 w.focus();setTimeout(()=>{try{w.print()}catch(e){}},400);
 toast('فُتحت صفحة الخدمات والخدام؛ اختر «حفظ كـ PDF» من الطباعة.');
}
async function renameService(svc,newName,btn){
 newName=(newName||'').trim();
 if(!newName){toast('اكتب اسم الخدمة أولًا.','err');return false}
 await syncFromRemote();
 const curSvc=db.services.find(x=>x.id===svc.id);
 if(!curSvc){toast('هذه الخدمة لم تعد موجودة.','warn');render();return false}
 if(db.services.some(x=>x.id!==svc.id&&x.name===newName)){toast('يوجد خدمة بهذا الاسم من قبل.','err');render(true);return false}
 const oldName=curSvc.name;
 if(oldName===newName){toast('الاسم كما هو، لا تغيير.');return true}
 curSvc.name=newName;curSvc._u=nowISO();
 if(!db.settings.roleServices)db.settings.roleServices={};
 ROLES.forEach(role=>{if(roleServiceName(role)===oldName)db.settings.roleServices[role]=newName});
 db.settings._u=nowISO();
 db.members.forEach(m=>{if(m.services.includes(oldName)){m.services=m.services.map(s=>s===oldName?newName:s);m._u=nowISO()}});
 db.notifications.forEach(n=>{if(n.target===oldName){n.target=newName;n._u=nowISO()}});
 await saveAndReport(btn,'تم تعديل اسم الخدمة إلى «'+newName+'».');
 return true;
}
async function deleteService(svc,btn){
 await syncFromRemote();
 const curSvc=db.services.find(x=>x.id===svc.id);
 if(!curSvc){toast('هذه الخدمة لم تعد موجودة.','warn');render();return false}
 if(!confirm('حذف خدمة «'+curSvc.name+'»؟ سيُزال أعضاؤها منها، وتبقى الإشعارات القديمة محفوظة.'))return false;
 db.services=db.services.filter(x=>x.id!==svc.id);
 db.deletedServices.push({id:svc.id,at:nowISO()});
 db.members.forEach(m=>{if(m.services.includes(curSvc.name)){m.services=m.services.filter(s=>s!==curSvc.name);m._u=nowISO()}});
 await saveAndReport(btn,'تم حذف الخدمة.');
 return true;
}
function bind(cur){
 const contactRetry=document.getElementById('contactRetryBtn');
 if(contactRetry)contactRetry.onclick=()=>{founderContactState='idle';loadFounderContact();render(true)};
 document.querySelectorAll('[data-go-push-settings]').forEach(el=>el.onclick=()=>{
  goTab('settings');
  setTimeout(()=>{const k=document.getElementById('pushRestKey-settings');if(k){k.scrollIntoView({block:'center'});k.focus()}},60);
 });
 const b=document.getElementById('backBtn');if(b)b.onclick=back;
 const bb=document.getElementById('backBtnBottom');if(bb)bb.onclick=back;
 const gs=document.getElementById('globalSearchInput');
 if(gs)gs.oninput=()=>{searchQuery=gs.value;render(true);const n=document.getElementById('globalSearchInput');if(n){n.focus();try{n.setSelectionRange(n.value.length,n.value.length)}catch(e){}}};
 document.querySelectorAll('[data-service]').forEach(el=>el.onclick=()=>nav('service',{name:el.dataset.service}));
 const addSvcBtn=document.getElementById('addServiceBtn');
 if(addSvcBtn)addSvcBtn.onclick=()=>guard('addService',addSvcBtn,async()=>{
  const name=document.getElementById('newServiceName').value.trim();
  if(!name){toast('اكتب اسم الخدمة أولًا.','err');return}
  await syncFromRemote();
  if(servicesList().includes(name)){toast('يوجد خدمة بهذا الاسم من قبل.','err');render(true);return}
  db.services.push({id:uid(),name:name,_u:nowISO()});
  await saveAndReport(addSvcBtn,'تمت إضافة خدمة «'+name+'».');render();
 });
 document.querySelectorAll('[data-edit-service]').forEach(el=>el.onclick=()=>{
  const svc=db.services.find(x=>x.id===el.dataset.editService);
  if(svc)nav('service',{name:svc.name});
 });
 document.querySelectorAll('[data-del-service]').forEach(el=>el.onclick=()=>guard('delSvc'+el.dataset.delService,el,async()=>{
  const svc=db.services.find(x=>x.id===el.dataset.delService);
  if(svc&&await deleteService(svc,el))render();
 }));
 const saveSvc=document.getElementById('saveServiceBtn');
 if(saveSvc)saveSvc.onclick=()=>guard('saveService',saveSvc,async()=>{
  const svc=db.services.find(x=>x.name===cur.name);
  if(!svc){toast('هذه الخدمة لم تعد موجودة.','warn');back();return}
  const newName=document.getElementById('editServiceName').value;
  if(await renameService(svc,newName,saveSvc)){stack[stack.length-1]={screen:'service',name:newName.trim()};render()}
 });
 const delSvc=document.getElementById('delServiceBtn');
 if(delSvc)delSvc.onclick=()=>guard('delService',delSvc,async()=>{
  const svc=db.services.find(x=>x.name===cur.name);
  if(svc&&await deleteService(svc,delSvc))back();
 });
 const search=document.getElementById('searchInput');
 if(search){
  const applySearch=()=>{
   const q=search.value.trim();
   document.querySelectorAll('.searchable').forEach(card=>{card.style.display=(!q||card.dataset.name.includes(q))?'':'none'});
  };
  search.oninput=applySearch;applySearch();
 }
 bindMemberInvite();
 document.querySelectorAll('.mTitleBtn').forEach(b=>b.onclick=()=>{document.getElementById('mTitle').value=b.dataset.title;document.getElementById('mTitleCustom').value='';document.querySelectorAll('.mTitleBtn').forEach(o=>{o.style.background=o===b?'var(--brand)':'';o.style.color=o===b?'#fff':'';o.style.fontWeight=o===b?'700':''})});
 const add=document.getElementById('addMember');if(add)add.onclick=()=>nav('memberForm',{});
 const addSvc=document.getElementById('addToService');if(addSvc)addSvc.onclick=()=>nav('memberForm',{presetService:cur.name});
 document.querySelectorAll('[data-invite]').forEach(el=>el.onclick=()=>guard('invite'+el.dataset.invite,el,async()=>{
  const x=db.members.find(m=>m.id===el.dataset.invite);
  if(!x)return;
  if(!confirm('إصدار رمز مؤقت لـ«'+x.name+'» من عندك؟ سيلغي أي رمز مؤقت سابق له وكل جلساته، ويظهر مرة واحدة وينتهي بعد 72 ساعة.'))return;
  await syncFromRemote();
  const x2=db.members.find(m=>m.id===el.dataset.invite);
  if(!x2){toast('هذا العضو لم يعد موجودًا.','err');render();return}
  if(await requestMemberInvite(x2))render(true);
 }));
 document.querySelectorAll('[data-edit]').forEach(el=>el.onclick=()=>nav('memberForm',{id:el.dataset.edit}));
 document.querySelectorAll('[data-del]').forEach(el=>el.onclick=()=>guard('del'+el.dataset.del,el,async()=>{
  const target=db.members.find(x=>x.id===el.dataset.del);
  if(!target){render();return}
  if(db.session&&db.session.id===target.id){toast('لا تقدر حذف نفسك. اطلب من راعٍ آخر حذفك.','err');return}
  if(!confirm('حذف «'+target.name+'»؟ سيُحذف من الخدمات والمناسبات.'))return;
  await syncFromRemote();
  db.members=db.members.filter(x=>x.id!==el.dataset.del);
  db.deletedMembers.push({id:el.dataset.del,at:nowISO()});
  Object.values(db.schedule.months).flat().forEach(r=>{
   ROLES.forEach(role=>{if(r.assignments[role]===el.dataset.del){r.assignments[role]='';if(r.responses)delete r.responses[role];r._u=nowISO()}});
  });
  await saveAndReport(el,'تم حذف العضو.');render();
 }));
 const saveM=document.getElementById('saveMember');
 if(saveM)saveM.onclick=()=>guard('saveMember',saveM,async()=>{
  const name=document.getElementById('mName').value.trim(),code=document.getElementById('mCode').value.trim();const title=document.getElementById('mTitleCustom').value.trim()||document.getElementById('mTitle').value||'عضو خادم';const isPastorTitle=title==='راعٍ';
  const services=Array.from(document.querySelectorAll('.mSvc:checked')).map(c=>c.value);
  const err=document.getElementById('formErr');
  if(!name||!code){err.textContent='املأ الاسم ورقم التعريف.';toast(err.textContent,'err');return}
  await syncFromRemote();
  const dup=db.members.find(x=>x.code===code&&x.id!==cur.id)||(db.pastor&&db.pastor.code===code);
  if(dup){render(true);const e2=document.getElementById('formErr');if(e2)e2.textContent='رقم التعريف مستعمل من قبل.';toast('رقم التعريف مستعمل من قبل.','err');return}
  let memberId=cur.id;const isNew=!cur.id;
  if(cur.id){
   const x=db.members.find(m=>m.id===cur.id);
   if(!x){toast('هذا الشخص لم يعد موجودًا.','err');back();return}
   Object.assign(x,{name:name,code:code,title:title,isPastor:isPastorTitle,role:isPastorTitle?'pastor':'member',services:services,_u:nowISO()});
  }else{
   memberId=uid();
   db.members.push({id:memberId,name:name,code:code,title:title,isPastor:isPastorTitle,role:isPastorTitle?'pastor':'member',services:services,joinedAt:null,lastLogin:null,lastSeen:null,presenceAt:null,notifSeenAt:null,_u:nowISO()});
  }
  const ok=await saveAndReport(saveM,isNew?'تمت إضافة الشخص. أصدر رمزه المؤقت الآن.':'تم حفظ تعديل العضو.');
  if(isNew&&ok){
   const person=db.members.find(m=>m.id===memberId);
   if(person&&await requestMemberInvite(person))toast('انسخ الدعوة الظاهرة الآن وأرسلها إليه.');
  }
  back();
 });
 const month=document.getElementById('monthInput');
 if(month)month.onchange=async()=>{
  if(!validMonth(month.value)){toast('اختر شهرًا صحيحًا.','err');render(true);return}
  viewMonth=month.value;monthRows(viewMonth);
  if(isPastor()){
   db.schedule.month=viewMonth;db.schedule._u=nowISO();
   await saveAndReport(null,'تم تغيير شهر المناسبات إلى '+monthLabel(viewMonth)+'.');
  }
  render();
 };
 document.querySelectorAll('select[data-row]').forEach(sel=>sel.onchange=()=>guard('duty'+sel.dataset.row+sel.dataset.role,null,async()=>{
  const monthKey=shownMonth();const rows=monthRows(monthKey);
  const row=rows[+sel.dataset.row];if(!row)return;
  const newId=sel.value;
  if(newId){
   const dupRole=ROLES.find(r=>r!==sel.dataset.role&&row.assignments[r]===newId);
   if(dupRole){
    toast(memberName(newId)+' معيّن أصلًا في '+dupRole+' في هذا الأحد، فلا يُكرَّر في خدمتين في اليوم نفسه.','err');
    render();return;
   }
  }
  await syncFromRemote();
  const row2=monthRows(monthKey)[+sel.dataset.row];
  row2.assignments[sel.dataset.role]=newId;
  if(row2.responses)delete row2.responses[sel.dataset.role];
  row2._u=nowISO();db.schedule._u=nowISO();
  await saveAndReport(null,newId?'تم حفظ تعيين المناسبة.':'تم إخلاء هذه المناسبة.');
  render(true);
 }));
 document.querySelectorAll('[data-duty]').forEach(el=>el.onclick=()=>guard('resp'+el.dataset.row+el.dataset.role,el,async()=>{
  const monthKey=shownMonth();
  const reasonEl=document.getElementById('reason-'+el.dataset.row+'-'+el.dataset.role);
  const reason=el.dataset.duty==='apologized'?(reasonEl?reasonEl.value.trim():''):'';
  await syncFromRemote();
  const row=monthRows(monthKey)[+el.dataset.row];
  if(!row||row.assignments[el.dataset.role]!==db.session.id){
   toast('هذه المناسبة لم تعد معيّنة لك.','warn');render();return;
  }
  if(!row.responses)row.responses={};
  const dutyAt=nowISO();
  row.responses[el.dataset.role]={memberId:db.session.id,status:el.dataset.duty,reason:reason,at:dutyAt};
  row._u=dutyAt;
  const dutyMember=me();
  const dutyReq=queuePushRequest('duty-response',{sourceId:monthKey+'-'+row.date+'-'+el.dataset.role+'-'+db.session.id+'-'+dutyAt,
   dutyMonth:monthKey,dutyDate:row.date,dutyRole:el.dataset.role,
   fromMemberId:db.session.id,fromName:dutyMember?dutyMember.name:'',
   text:'ردّ '+(dutyMember?dutyMember.name:'عضو')+' على مناسبة '+dateLabel(row.date)+' ('+el.dataset.role+'): '+(el.dataset.duty==='confirmed'?'تأكيد الحضور ✓':'اعتذار'+(reason?' — '+reason:''))});
  await saveAndReport(el,el.dataset.duty==='confirmed'?'تم تأكيد حضورك، وصل الرد إلى الراعي.':'تم إرسال اعتذارك إلى الراعي.');
  const dutyRelay=await notifyPastorOfMemberAction(dutyReq);
  if(!dutyRelay.ok)toast('حُفظ ردّك، وإشعار الراعي الفوري منتظر وسيُعاد تلقائيًا'+(dutyRelay.notDeployed?' بعد نشر الوسيط الخادمي':'')+'.','warn');
  render(true);
 }));
 document.querySelectorAll('[data-notify-member]').forEach(el=>el.onclick=()=>{notifyMemberId=el.dataset.notifyMember;render(true);const i=document.getElementById('notifyText-'+notifyMemberId);if(i)i.focus()});
 document.querySelectorAll('[data-cancel-member-notif]').forEach(el=>el.onclick=()=>{notifyMemberId=null;render(true)});
 document.querySelectorAll('[data-send-member-notif]').forEach(el=>el.onclick=()=>guard('sendMemberNotif'+el.dataset.sendMemberNotif,el,async()=>{
  const input=document.getElementById('notifyText-'+el.dataset.sendMemberNotif);
  const text=input?input.value.trim():'';
  if(!text){toast('اكتب نص الإشعار أولًا.','err');if(input)input.focus();return}
  await syncFromRemote();
  const person=db.members.find(x=>x.id===el.dataset.sendMemberNotif);
  if(!person){toast('هذا العضو لم يعد موجودًا.','err');notifyMemberId=null;render(true);return}
  const nowN=nowISO();const notifId=uid();
  db.notifications.push({id:notifId,target:'شخص محدد',targetPersonId:person.id,text:text,at:nowN,_u:nowN,replies:[]});
  const notifReq=queuePushRequest('pastor-notification',{sourceId:notifId,notificationId:notifId,text:text});
  notifyMemberId=null;
  await saveAndReport(el,'تم إرسال الإشعار إلى '+person.name+' بنجاح.');
  const pushRes=await deliverPushRequest(notifReq,'للشخص المحدد');
  toast(lastPushResult.text,pushRes.ok?'ok':'warn');
  render();
 }));
 const send=document.getElementById('sendNotif');
 if(send)send.onclick=()=>guard('sendNotif',send,async()=>{
  const text=document.getElementById('nText').value.trim();
  const target=notifTargetValue('nTarget');
  const nerr=document.getElementById('notifErr');
  if(!text){if(nerr)nerr.textContent='اكتب نص الإشعار أولًا.';toast('اكتب نص الإشعار أولًا.','err');return}
  await syncFromRemote();
  let targetPersonId=null,personCode=null;
  if(target.startsWith('person:')){
   targetPersonId=target.slice(7);
   const person=db.members.find(x=>x.id===targetPersonId);
   if(!person){toast('هذا الشخص لم يعد موجودًا.','err');render(true);return}
   personCode=person.code;
  }
  const nowN=nowISO();
  const notifId=uid();
  db.notifications.push({id:notifId,target:targetPersonId?'شخص محدد':target,targetPersonId:targetPersonId,text:text,at:nowN,_u:nowN,replies:[]});
  const notifReq=queuePushRequest('pastor-notification',{sourceId:notifId,notificationId:notifId,text:text});
  await saveAndReport(send,targetPersonId?'تم إرسال الإشعار الخاص بنجاح.':'تم إرسال الإشعار بنجاح.');
  const destLabel=targetPersonId?'للشخص المحدد':target==='الكل'?'للكل':'لخدمة «'+target+'»';
  const pushRes=await deliverPushRequest(notifReq,destLabel);
  toast(lastPushResult.text,pushRes.ok?'ok':'warn');
  render();
 });
 document.querySelectorAll('[data-reply]').forEach(el=>el.onclick=()=>guard('reply'+el.dataset.reply,el,async()=>{
  const input=document.getElementById('reply-'+el.dataset.reply);
  const text=input?input.value.trim():'';
  if(!text){toast('اكتب الرد أولًا.','err');if(input)input.focus();return}
  await syncFromRemote();
  const n=db.notifications.find(x=>x.id===el.dataset.reply);
  if(!n){toast('هذا الإشعار لم يعد موجودًا.','warn');render();return}
  const m=me();
  if(!n.replies)n.replies=[];
  const nowR=nowISO();const replyId=uid();
  n.replies.push({id:replyId,memberId:isPastor()?'pastor':db.session.id,name:isPastor()?m.name+' (الراعي)':m.name,text:text,at:nowR,_u:nowR});
  const pastorReq=isPastor()?null:queuePushRequest('member-reply',{sourceId:replyId,notificationId:n.id,
   fromMemberId:db.session.id,fromName:m.name,text:'ردّ '+m.name+': '+text});
  const replyReq=isPastor()?queuePushRequest('pastor-reply',{sourceId:replyId,notificationId:n.id,text:'ردّ الراعي: '+text}):null;
  await saveAndReport(el,'تم إرسال الرد بنجاح.');
  if(pastorReq){
   const relay=await notifyPastorOfMemberAction(pastorReq);
   toast(relay.ok?'وصل ردّك، وأُرسل إشعار فوري إلى الراعي ✓':'حُفظ ردّك، وإشعار الراعي الفوري منتظر وسيُعاد تلقائيًا'+(relay.notDeployed?' بعد نشر الوسيط الخادمي':'')+'.',relay.ok?'ok':'warn');
  }
  if(replyReq){
   const rDest=n.targetPersonId?'للشخص المحدد':n.target==='الكل'?'للكل':'لخدمة «'+n.target+'»';
   await deliverPushRequest(replyReq,'بردّ الراعي '+rDest);
   toast(lastPushResult.text,lastPushResult.ok?'ok':'warn');
  }
  render(true);
 }));
 document.querySelectorAll('[data-reply]').forEach(el=>{
  const input=document.getElementById('reply-'+el.dataset.reply);
  if(input)input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();el.click()}});
 });
 document.querySelectorAll('[data-del-notif]').forEach(el=>el.onclick=()=>guard('delNotif'+el.dataset.delNotif,el,async()=>{
  if(!confirm('حذف هذا الإشعار وردوده؟'))return;
  await syncFromRemote();
  db.notifications=db.notifications.filter(n=>n.id!==el.dataset.delNotif);
  db.deletedNotifs.push({id:el.dataset.delNotif,at:nowISO()});removePendingPush(el.dataset.delNotif);
  if(!Array.isArray(db.deletedPushRequests))db.deletedPushRequests=[];
  (db.pushRequests||[]).filter(x=>x.notificationId===el.dataset.delNotif&&x.status!=='sent')
   .forEach(x=>db.deletedPushRequests.push({id:x.id,at:nowISO()}));
  db.pushRequests=(db.pushRequests||[]).filter(x=>x.notificationId!==el.dataset.delNotif||x.status==='sent');
  if(editNotifId===el.dataset.delNotif)editNotifId=null;
  await saveAndReport(el,'تم حذف الإشعار.');render();
 }));
 document.querySelectorAll('[data-edit-notif]').forEach(el=>el.onclick=()=>{editNotifId=el.dataset.editNotif;render(true)});
 document.querySelectorAll('[data-cancel-notif]').forEach(el=>el.onclick=()=>{editNotifId=null;render(true)});
 document.querySelectorAll('[data-save-notif]').forEach(el=>el.onclick=()=>guard('saveNotif'+el.dataset.saveNotif,el,async()=>{
  const id=el.dataset.saveNotif;
  const text=document.getElementById('editText-'+id).value.trim();
  const target=notifTargetValue('editTarget-'+id);
  if(!text){toast('اكتب نص الإشعار أولًا.','err');return}
  await syncFromRemote();
  const n=db.notifications.find(x=>x.id===id);
  if(!n){toast('هذا الإشعار لم يعد موجودًا.','warn');editNotifId=null;render();return}
  n.text=text;
  if(target.startsWith('person:')){n.targetPersonId=target.slice(7);n.target='شخص محدد'}
  else{n.targetPersonId=null;n.target=target}
  n._u=nowISO();editNotifId=null;
  const pend=getPendingPush().find(x=>x.id===id);
  if(pend){const pp=n.targetPersonId?db.members.find(x=>x.id===n.targetPersonId):null;queuePendingPush({id:id,target:n.targetPersonId?'person:'+n.targetPersonId:n.target,text:n.text,personCode:pp?pp.code:null,destLabel:n.targetPersonId?'للشخص المحدد':n.target==='الكل'?'للكل':'لخدمة «'+n.target+'»'})}
  await saveAndReport(el,'تم تعديل الإشعار.');render(true);
 }));
 document.querySelectorAll('[data-edit-reply]').forEach(el=>el.onclick=()=>{editReplyId=el.dataset.editReply;render(true)});
 document.querySelectorAll('[data-cancel-reply]').forEach(el=>el.onclick=()=>{editReplyId=null;render(true)});
 document.querySelectorAll('[data-save-reply]').forEach(el=>el.onclick=()=>guard('saveReply'+el.dataset.saveReply,el,async()=>{
  const nid=el.dataset.replyNotif,rid=el.dataset.saveReply;
  const text=document.getElementById('editReplyText-'+rid).value.trim();
  if(!text){toast('اكتب نص الرد أولًا.','err');return}
  await syncFromRemote();
  const n=db.notifications.find(x=>x.id===nid);
  const r=n&&(n.replies||[]).find(x=>x.id===rid);
  if(!r){toast('هذا الرد لم يعد موجودًا.','warn');editReplyId=null;render();return}
  if(!isPastor()&&r.memberId!==db.session.id){toast('لا تقدر تعديل رد غيرك.','err');return}
  r.text=text;r._u=nowISO();editReplyId=null;
  await saveAndReport(el,'تم تعديل الرد.');render(true);
 }));
 document.querySelectorAll('[data-del-reply]').forEach(el=>el.onclick=()=>guard('delReply'+el.dataset.delReply,el,async()=>{
  const nid=el.dataset.replyNotif,rid=el.dataset.delReply;
  if(!confirm('حذف هذا الرد؟'))return;
  await syncFromRemote();
  const n=db.notifications.find(x=>x.id===nid);
  const r=n&&(n.replies||[]).find(x=>x.id===rid);
  if(!r){toast('هذا الرد لم يعد موجودًا.','warn');render();return}
  if(!isPastor()&&r.memberId!==db.session.id){toast('لا تقدر حذف رد غيرك.','err');return}
  n.replies=n.replies.filter(x=>x.id!==rid);
  db.deletedReplies.push({id:rid,at:nowISO()});
  db.pushRequests=(db.pushRequests||[]).filter(x=>x.sourceId!==rid);
  if(!Array.isArray(db.deletedPushRequests))db.deletedPushRequests=[];
  db.deletedPushRequests.push({id:'member-reply-'+rid,at:nowISO()});
  db.deletedPushRequests.push({id:'pastor-reply-'+rid,at:nowISO()});
  if(editReplyId===rid)editReplyId=null;
  await saveAndReport(el,'تم حذف الرد.');render(true);
 }));

 const galleryFileEl=document.getElementById('galleryFile');
 if(galleryFileEl){
  const onGalleryFile=()=>{
   const f=galleryFileEl.files&&galleryFileEl.files[0];
   if(!f)return;
   pendingGalleryFile=f;
   if(pendingGalleryPreview)URL.revokeObjectURL(pendingGalleryPreview);
   try{pendingGalleryPreview=URL.createObjectURL(f)}catch(e){pendingGalleryPreview=''}
   const chosen=document.getElementById('galleryChosen');
   if(chosen)chosen.innerHTML='<p class="note">الصورة المختارة: '+esc(f.name)+' ✓ جاهزة للرفع.</p>'+(pendingGalleryPreview?'<img src="'+esc(pendingGalleryPreview)+'" alt="معاينة الصورة المختارة" style="max-width:100%;max-height:220px;border-radius:12px;display:block;margin:6px 0">':'')+'<button class="small" id="clearGalleryFileBtn" type="button">إلغاء اختيار الصورة</button>';
   const clr=document.getElementById('clearGalleryFileBtn');
   if(clr)clr.onclick=()=>{pendingGalleryFile=null;if(pendingGalleryPreview)URL.revokeObjectURL(pendingGalleryPreview);pendingGalleryPreview='';render(true)};
  };
  galleryFileEl.addEventListener('change',onGalleryFile);
  galleryFileEl.addEventListener('input',onGalleryFile);
 }
 const clearGalleryFile=document.getElementById('clearGalleryFileBtn');
 if(clearGalleryFile)clearGalleryFile.onclick=()=>{pendingGalleryFile=null;if(pendingGalleryPreview)URL.revokeObjectURL(pendingGalleryPreview);pendingGalleryPreview='';render(true)};
 const addGallery=document.getElementById('addGalleryBtn');
 if(addGallery)addGallery.onclick=()=>guard('addGallery',addGallery,async()=>{
  if(!isPastor()){toast('الرفع للراعي فقط.','err');return}
  const title=document.getElementById('galleryTitle').value.trim();
  const fileEl=document.getElementById('galleryFile');
  const file=pendingGalleryFile||(fileEl&&fileEl.files&&fileEl.files[0]);
  const gerr=document.getElementById('galleryErr');
  const fail=msg=>{if(gerr)gerr.textContent=msg;toast(msg,'err')};
  if(!title){fail('اكتب عنوان الصورة أولًا.');return}
  if(!file){fail('اختر صورة من الجهاز أولًا.');return}
  toast('جارٍ ضغط الصورة ورفعها…');
  let dataUrl;
  try{dataUrl=await compressImageFile(file)}catch(e){fail(e.message||'تعذّرت قراءة الصورة.');return}
  await syncFromRemote();
  const problem=validateGalleryAdd(title,dataUrl);
  if(problem){render(true);const e2=document.getElementById('galleryErr');if(e2)e2.textContent=problem;toast(problem,'err');return}
  const nowG=nowISO();
  db.gallery.push({id:uid(),title:title,dataUrl:dataUrl,at:nowG,_u:nowG});
  await saveAndReport(addGallery,'تم رفع الصورة، صارت ظاهرة للكل.');
  pendingGalleryFile=null;if(pendingGalleryPreview)URL.revokeObjectURL(pendingGalleryPreview);pendingGalleryPreview='';
  render();
 });
 document.querySelectorAll('[data-save-gallery]').forEach(el=>el.onclick=()=>guard('saveGallery'+el.dataset.saveGallery,el,async()=>{
  if(!isPastor())return;
  const title=document.getElementById('galleryTitle-'+el.dataset.saveGallery).value.trim();
  if(!title){toast('اكتب عنوان الصورة أولًا.','err');return}
  await syncFromRemote();
  const g=db.gallery.find(x=>x.id===el.dataset.saveGallery);
  if(!g){toast('هذه الصورة لم تعد موجودة.','warn');render();return}
  g.title=title;g._u=nowISO();
  await saveAndReport(el,'تم تعديل عنوان الصورة.');render(true);
 }));
 document.querySelectorAll('[data-del-gallery]').forEach(el=>el.onclick=()=>guard('delGallery'+el.dataset.delGallery,el,async()=>{
  if(!isPastor())return;
  const g=db.gallery.find(x=>x.id===el.dataset.delGallery);
  if(!confirm('حذف صورة «'+(g?g.title:'')+'»؟'))return;
  await syncFromRemote();
  db.gallery=db.gallery.filter(x=>x.id!==el.dataset.delGallery);
  db.deletedGallery.push({id:el.dataset.delGallery,at:nowISO()});
  await saveAndReport(el,'تم حذف الصورة.');render();
 }));
 const clearMonth=document.getElementById('clearMonthBtn');
 if(clearMonth)clearMonth.onclick=()=>guard('clearMonth',clearMonth,async()=>{
  const mk=shownMonth();
  if(!confirm('إخلاء كل مناسبات '+monthLabel(mk)+'؟'))return;
  await syncFromRemote();
  monthRows(mk).forEach(r=>{ROLES.forEach(role=>{r.assignments[role]=''});r.responses={};r._u=nowISO()});
  db.schedule._u=nowISO();
  await saveAndReport(clearMonth,'تم إخلاء مناسبات الشهر.');render(true);
 });
 const exportPdf=document.getElementById('exportPdfBtn');
 if(exportPdf)exportPdf.onclick=()=>exportServicesPDF();
 const copyChurchLink=document.getElementById('copyChurchLinkBtn');
 if(copyChurchLink)copyChurchLink.onclick=()=>copyText(currentChurchLink(),'نُسخ رابط كنيستك الخاص.');
 const shareChurchLink=document.getElementById('shareChurchLinkBtn');
 if(shareChurchLink)shareChurchLink.onclick=async()=>{
  const url=currentChurchLink();
  if(navigator.share){try{await navigator.share({title:'عند قدمي يسوع — '+churchName(),text:'تطبيق عند قدمي يسوع لخدمة '+churchName(),url:url});return}catch(e){if(e&&e.name==='AbortError')return}}
  await copyText(url,'نُسخ رابط كنيستك الخاص، الصقه وأرسله لأعضاء فريق خدمتك.');
 };
 bindTheme();
 const changePin=document.getElementById('changePinBtn');
 if(changePin)changePin.onclick=()=>guard('changePin',changePin,async()=>{
  const curPin=normDigits(document.getElementById('curPin').value),newPin=normDigits(document.getElementById('newPin').value);
  const perr=document.getElementById('pinErr'),pok=document.getElementById('pinOk');
  perr.textContent='';if(pok)pok.textContent='';
  if(newPin.length<8){perr.textContent='الرمز الجديد قصير، اختر 8 خانات على الأقل.';return}
  const res=await gateway({action:'change-pin',currentPin:curPin,newPin:newPin});
  if(!res.ok){perr.textContent=res.detail||'تعذّر تغيير الرمز.';return}
  document.getElementById('curPin').value='';document.getElementById('newPin').value='';
  if(pok)pok.textContent='✅ تم تغيير الرمز بنجاح';
  toast('تم تغيير الرمز بنجاح');
 });
 const inst=document.getElementById('installBtn');
 if(inst)inst.onclick=async()=>{
  if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;render(true)}
  else document.getElementById('installNote').textContent='من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';
 };
 const out=document.getElementById('logoutBtn');
 if(out)out.onclick=()=>guard('logout',out,async()=>{
  sessionGen++;
  const m=me();
  if(m){m.lastSeen=new Date(Date.now()-61000).toISOString();m.presenceAt=nowISO()}
  const wasSession=db.session;db.session=null;persist();
  // فك ربط هذا الجهاز برقم التعريف السابق حتى لا تصله إشعارات صاحبه بعد الخروج
  pushLinkState='';pushLinkError='';pushLinkSignature='';
  try{
   const OS=oneSignalInstance||await initOneSignal();
   if(OS&&OS.User&&OS.User.addTags){
    const clearTags={member_code:'',church_id:'',role:''};
    servicesList().forEach(svc=>{clearTags[serviceTag(svc)]='0'});
    await OS.User.addTags(clearTags); // لا تبقى وسوم كنيسة سابقة على هذا الجهاز بعد الخروج
   }
   if(OS&&OS.logout)await OS.logout();
  }catch(e){}
  if(m&&wasSession)await save();
  await gateway({action:'logout'}); // إلغاء الجلسة خادميًا فورًا
  authGate=null;authError='';stack=[{screen:'home'}];viewMonth=null;
  sessionCred=null;
  closeChurch();render();
  toast('تم تسجيل الخروج.');
 });
}
/* ---------- الحضور والدورات ---------- */
let heartbeatBusy=false;
async function heartbeat(){
 if(!db.session||!me()||heartbeatBusy||pushPending||dirty)return;
 const gen=sessionGen;
 heartbeatBusy=true;
 try{
  const pulled=await pullRemote();
  if(gen!==sessionGen||!db.session)return;
  if(pulled.ok&&pulled.data)mergeInto(pulled.data);
  const m=me();if(!m)return;
  m.lastSeen=nowISO();m.presenceAt=m.lastSeen;persist();
  await save();
 }catch(e){/* الحضور غير حرج */}
 finally{heartbeatBusy=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncFromRemote();heartbeat()}});
window.addEventListener('online',()=>{syncFromRemote();retryPendingPush(false).then(()=>processSyncedPushRequests(true)).then(r=>{if(r&&r.sent)render(true)})});
function bootFallbackHTML(){
 return '<div class="auth"><h1>عند قدمي يسوع</h1><p class="err" role="alert">تعذّر فتح شاشة الدخول الآن. تحقق من الاتصال ثم أعد المحاولة.</p><button class="primary" onclick="location.reload()">إعادة المحاولة</button></div>';
}
async function initApp(){
 const appEl=document.getElementById('app');
 if(appEl)appEl.innerHTML='<div class="auth"><h1>عند قدمي يسوع</h1><p class="note">جارٍ تجهيز الحماية…</p></div>';
 // حارس بدء التشغيل: لا تعليق أبدًا — إن بقيت شاشة التجهيز أكثر من 6 ثوانٍ
 // لأي سبب، تظهر رسالة عربية واضحة مع زر إعادة محاولة.
 setTimeout(()=>{
  const el=document.getElementById('app');
  if(el&&el.innerHTML.indexOf('جارٍ تجهيز الحماية')>=0)el.innerHTML=bootFallbackHTML();
 },6000);
 try{
 // مسح أي أسرار قديمة على الجهاز: رموز دخول واضحة ومفاتيح إرسال سابقة
 try{[SESSION_KEY,FOUNDER_KEY,PUSH_KEY_STORAGE].concat(PUSH_KEY_LEGACY)
  .forEach(k=>localStorage.removeItem(k))}catch(e){}
 render(); // شاشة الدخول فورًا، قبل أي انتظار خادمي
 await migrateDbPins(db);
 db.session=null;sessionCred=null;founderSession=false;founderCred=null;
 persist();
 render();
 if(setupLinkToken){
  setupLinkError='روابط الإعداد لم تعد تعمل.';
  try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
  render();
 }else{
  // استعادة الجلسة: تبقى حتى تسجيل الخروج الصريح الملغي خادميًا
  try{
   const saved=sessionStore?sessionStore.load():null;
   if(saved){
    authSession=saved;
    const meRes=await gateway({action:'me'});
    if(meRes.ok){
     authSession.account=meRes.account;authSession.church=meRes.church;saveAuthSession();
     if(meRes.mustSetPin){
      mustSetPinInfo={account:meRes.account,church:meRes.church,tempCodeExpiresAt:meRes.tempCodeExpiresAt};
      render();
     }else
     if(meRes.account.role==='founder'){
      founderCred={code:meRes.account.code};founderSession=true;
      const loaded=await loadRegistry();
      if(loaded.ok)render();else{founderSession=false;clearAuthSession();render()}
     }else if(meRes.church&&(!linkChurchSlug||churchSlug(meRes.church)===linkChurchSlug)){
      const opened=await openChurch(meRes.church,{code:meRes.account.code},meRes.account.role);
      if(opened.ok){authGate=null;stack=[{screen:'home'}];render()}
      else if(opened.reason==='network'&&await tryOfflineLocalLogin(meRes.church,meRes.account.code,'',meRes.account.role)){
       authGate=null;stack=[{screen:'home'}];render();
       toast('دخلت بجلستك وبيانات هذا الجهاز لانقطاع الاتصال؛ ستتم المزامنة عند عودته.','warn');
      }
     }
    }else if(meRes.reason==='network'&&saved.account&&saved.account.mustSetPin){
     mustSetPinInfo={account:saved.account,church:saved.church};render();
    }else if(meRes.reason==='network'&&saved.church&&saved.account.role!=='founder'){
     if(await tryOfflineLocalLogin(saved.church,saved.account.code,'',saved.account.role)){
      authGate=null;stack=[{screen:'home'}];render();
      toast('دخلت بجلستك وبيانات هذا الجهاز لانقطاع الاتصال؛ ستتم المزامنة عند عودته.','warn');
     }
    }else if(meRes.reason==='need_login'||meRes.reason==='session_expired'){
     clearAuthSession();render();
    }
   }
  }catch(e){/* تبقى بوابة الدخول إن تعذرت الاستعادة */}
 }
 initAppUpdate();
 initOneSignalWithRetry(2).then(async OS=>{if(OS){refreshPushState(OS);if(pushState==='subscribed'&&me())await tagPushSubscription()}render(true)});
 if(linkChurchSlug&&!setupLinkToken){
  await resolveLinkChurch();
  if(!me()&&!founderSession)render(true);
 }else if(!setupLinkToken){
  await loadMeta({});
  if(!me()&&!founderSession)render(true);
 }
 setInterval(()=>{
  if(pushState!=='subscribed'&&'Notification' in window&&pushSupported()){const p=Notification.permission;if(p!==pushState){pushState=p;render(true)}}
  const cur=stack[stack.length-1];
  if(ROW_ID&&sessionCred&&me()&&cur.screen!=='memberForm')syncFromRemote();
  if(pushState==='subscribed'&&me())tagPushSubscription().then(r=>{if(r&&r.ok&&!r.cached)render(true)});
 },15000);
 setInterval(heartbeat,20000);
 }catch(e){
  // أي خطأ عند بدء التشغيل: شاشة دخول أو رسالة واضحة، لا تعليق أبدًا
  try{render()}catch(e2){
   const el=document.getElementById('app');
   if(el)el.innerHTML=bootFallbackHTML();
  }
 }
}
initApp();
