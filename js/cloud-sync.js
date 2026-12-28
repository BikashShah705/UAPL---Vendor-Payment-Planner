function setCloudUI(state,tip=''){
  let b=$('#cloudStatus');
  if(!b){const hdr=$('.hdr-actions');if(hdr){b=document.createElement('button');b.id='cloudStatus';b.className='btn sm';b.onclick=()=>cloudPull(true);hdr.prepend(b);}}
  if(!b)return;
  const map={idle:['Cloud Ready','Click to refresh from cloud'],sync:['Syncing...','Saving/Loading cloud data'],ok:['Synced',tip||'All devices up to date'],err:['Sync Error',tip||'Check permissions or internet']};
  const[txt,title]=map[state]||map.idle;b.textContent=txt;b.title=title;
}

function normalizeState(d){
  if(!d)return;
  if(d.S){
    S.inv=Array.isArray(d.S.inv)?d.S.inv.map(r=>{
      const fArr=Array.isArray(r.f)?r.f.slice():[];
      if(fArr.length>4)fArr[4]=invNoAsText(fArr[4]);
      const edObj=r.ed&&typeof r.ed==='object'?Object.assign({},r.ed):{};
      if(4 in edObj)edObj[4]=invNoAsText(edObj[4]);
      const o={f:fArr,cat:r.cat||'',k:r.k||'',ed:edObj};
      if(r.ld)o.ld=r.ld;
      if(r.gst!=null)o.gst=r.gst;
      if(r.tdsRate!=null)o.tdsRate=r.tdsRate;
      if(r.tdsAmt!=null)o.tdsAmt=r.tdsAmt;
      if(r.netPayable!=null)o.netPayable=r.netPayable;
      if(Array.isArray(r.utrs)&&r.utrs.length)o.utrs=r.utrs;
      o.fy=r.fy||dateToFY(pd(r.f?.[6]))||dateToFY(pd(r.f?.[8]))||'';
      o.source=r.source||'app';
      o.batchId=r.batchId||'';
      o.historical=!!r.historical;
      o.refNo=r.refNo||String(r.f?.[4]||'').trim();
      if(r.utr)o.utr=r.utr;
      if(Array.isArray(r.adjustments)&&r.adjustments.length)o.adjustments=r.adjustments;
      if(r.vStatus)o.vStatus=r.vStatus;
      if(r.updatedBy)o.updatedBy=r.updatedBy;
      if(r.updatedAt)o.updatedAt=r.updatedAt;
      return o;
    }):[];
    assignStableKeys(S.inv);
    S.paid=Array.isArray(d.S.paid)?d.S.paid.map(p=>enrichPaidEntry({
      at:p.at||TODAY,
      kind:p.kind||'Full',
      paid:+p.paid||0,
      vendor:p.vendor||'',
      invNo:p.invNo||'',
      invDate:p.invDate||'',
      origAmt:p.origAmt,
      normKey:p.normKey||'',
      utr:p.utr||'',
      utrs:Array.isArray(p.utrs)?p.utrs:[],
      by:p.by||'',
      fy:p.fy||'',
      source:p.source||'app',
      batchId:p.batchId||'',
      historical:!!p.historical,
      refNo:p.refNo||'',
      adjustments:Array.isArray(p.adjustments)?p.adjustments:[],
      r:{f:Array.isArray(p.r?.f)?p.r.f:[],cat:p.r?.cat||'',k:p.r?.k||'',ed:p.r?.ed||{}}
    })):[];
    S.master=Array.isArray(d.S.master)?d.S.master.map(m=>({v:m.v||'',s:Array.isArray(m.s)?m.s:[],d:m.d||{}})):[];
    S.asof=d.S.asof||'';
    S.versions=Array.isArray(d.S.versions)?d.S.versions.slice(0,12):[];
    S.audit=Array.isArray(d.S.audit)?d.S.audit.slice(0,500):[];
    S.needsReview=Array.isArray(d.S.needsReview)?d.S.needsReview.slice(0,200):[];
    S.templates=(d.S.templates&&typeof d.S.templates==='object')?d.S.templates:{};
    S.lastBackup=d.S.lastBackup||'';
    S.bulkHistory=Array.isArray(d.S.bulkHistory)?d.S.bulkHistory.slice(0,25):[];
    S.reconQueue=Array.isArray(d.S.reconQueue)?d.S.reconQueue:[];
    S.reconHistory=Array.isArray(d.S.reconHistory)?d.S.reconHistory.slice(0,15):[];
    const st=d.S.stmt||{};
    S.stmt={
      batches:Array.isArray(st.batches)?st.batches.slice(0,25):[],
      mappings:(st.mappings&&typeof st.mappings==='object')?st.mappings:{},
      ledger:Array.isArray(st.ledger)?st.ledger:[],
      histPending:Array.isArray(st.histPending)?st.histPending:[],
      actions:Array.isArray(st.actions)?st.actions:[],
      summaries:Array.isArray(st.summaries)?st.summaries:[]
    };
    reconcilePaidWithInv(false);
  }
  if(d.SEC){SEC=Object.assign({},UG_DEF,d.SEC);SEC.perms=Object.assign({},UG_DEF.perms,d.SEC.perms||{});delete SEC.users;delete SEC.passkey;if(!Array.isArray(SEC.logs))SEC.logs=[];}
}

async function cloudPull(manual=false){
  const sid=SESSION_ID;
  if(!isSessionActive(sid))return false;
  const token=await getValidToken(sid);
  if(!token||!isSessionActive(sid))return false;
  setCloudUI('sync');
  try{
    const res=await fetch(`${FIREBASE_DB_URL.replace(/\/+$/,'')}${CLOUD_NODE}?auth=${encodeURIComponent(token)}&t=${Date.now()}`,{signal:SESSION_ABORT.signal});
    if(!isSessionActive(sid))return false;
    if(res.status===401||res.status===403){ugLogout('Access denied or account revoked.');return false;}
    if(!res.ok)throw new Error('HTTP '+res.status);
    const data=await res.json();
    if(!isSessionActive(sid))return false;
    if(data&&(data.S||data.SEC)){
      IS_PULLING=true;normalizeState(data);IS_PULLING=false;
      HAS_PULLED=true;
      if(!isSessionActive(sid))return false;
      applyBranding();render();setCloudUI('ok','Last synced: '+new Date().toLocaleTimeString('en-IN'));
      if(manual)toast('Cloud data synced!');
      return true;
    }
    else if(data===null && CUR_USER && CUR_USER.role==='admin'){
      HAS_PULLED=true;
      await cloudPush(true);
      return true;
    }
    return false;
  }catch(e){
    IS_PULLING=false;
    if((e&&e.name==='AbortError')||!isSessionActive(sid))return false;
    setCloudUI('err',e.message);
    if(manual)toast('Cloud sync failed');
    return false;
  }
}

function canCloudWrite(){
  if(!CUR_USER)return false;
  if(CUR_USER.role==='admin')return true;
  const p=(SEC&&SEC.perms)||{};
  return !!(p.staffEdit||p.staffUpload||p.staffDelete||p.checkerApprove||p.statementImport);
}

async function cloudPush(immediate=false){
  if(IS_PULLING||!HAS_PULLED||!canCloudWrite())return;
  const sid=SESSION_ID;
  clearTimeout(SYNC_TIMER);
  const run=async()=>{
    if(!isSessionActive(sid)||!canCloudWrite())return;
    const token=await getValidToken(sid);
    if(!token||!isSessionActive(sid))return;
    setCloudUI('sync');
    try{
      const res=await fetch(`${FIREBASE_DB_URL.replace(/\/+$/,'')}${CLOUD_NODE}?auth=${encodeURIComponent(token)}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({S,SEC,updatedBy:CUR_USER.email,updatedAt:new Date().toISOString()}),signal:SESSION_ABORT.signal});
      if(!isSessionActive(sid))return;
      if(res.status===401){ugLogout('Session expired. Please sign in again.');return;}
      if(res.status===403){setCloudUI('err','Write blocked by Firebase Rules');toast('Firebase Rules blocked this write — ask Admin to allow your UID or enable staffEdit');return;}
      if(!res.ok)throw new Error('HTTP '+res.status);
      setCloudUI('ok','Saved to cloud: '+new Date().toLocaleTimeString('en-IN'));
    }catch(e){
      if((e&&e.name==='AbortError')||!isSessionActive(sid))return;
      setCloudUI('err',e.message);
    }
  };
  if(immediate)await run();else SYNC_TIMER=setTimeout(run,600);
}

const _origLSs=LS.s.bind(LS);
LS.s=function(k,v){const ok=_origLSs(k,v);if(ok&&!IS_PULLING&&['inv','paid','master','asof','sec','stmt','recon'].includes(k))cloudPush();return ok;};

upMas=async function(e){
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const incoming=parseMas(await readWB(f));if(!incoming.length){toast('No vendors found in this file');return;}
    const existingMap=new Map(S.master.map(m=>[nk(m.v),m]));
    const existingById=new Map();
    S.master.forEach(m=>{const vid=typeof getMasterVendorId==='function'?nk(getMasterVendorId(m)):'';if(vid)existingById.set(vid,m);});
    const findEx=m=>{const vid=typeof getMasterVendorId==='function'?nk(getMasterVendorId(m)):'';return (vid&&existingById.get(vid))||existingMap.get(nk(m.v));};
    let added=0,updated=0;
    incoming.forEach(m=>{findEx(m)?updated++:added++;});
    if(S.master.length&&!await ask(`Smart Merge Vendor Master:\n• ${added} new vendor(s) will be added\n• ${updated} existing vendor(s) will be updated (matched by Vendor ID & Name)\n• Your manually added vendors will remain safe.\n\nProceed?`))return;
    incoming.forEach(m=>{const key=nk(m.v),vid=typeof getMasterVendorId==='function'?nk(getMasterVendorId(m)):'';const ex=findEx(m);if(!ex){S.master.push(m);existingMap.set(key,m);if(vid)existingById.set(vid,m);}else{m.s.forEach(s=>{if(!ex.s.includes(s))ex.s.push(s);});Object.entries(m.d).forEach(([dk,dv])=>{if(dv)ex.d[dk]=dv;});}});
    LS.s('master',S.master);addLog('Vendor Master Merged',`+${added} new, ${updated} updated`);toast(`Master merged: +${added} new · ${updated} updated`);render();
  }catch(err){toast('Could not read this file');}
};

document.addEventListener('visibilitychange',()=>{if(!document.hidden&&CUR_USER)cloudPull();});
