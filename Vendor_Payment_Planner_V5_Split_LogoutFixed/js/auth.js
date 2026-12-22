/* === UGAOO FIREBASE AUTH + SERVER-SECURED CLOUD SYNC === */
const FIREBASE_API_KEY = "AIzaSyDFpoz6pFYythAxV_OJobdK3ftL2m3FaBE";
const ADMIN_UIDS = ["5lPvAZXoLMVcBlO8C7tOqpmDJEB2"];
const FIREBASE_DB_URL = "https://vendor-payment-planner-default-rtdb.asia-southeast1.firebasedatabase.app";
const CLOUD_NODE = "/vpp2_ugaoo_cloud.json";

const UG_LEAF_SVG='<svg class="ic ic-lg" viewBox="0 0 24 24"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>';
const UG_DEF={perms:{staffUpload:false,staffEdit:false,staffDelete:false,staffBackup:false},timeoutMin:30,logo:'',banner:'',title:'Ugaoo Agritech (UAPL)',sub:'Site-wise Vendor Payment & Financial Control Center',logs:[]};
let SEC=Object.assign({},UG_DEF,LS.g('sec',{}));
SEC.perms=Object.assign({},UG_DEF.perms,SEC.perms||{});
if(!Array.isArray(SEC.logs))SEC.logs=[];
const svSec=()=>LS.s('sec',SEC);

let CUR_USER=JSON.parse(sessionStorage.getItem('vpp2_session')||'null');
let IDLE_T=null,IS_PULLING=false,SYNC_TIMER=null,HAS_PULLED=false;

// Session guard: invalidates any in-flight async work immediately on logout
let SESSION_ID=0;
let SESSION_ABORT=new AbortController();
function isSessionActive(sid){return sid===SESSION_ID && !!CUR_USER;}
function startNewSession(){
  SESSION_ID++;
  try{SESSION_ABORT.abort();}catch(e){}
  SESSION_ABORT=new AbortController();
  return SESSION_ID;
}
function setAppVisible(show){
  const tb=$('.topbar'),ab=$('.app-body');
  if(tb){tb.hidden=!show;tb.style.display=show?'':'none';}
  if(ab){ab.hidden=!show;ab.style.display=show?'':'none';}
}

function addLog(action,detail=''){const who=CUR_USER?CUR_USER.email:'system';SEC.logs.unshift({at:new Date().toLocaleString('en-IN'),who,action,detail});if(SEC.logs.length>150)SEC.logs.length=150;svSec();}
function getGreetingName(){if(!CUR_USER||!CUR_USER.email)return 'Team';const raw=CUR_USER.email.split('@')[0].split(/[._-]/)[0]||'Team';return raw.charAt(0).toUpperCase()+raw.slice(1);}

function updateHeroStats(){
  const h=$('#ugHero');if(!h)return;
  const R=enr(),M=finMetrics(R),hr=new Date().getHours(),greet=hr<12?'Good morning':hr<17?'Good afternoon':'Good evening';
  const dStr=new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'}).toUpperCase();
  const lifeVol=M.tot+M.paidTot,clearedPct=lifeVol?Math.round((M.paidTot/lifeVol)*100):0,circ=2*Math.PI*48,dashOff=circ-(circ*(clearedPct/100));
  h.innerHTML=`<div class="ug-hero-left"><div class="ug-eyebrow">UAPL FINANCIAL CONTROL · ${dStr}</div><h2>${greet}, ${esc(getGreetingName())}.</h2><p>${R.length?`Your vendor payables at a glance. <b style="color:var(--gold-soft)">${inrS(M.payAmt)}</b> is payable now across ${M.pay.length} overdue bills and <b style="color:#fff">${inrS(M.w7Amt)}</b> matures in the next 7 days.`:esc(SEC.sub||'Upload your Outstanding Sheet to view live site-wise payables.')}</p><div class="ug-hero-stats"><div class="ug-hstat"><span>Total Outstanding</span><b>${inrS(M.tot)}</b></div><div class="ug-hstat"><span>Payable Now</span><b>${inrS(M.payAmt)}</b></div><div class="ug-hstat"><span>Payment Complete</span><b>${inrS(M.paidTot)}</b></div></div></div><div class="ug-gauge-wrap"><div class="ug-gauge"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="48" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="7"/><circle cx="55" cy="55" r="48" fill="none" stroke="var(--gold)" stroke-width="7" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOff.toFixed(1)}"/></svg><div class="ug-gauge-txt"><b>${clearedPct}%</b><small>Cleared</small></div></div></div>`;
}

function applyBranding(){
  const logoHtml=SEC.logo?`<img src="${SEC.logo}" alt="Ugaoo">`:UG_LEAF_SVG;
  const bl=$('.brand-logo');if(bl)bl.innerHTML=logoHtml;
  const al=$('#authLogoBox');if(al)al.innerHTML=logoHtml;
  if(SEC.banner){document.documentElement.style.setProperty('--ug-banner',`url("${SEC.banner}")`);$('#authGate').style.backgroundImage=`linear-gradient(135deg,rgba(7,38,23,.82),rgba(15,23,42,.88)),url("${SEC.banner}")`;}
  else{document.documentElement.style.removeProperty('--ug-banner');$('#authGate').style.backgroundImage='';}
}

function injectAdminUI(){
  if(!$('nav button[data-t="admin"]')){const nb=document.createElement('button');nb.dataset.t='admin';nb.className='adm-only';nb.onclick=()=>go('admin');nb.innerHTML='<svg class="ic" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg> Admin';$('nav').appendChild(nb);}
  if(!$('#t-admin')){const sec=document.createElement('section');sec.id='t-admin';sec.hidden=true;$('main').appendChild(sec);}
  if(!$('#ugHero')){const h=document.createElement('div');h.id='ugHero';h.className='ug-hero';$('main').prepend(h);}
  $$('.hdr-actions > *').forEach(el=>{const txt=el.textContent||'';if(/Backup|Restore/i.test(txt))el.dataset.perm='staffBackup';if(/Upload Sheet/i.test(txt))el.dataset.perm='staffUpload';});
}

function applyRBAC(){
  const isAdm=CUR_USER&&CUR_USER.role==='admin';
  document.body.classList.toggle('role-viewer',!isAdm);
  if(CUR_USER){
    const name=getGreetingName(),av=$('#hdrAvatar'),un=$('#hdrUserName'),rb=$('#ugRoleBadge');
    if(av)av.textContent=name.slice(0,2).toUpperCase();if(un)un.textContent=CUR_USER.email;if(rb)rb.textContent=isAdm?'Admin · Full Access':'Staff · View Only';
  }
  $$('[data-perm]').forEach(el=>{el.style.display=(isAdm||SEC.perms[el.dataset.perm])?'':'none';});
  const lb=$('#logoutBtn')||$('.btn-logout');if(lb){lb.disabled=false;lb.style.display='';}
  if(!isAdm){
    if(!SEC.perms.staffDelete)$$('button[onclick^="delAll"],button[onclick^="delR"],button[onclick^="delP"],button[onclick^="delM"]').forEach(b=>b.style.display='none');
    if(!SEC.perms.staffEdit)$$('button[onclick^="edR"],button[onclick^="payR"],button[onclick^="undoP"],button[onclick^="bulkPay"]').forEach(b=>b.style.display='none');
  }
}

function resetIdle(){clearTimeout(IDLE_T);if(CUR_USER&&SEC.timeoutMin>0)IDLE_T=setTimeout(()=>{ugLogout('Session locked due to inactivity');},SEC.timeoutMin*60*1000);}
['click','keydown','mousemove'].forEach(ev=>document.addEventListener(ev,resetIdle,{passive:true}));

async function getValidToken(sid=SESSION_ID){
  if(!isSessionActive(sid))return null;
  if(CUR_USER.exp && Date.now() < CUR_USER.exp - 60000)return CUR_USER.token;
  const signal=SESSION_ABORT.signal;
  try{
    const res=await fetch(`https://securetoken.googleapis.com/v1/token?key=${FIREBASE_API_KEY}`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:`grant_type=refresh_token&refresh_token=${encodeURIComponent(CUR_USER.refreshToken)}`,signal});
    if(!isSessionActive(sid))return null;
    const d=await res.json();
    if(!isSessionActive(sid))return null;
    if(!res.ok||!d.id_token)throw new Error('Session expired');
    CUR_USER.token=d.id_token;CUR_USER.refreshToken=d.refresh_token;CUR_USER.exp=Date.now()+(+d.expires_in*1000);
    sessionStorage.setItem('vpp2_session',JSON.stringify(CUR_USER));
    return CUR_USER.token;
  }catch(e){
    if((e&&e.name==='AbortError')||!isSessionActive(sid))return null;
    ugLogout('Session expired or user access revoked. Please sign in again.');
    return null;
  }
}

async function ugLogin(e){
  e.preventDefault();
  const email=$('#lgUser').value.trim(),password=$('#lgPass').value,btn=$('#lgBtn');
  $('#lgErr').textContent='';btn.disabled=true;btn.textContent='Verifying...';
  try{
    const res=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
    const d=await res.json();if(!res.ok)throw new Error(d.error?.message||'Invalid email or password');
    const role=ADMIN_UIDS.includes(d.localId)?'admin':'viewer';
    CUR_USER={uid:d.localId,email:d.email,role,token:d.idToken,refreshToken:d.refreshToken,exp:Date.now()+(+d.expiresIn*1000)};
    const sid=startNewSession();
    sessionStorage.setItem('vpp2_session',JSON.stringify(CUR_USER));
    try{sessionStorage.removeItem('vpp2_logout_msg');}catch(_){}
    setAppVisible(true);
    const gate=$('#authGate');if(gate){gate.hidden=true;gate.style.display='';}
    $('#lgPass').value='';resetIdle();applyRBAC();
    const pulled=await cloudPull(false);
    if(!isSessionActive(sid))return;
    if(pulled!==false && role==='admin')addLog('Login',d.email);
    toast('Signed in as '+d.email);
  }catch(err){$('#lgErr').textContent=err.message.replace(/_/g,' ');}
  finally{btn.disabled=false;btn.textContent='Login →';}
}

function ugLogout(msg){
  const logoutMsg=(typeof msg==='string'&&msg.trim())?msg.trim():'You have been logged out';
  try{
    // 1. Instantly hide the entire app/dashboard and show only the login gate
    setAppVisible(false);
    const gate=$('#authGate');if(gate){gate.hidden=false;gate.style.display='grid';}
    const errEl=$('#lgErr');if(errEl)errEl.textContent=logoutMsg;

    // Log admin logout before clearing session (queued push is cancelled immediately below)
    if(CUR_USER && CUR_USER.role==='admin'){
      try{addLog('Logout',CUR_USER.email);}catch(_){}
    }

    // 2. Stop all timers, abort/ignore in-flight async work, destroy charts, close modals
    SESSION_ID++;
    try{SESSION_ABORT.abort();}catch(_){}
    SESSION_ABORT=new AbortController();
    clearTimeout(IDLE_T);IDLE_T=null;
    clearTimeout(SYNC_TIMER);SYNC_TIMER=null;
    IS_PULLING=false;
    HAS_PULLED=false;
    if(typeof GS_TIMER!=='undefined'){clearInterval(GS_TIMER);GS_TIMER=null;}
    if(typeof GS_SYNCING!=='undefined')GS_SYNCING=false;
    if(typeof PENDING_PAID_DIFF!=='undefined')PENDING_PAID_DIFF=null;
    try{const bar=$('#gsPendingDiffBar');if(bar)bar.remove();}catch(_){}
    try{destroyCharts(CH);destroyCharts(PLCH);destroyCharts(PCH);}catch(_){}
    try{closeModal();}catch(_){}
    try{if(typeof xlClose==='function')xlClose();}catch(_){}

    // 3. Clear CUR_USER, sessionStorage, full S (incl. utr), DOM data, and vpp2_* localStorage keys (keep 'theme')
    CUR_USER=null;
    try{sessionStorage.removeItem('vpp2_session');}catch(_){}
    try{sessionStorage.setItem('vpp2_logout_msg',logoutMsg);}catch(_){}
    ['inv','paid','master','asof','sec'].forEach(k=>{try{localStorage.removeItem('vpp2_'+k);}catch(_){}});
    S={inv:[],paid:[],master:[],asof:'',utr:[]};
    SEL.clear();
    try{
      $$('main>section').forEach(s=>s.innerHTML='');
      const h=$('#ugHero');if(h)h.innerHTML='';
      $$('.nav-cnt').forEach(c=>c.textContent='0');
    }catch(_){}
  }catch(_){
    CUR_USER=null;
    try{sessionStorage.removeItem('vpp2_session');}catch(_2){}
    try{sessionStorage.setItem('vpp2_logout_msg',logoutMsg);}catch(_2){}
  }finally{
    // 4. Force full page reload so zero data stays in memory/DOM and Back button cannot restore dashboard
    location.replace(location.pathname);
  }
}

// Keep app hidden & show one-time logout message after reload (works without editing main.js/styles.css)
if(!CUR_USER){
  setAppVisible(false);
  setTimeout(()=>{
    if(!CUR_USER){
      setAppVisible(false);
      const gate=$('#authGate');if(gate){gate.hidden=false;gate.style.display='grid';}
      try{
        const lmsg=sessionStorage.getItem('vpp2_logout_msg');
        if(lmsg){sessionStorage.removeItem('vpp2_logout_msg');const el=$('#lgErr');if(el)el.textContent=lmsg;}
      }catch(_){}
    }
  },0);
}

// Block browser Back button from restoring a cached dashboard snapshot after logout
window.addEventListener('pageshow',e=>{
  if(e.persisted && !sessionStorage.getItem('vpp2_session')){
    setAppVisible(false);
    const gate=$('#authGate');if(gate){gate.hidden=false;gate.style.display='grid';}
    location.replace(location.pathname);
  }
});
