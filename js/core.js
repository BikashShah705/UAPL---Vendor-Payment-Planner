const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const IC={
  search:'<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  chev:'<svg class="ic ic-sm chev" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>',
  filter:'<svg class="ic" viewBox="0 0 24 24"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
  reset:'<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
  dl:'<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  trash:'<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  edit:'<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  check:'<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
  undo:'<svg class="ic ic-sm" viewBox="0 0 24 24"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
  pin:'<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  tag:'<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
  user:'<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  clock:'<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  wallet:'<svg class="ic ic-lg" viewBox="0 0 24 24"><path d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4"/><path d="M4 6v12c0 1.1.9 2 2 2h14v-4"/><path d="M18 12a2 2 0 0 0-2 2c0 1.1.9 2 2 2h4v-4h-4z"/></svg>',
  alert:'<svg class="ic ic-lg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
  cal:'<svg class="ic ic-lg" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  done:'<svg class="ic ic-lg" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  trend:'<svg class="ic ic-lg" viewBox="0 0 24 24"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
  flame:'<svg class="ic ic-lg" viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
  eye:'<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  pie:'<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>',
  sun:'<svg class="ic ic-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
  moon:'<svg class="ic ic-sm" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  upload:'<svg class="ic ic-lg" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  plus:'<svg class="ic ic-sm" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  calc:'<svg class="ic ic-sm" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="8" y2="10.01"/><line x1="12" y1="10" x2="12" y2="10.01"/><line x1="16" y1="10" x2="16" y2="10.01"/><line x1="8" y1="14" x2="8" y2="14.01"/><line x1="12" y1="14" x2="12" y2="14.01"/><line x1="16" y1="14" x2="16" y2="14.01"/><line x1="8" y1="18" x2="12" y2="18"/><line x1="16" y1="18" x2="16" y2="18.01"/></svg>',
  close:'<svg class="ic ic-sm" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
};

// Security: Never store company financial data in localStorage (only theme preference)
const LS={
  g(k,d){if(k!=='theme')return d;try{const v=localStorage.getItem('vpp2_'+k);return v?JSON.parse(v):d}catch(e){return d}},
  s(k,v){if(k!=='theme')return true;try{localStorage.setItem('vpp2_'+k,JSON.stringify(v));return true}catch(e){return false}}
};
['inv','paid','master','asof','sec'].forEach(k=>{try{localStorage.removeItem('vpp2_'+k)}catch(e){}});

let S={inv:[],paid:[],master:[],asof:'',utr:[],versions:[],audit:[],needsReview:[],templates:{},lastBackup:'',bulkHistory:[],reconQueue:[],reconHistory:[],stmt:{batches:[],mappings:{},ledger:[],histPending:[],actions:[],summaries:[]}};
const sv=()=>{LS.s('inv',S.inv);LS.s('paid',S.paid)};
let T='dash',CH=[],PLCH=[],PCH=[],LQ='',MQ='';
const F={site:new Set,type:new Set,cat:new Set,vendor:new Set,st:'due',q:'',multi:true,chip:''};
const SEL=new Set();
const BUD={amt:1000000,strat:'oldest',site:''};
let CUR_POP_VENDOR='',CUR_POP_TAB='open';

const destroyCharts=arr=>{arr.forEach(c=>{try{c.destroy()}catch(e){}});arr.length=0};
const getC=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();

const savedTheme=LS.g('theme','light');
if(savedTheme==='dark')document.documentElement.setAttribute('data-theme','dark');
function syncThemeBtn(){const isDark=document.documentElement.getAttribute('data-theme')==='dark';$('#themeBtn').innerHTML=(isDark?IC.sun+' Light':IC.moon+' Dark');}
function toggleTheme(){const isDark=document.documentElement.getAttribute('data-theme')==='dark';const nxt=isDark?'light':'dark';if(nxt==='dark')document.documentElement.setAttribute('data-theme','dark');else document.documentElement.removeAttribute('data-theme');LS.s('theme',nxt);syncThemeBtn();render();}
syncThemeBtn();

const COLS=[
  ['Invoice Submission Date','d','submission'],['Outstanding Update \nOn Dated','d','update'],['Vendor Name','t','vendor name'],
  ['Narration','t','narration'],['Invoice No.','t','invoice no'],['Pending Amount (Credit Balance)','n','pending amount'],
  ['Invoice Dated','d','invoice dated'],['Credit Period','n','credit period'],['Due Date of Payment','d','due date'],
  ['Invoice Outstanding for','n','outstanding for'],['Overdue by days','n','overdue'],['<30','n','<30'],
  ['30-60','n','30-60'],['60-91','n','60-91'],['>91','n','>91'],['Remark','t','remark'],
  ['Invoice Booking Site','t','booking site']
];
const COL_ORDER=[0,1,2,3,16,4,5,6,7,8,9,10,11,12,13,14,15];

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nk=s=>String(s).toLowerCase().replace(/\s+/g,' ').trim(),hd=c=>c[0].replace(/\s*\n\s*/g,' ');
const MON={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11},MN=Object.keys(MON).map(m=>m[0].toUpperCase()+m.slice(1));
const iso=(y,m,d)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
const T0=(()=>{const t=new Date();return Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())})(),TODAY=new Date(T0).toISOString().slice(0,10);
const od=d=>{const t=Date.parse(d);return isNaN(t)?0:Math.floor((T0-t)/864e5)};
const fd=d=>{if(!d)return '';if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return String(d);const x=new Date(d+'T00:00:00Z');return x.getUTCDate()+'-'+MN[x.getUTCMonth()]+'-'+String(x.getUTCFullYear()).slice(2)};
const inr=n=>'₹'+Math.round(n||0).toLocaleString('en-IN');
const inrS=n=>{const a=Math.abs(n||0);if(a>=1e7)return '₹'+(n/1e7).toFixed(2)+' Cr';if(a>=1e5)return '₹'+(n/1e5).toFixed(2)+' L';return inr(n)};
const pct=(a,b)=>b?((a/b)*100).toFixed(1)+'%':'0%';
const sum=a=>a.reduce((s,e)=>s+e.amt,0);

/* === PART 1 & 2 CORE HELPERS: STABLE KEY, PAID METADATA, RECONCILE, AUDIT === */


function isDateLikeInvNo(v){
  const s=String(v==null?'':v).trim();
  if(!s)return false;
  if(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[-\/\s]?\d{1,4}$/i.test(s))return true;
  if(/^\d{1,2}[-\/\s](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)([-\/\s]\d{2,4})?$/i.test(s))return true;
  if(/^\d{4}-\d{2}-\d{2}/.test(s))return true;
  return false;
}
function isSciNotationInvNo(v){
  const s=String(v==null?'':v).trim();
  return /^\d+(?:\.\d+)?e[+-]?\d+$/i.test(s);
}
function invNoAsText(v,cellObj=null){
  // Always read & store invoice numbers as text (never scientific notation)
  if(cellObj && typeof cellObj==='object'){
    if(cellObj.t==='s' && cellObj.v!=null) return String(cellObj.v).trim();
    if(cellObj.w!=null && !isSciNotationInvNo(cellObj.w) && !/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(String(cellObj.w).trim())){
      const w=String(cellObj.w).trim();
      if(w) return w;
    }
    if(cellObj.t==='n' && typeof cellObj.v==='number' && isFinite(cellObj.v)){
      return cellObj.v.toLocaleString('en-US',{useGrouping:false,maximumFractionDigits:0});
    }
  }
  if(v==null||v==='')return '';
  if(v instanceof Date && !isNaN(v.getTime())){
    const mo=MN[v.getUTCMonth()]||'Jan';
    return mo+'-'+String(v.getUTCFullYear()).slice(-2);
  }
  if(typeof v==='number' && isFinite(v)){
    return v.toLocaleString('en-US',{useGrouping:false,maximumFractionDigits:0});
  }
  return String(v).trim();
}

function dateToFY(d){
  if(!isValidDate(d))return '';
  const y=+d.slice(0,4), m=+d.slice(5,7);
  const fyStart=m>=4?y:y-1;
  return fyStart+'-'+String((fyStart+1)%100).padStart(2,'0');
}

function normKeyPart(s){
  return String(s||'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
}
function buildStableKeyBase(vendor,invNo,invDate){
  const v=normKeyPart(vendor);
  const inv=normKeyPart(invNo);
  const dt=isValidDate(invDate)?String(invDate).slice(0,10):normKeyPart(invDate);
  return v+'|'+inv+'|'+dt;
}
function assignStableKeys(rows){
  if(!Array.isArray(rows))return rows;
  const groups=new Map();
  rows.forEach(r=>{
    const base=buildStableKeyBase(r.f?.[2],r.f?.[4],pd(r.f?.[6]));
    if(!groups.has(base))groups.set(base,[]);
    groups.get(base).push(r);
  });
  groups.forEach((arr,base)=>{
    if(arr.length===1){
      arr[0].k=base;
    }else{
      const amtGroups=new Map();
      arr.forEach(r=>{
        const a=Math.round(+val(r,5)||0);
        const ak=base+'|'+a;
        if(!amtGroups.has(ak))amtGroups.set(ak,[]);
        amtGroups.get(ak).push(r);
      });
      amtGroups.forEach((sub,ak)=>{
        if(sub.length===1){
          sub[0].k=ak;
        }else{
          sub.sort((a,b)=>{
            const sa=normKeyPart((a.f?.[3]||'')+'|'+(a.f?.[8]||'')+'|'+(a.f?.[15]||''));
            const sb=normKeyPart((b.f?.[3]||'')+'|'+(b.f?.[8]||'')+'|'+(b.f?.[15]||''));
            return sa.localeCompare(sb);
          });
          sub.forEach((r,idx)=>{r.k=idx===0?ak:(ak+'#'+(idx+1));});
        }
      });
    }
  });
  return rows;
}
function getInvStableKey(r){
  if(!r)return '';
  if(r.k && !r.k.includes('#1') && r.k.split('|').length>=3)return r.k;
  return buildStableKeyBase(r.f?.[2],r.f?.[4],pd(r.f?.[6]));
}
function makePaidEntry(r,kind='Manual',paidAmt=null,at=TODAY,utr=''){
  const origAmt=+val(r,5)||0;
  const amt=paidAmt==null?origAmt:(+paidAmt||0);
  const invDate=pd(val(r,6));
  const normKey=getInvStableKey(r);
  return {
    r,
    at:at||TODAY,
    kind:kind||'Manual',
    paid:amt,
    vendor:String(r?.f?.[2]||'').trim(),
    invNo:String(val(r,4)||'').trim(),
    invDate,
    origAmt,
    normKey,
    utr:String(utr||'').trim().toUpperCase(),
    utrs:Array.isArray(r?.utrs)?r.utrs:[],
    by:(typeof CUR_USER!=='undefined'&&CUR_USER)?CUR_USER.email:'system',
    fy:r?.fy||dateToFY(invDate)||dateToFY(at||TODAY),
    source:r?.source||'app',
    batchId:r?.batchId||'',
    historical:!!r?.historical,
    refNo:r?.refNo||String(val(r,4)||'').trim(),
    adjustments:Array.isArray(r?.adjustments)?r.adjustments:[],
    updatedBy:(typeof CUR_USER!=='undefined'&&CUR_USER)?CUR_USER.email:'system',
    updatedAt:new Date().toISOString()
  };
}
function enrichPaidEntry(p){
  if(!p)return p;
  const r=p.r||{f:[],cat:'',k:'',ed:{}};
  p.r=r;
  p.vendor=p.vendor||String(r.f?.[2]||'').trim();
  p.invNo=p.invNo||String((r.ed&&4 in r.ed?r.ed[4]:r.f?.[4])||'').trim();
  p.invDate=p.invDate||pd((r.ed&&6 in r.ed?r.ed[6]:r.f?.[6])||'');
  p.origAmt=(p.origAmt!=null&&isFinite(+p.origAmt)&&+p.origAmt>0)?+p.origAmt:(+(r.ed&&5 in r.ed?r.ed[5]:r.f?.[5])||+p.paid||0);
  p.normKey=p.normKey||buildStableKeyBase(p.vendor,p.invNo,p.invDate);
  p.utr=String(p.utr||'').trim().toUpperCase();
  if(!Array.isArray(p.utrs))p.utrs=[];
  p.by=p.by||'';
  p.fy=p.fy||dateToFY(p.invDate)||dateToFY(p.at)||'';
  p.source=p.source||'app';
  p.batchId=p.batchId||'';
  p.historical=!!p.historical;
  p.refNo=p.refNo||p.invNo||'';
  if(!Array.isArray(p.adjustments))p.adjustments=[];
  return p;
}
function hasPaidUtr(p){
  if(!p)return false;
  if(p.utr && p.utr!=='-' && p.utr.trim().length>0)return true;
  if(Array.isArray(p.utrs) && p.utrs.length>0)return true;
  return false;
}
function addAudit(action,target='',oldVal='',newVal=''){
  if(!Array.isArray(S.audit))S.audit=[];
  const user=(typeof CUR_USER!=='undefined'&&CUR_USER)?CUR_USER.email:'system';
  S.audit.unshift({
    at:new Date().toISOString(),
    atStr:new Date().toLocaleString('en-IN'),
    user,
    action:String(action||''),
    target:String(target||''),
    oldVal:String(oldVal||''),
    newVal:String(newVal||'')
  });
  if(S.audit.length>500)S.audit.length=500;
}
function reconcilePaidWithInv(showToast=true){
  if(!Array.isArray(S.paid)||!Array.isArray(S.inv)||!S.paid.length||!S.inv.length)return {restored:0,review:0};
  const invByKey=new Map(), invByBase=new Map(), invByInvDtAmt=new Map();
  const isSpecificInvNo=inv=>{const n=normKeyPart(inv);return n.length>=3 && n!=='multiple invoices';};
  S.inv.forEach(r=>{
    const amt=+val(r,5)||0;
    if(amt<=0)return;
    const k=getInvStableKey(r);
    const invNo=val(r,4);
    const invDt=pd(val(r,6));
    const b=buildStableKeyBase(r.f?.[2],invNo,invDt);
    invByKey.set(k,r);
    if(!invByBase.has(b))invByBase.set(b,r);
    if(isSpecificInvNo(invNo) && isValidDate(invDt)){
      const ida=normKeyPart(invNo)+'|'+invDt+'|'+Math.round(amt);
      if(!invByInvDtAmt.has(ida))invByInvDtAmt.set(ida,r);
    }
  });
  const keptPaid=[];
  const reviewList=Array.isArray(S.needsReview)?S.needsReview.filter(x=>x&&(invByKey.has(x.normKey)||invByBase.has(x.baseKey))):[];
  const reviewSeen=new Set(reviewList.map(x=>x.normKey||x.baseKey));
  let restored=0,reviewAdded=0;
  S.paid.forEach(p=>{
    enrichPaidEntry(p);
    const base=buildStableKeyBase(p.vendor,p.invNo,p.invDate);
    let match=invByKey.get(p.normKey)||invByBase.get(base);
    if(!match && isSpecificInvNo(p.invNo) && isValidDate(p.invDate)){
      const ida1=normKeyPart(p.invNo)+'|'+p.invDate+'|'+Math.round(+p.origAmt||+p.paid||0);
      const ida2=normKeyPart(p.invNo)+'|'+p.invDate+'|'+Math.round(+p.paid||0);
      match=invByInvDtAmt.get(ida1)||invByInvDtAmt.get(ida2);
    }
    if(match && (+val(match,5)||0)>0){
      if(!hasPaidUtr(p)){
        restored++;
        addAudit('Auto-Restored to Outstanding',`${p.vendor} · ${p.invNo}`,'Payment Complete (No UTR)','Outstanding ('+inr(+val(match,5)||0)+')');
        return;
      }else{
        keptPaid.push(p);
        if(!reviewSeen.has(p.normKey)){
          reviewSeen.add(p.normKey);
          reviewList.unshift({
            normKey:p.normKey,
            baseKey:base,
            vendor:p.vendor,
            invNo:p.invNo,
            invDate:p.invDate,
            paidAmt:p.paid,
            pendingAmt:+val(match,5)||0,
            utr:p.utr||(p.utrs[0]?.utr||'UTR'),
            paidAt:p.at,
            detectedAt:TODAY
          });
          reviewAdded++;
        }
        return;
      }
    }
    keptPaid.push(p);
  });
  S.paid=keptPaid;
  S.needsReview=reviewList.slice(0,200);
  if(restored && showToast){
    toast(restored+' invoices restored to Outstanding');
  }
  return {restored,review:reviewAdded};
}
function netPayableOf(r){
  const gross=+val(r,5)||0;
  const tds=r && r.tdsAmt!=null && isFinite(+r.tdsAmt)?+r.tdsAmt:(r && r.tdsRate?Math.round(gross*(+r.tdsRate/100)):0);
  return Math.max(0,gross-tds);
}

const isValidDate=s=>/^\d{4}-\d{2}-\d{2}/.test(String(s||''));
const val=(r,j)=>j in r.ed?r.ed[j]:r.f[j],odOf=r=>{const v=val(r,10);return v!==''&&isFinite(v)?+v:(isValidDate(val(r,8))?od(val(r,8)):-9999)};

function pd(v){
  if(v===''||v==null)return '';
  if(typeof v==='number')return v>20000?new Date(Math.round((v-25569)*864e5)).toISOString().slice(0,10):'';
  v=String(v).trim();
  let m=v.match(/^(\d{1,2})[-\/ ]([A-Za-z]{3})[a-z]*[-\/ ,]*(\d{2,4})$/);
  if(m){let y=+m[3];if(y<100)y+=2000;const mo=MON[m[2].toLowerCase()];if(mo!==undefined&&y>=2000&&y<=2100)return iso(y,mo,+m[1])}
  else{m=v.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return m[0]}
  return v;
}

function toast(t){const e=$('#toast');e.innerHTML=IC.check+'<span>'+esc(t)+'</span>';e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),3500);}
function closeModal(){destroyCharts(PCH);CUR_POP_VENDOR='';$('#dlg').classList.remove('xl');$('#dlg').close();}
function modal(h,xl=false){destroyCharts(PCH);$('#dlg').classList.toggle('xl',xl);$('#dc').innerHTML=h;if(!$('#dlg').open)$('#dlg').showModal();}
$('#dlg').addEventListener('close',()=>{destroyCharts(PCH);$('#dlg').classList.remove('xl');});
$('#dlg').addEventListener('click',e=>{if(e.target===$('#dlg'))closeModal();});

const ask=m=>new Promise(res=>{
  modal(`<h3 style="margin-bottom:8px">Confirm Action</h3><p style="white-space:pre-line;color:var(--mut);margin:0 0 18px">${esc(m)}</p><div class="row" style="justify-content:flex-end;margin:0"><button class="btn" id="n">Cancel</button><button class="btn pri" id="y">Yes, Proceed</button></div>`,false);
  $('#y').onclick=()=>{closeModal();res(true)};$('#n').onclick=()=>{closeModal();res(false)};$('#dlg').oncancel=()=>res(false);
});
document.addEventListener('click',e=>{
  $$('details.ms[open]').forEach(d=>{if(!d.contains(e.target))d.open=false});
  const vd=$('#vLookupDrop');if(vd&&!e.target.closest('.v-lookup-box'))vd.classList.remove('on');
});

const SITES=[['Haryana',/har[a]?yana|gurgaon|gurugram|\bhr\b|\bggn\b/i],['West Bengal',/west ?bengal|kolkata|\bwb\b|\bkol\b/i],['Bengaluru',/\bblr\b|\bka\b|bangalore|bengaluru|karnataka/i],['Pune',/pune|\bpun\b|\bpnq\b/i],['Mumbai',/mumbai|\bmum\b|\bbom\b/i]];
const nsite=t=>{for(const[n,r]of SITES)if(r.test(String(t||'')))return n;return ''};
const canonS=x=>String(x).trim().replace(/^UAPL\s*-\s*/i,'').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
function parseBookingSite(raw){
  const s=String(raw||'').trim();
  if(!s||s==='-'||s==='--')return '';
  const hit=nsite(s);
  if(hit)return hit;
  if(/^hyd$/i.test(s))return 'Hyderabad';
  return canonS(s);
}
const sortSite=(a,b)=>(+(a==='Unassigned'||a==='Multiple sites')-+(b==='Unassigned'||b==='Multiple sites'))||a.localeCompare(b);

let MM=new Map();
function enr1(r,i){
  const m=MM.get(nk(r.f[2])),bs=parseBookingSite(val(r,16)),n=nsite(val(r,3)),ms=m&&m.s.length?m.s:null;
  const sites=bs?[bs]:(ms?(ms.length===1?ms:n&&ms.includes(n)?[n]:ms):(n?[n]:['Unassigned']));
  return{r,i,v:r.f[2],cat:r.cat||'Uncategorized',sites,site:sites.length>1?'Multiple sites':sites[0],bookingSite:bs||String(val(r,16)||'').trim(),types:m&&m.d.Type?m.d.Type.split(' / '):[],amt:+val(r,5)||0,od:odOf(r),cp:+val(r,7)||0,due:val(r,8)}
}
function enr(){MM=new Map(S.master.map(m=>[nk(m.v),m]));return S.inv.map((r,i)=>enr1(r,i))}
async function readWB(f){return XLSX.read(await f.arrayBuffer(),{type:'array'})}

function parseOut(wb){
  const out=[];
  for(const sn of wb.SheetNames){
    const R=XLSX.utils.sheet_to_json(wb.Sheets[sn],{header:1,raw:true,defval:''});
    let h=-1;
    for(let i=0;i<Math.min(R.length,40);i++){const j=R[i].map(x=>String(x).toLowerCase()).join('|');if(j.includes('vendor name')&&j.includes('invoice no')){h=i;break}}
    if(h<0)continue;
    const H=R[h].map(x=>String(x).toLowerCase().replace(/\s+/g,' ').trim()),ix=COLS.map((c,idx)=>idx===16?H.findIndex(x=>x.includes('booking site')||x.includes('invoice booking')||x.includes('invoice site')||x==='site'):H.findIndex(x=>x.includes(c[2])));
    let cat='';
    const ws=wb.Sheets[sn];
    for(let i=h+1;i<R.length;i++){
      const r=R[i],f=COLS.map((c,j)=>{const v=ix[j]<0?'':r[ix[j]];if(j===4){const cell=ix[j]>=0&&ws?ws[XLSX.utils.encode_cell({r:i,c:ix[j]})]:null;return invNoAsText(v,cell);}if(c[1]==='d')return pd(v);if(c[1]==='n'){const x=parseFloat(String(v).replace(/,/g,''));return v===''||isNaN(x)?'':x}return String(v).trim()});
      if(f[2]&&!f[4]&&f[5]==='')cat=f[2];
      if(!f[2]||!f[4]||f[5]===''||/^(grand\s*)?(sub-?\s*)?total\b/i.test(f[2].trim()))continue;
      out.push({f,cat,ed:{}})
    }
  }
  assignStableKeys(out);
  return out;
}

function parseMas(wb){
  const sn=wb.SheetNames.includes('Main Sheet')?'Main Sheet':wb.SheetNames[0];
  const R=XLSX.utils.sheet_to_json(wb.Sheets[sn],{defval:''});
  if(!R.length)return[];
  const ks=Object.keys(R[0]);
  const kv=ks.find(k=>/vendor name/i.test(k))||ks.find(k=>/vendor|party|supplier/i.test(k))||ks[0];
  const kS=ks.find(k=>/owner site/i.test(k))||ks.find(k=>/site|location|receiving/i.test(k)&&!/with vendor/i.test(k));
  const mp=new Map();
  for(const r of R){
    const v=String(r[kv]).trim();if(!v)continue;
    let e=mp.get(nk(v));if(!e){e={v,s:[],d:{}};mp.set(nk(v),e)}
    if(kS){const c=canonS(r[kS]);if(c&&!e.s.includes(c))e.s.push(c)}
    ks.forEach(k=>{if(k===kv||k===kS||/^sl\b|site with vendor/i.test(k))return;const x=String(r[k]).trim();if(!x)return;const a=e.d[k]?e.d[k].split(' / '):[];if(!a.includes(x))a.push(x);e.d[k]=a.join(' / ')})
  }
  return[...mp.values()];
}

async function upOut(e){
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const rows=parseOut(await readWB(f));
    if(!rows.length){toast('No invoice rows found. Sheet needs Vendor Name & Invoice No.');return}
    const old=new Map(S.inv.map(r=>[r.k,r])),nw=new Map(rows.map(r=>[r.k,r])),add=[];
    old.forEach((o,k)=>{const n=nw.get(k);if(!n)add.push({r:o,at:TODAY,kind:'Full',paid:+val(o,5)||0});else{const d=(+val(o,5)||0)-(+n.f[5]||0);if(d>1)add.push({r:o,at:TODAY,kind:'Part',paid:d})}});
    rows.forEach(n=>{const o=old.get(n.k);if(o)n.ed=o.ed||{}});
    let ok=false;
    if(old.size&&add.length){
      const w=add.length>old.size*0.4?'\n\nNote: This is a large share of previous data. Ensure you uploaded the complete sheet.':'';
      ok=await ask(add.length+' invoice(s) worth '+inr(add.reduce((s,x)=>s+x.paid,0))+' were in earlier data but are missing or reduced now.\nMove them to Payment Complete?'+w)
    }
    if(ok)S.paid=add.concat(S.paid);
    S.inv=rows;S.asof=f.name+'|'+TODAY;SEL.clear();sv();LS.s('asof',S.asof);
    toast(rows.length+' invoices loaded'+(ok?' · '+add.length+' moved to Paid':''));render();
  }catch(err){toast('Could not read this file')}
}

async function upMas(e){
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const m=parseMas(await readWB(f));
    if(!m.length){toast('No vendors found in this file');return}
    if(S.master.length&&!await ask('Replace current master ('+S.master.length+' vendors) with '+m.length+' vendors?'))return;
    S.master=m;LS.s('master',m);toast(m.length+' vendors loaded');render();
  }catch(err){toast('Could not read this file')}
}

function dl(name,wb){try{XLSX.writeFile(wb,name);toast('Downloaded '+name)}catch(e){toast('Download failed')}}
const wbk=(sheets,name)=>{const wb=XLSX.utils.book_new();sheets.forEach(([n,a])=>XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(a),n));dl(name,wb);};
const SITE_XL_COLORS={
  'pune':'E0F2FE',
  'haryana':'FEF3C7',
  'west bengal':'FCE7F3',
  'bengaluru':'EDE9FE',
  'mumbai':'DCFCE7'
};
function wbkStyled(sheets,name){
  try{
    if(typeof XLSX==='undefined'||!XLSX.utils||!XLSX.writeFile)throw new Error('XLSX missing');
    const wb=XLSX.utils.book_new();
    const border={top:{style:'thin',color:{rgb:'D1D5DB'}},bottom:{style:'thin',color:{rgb:'D1D5DB'}},left:{style:'thin',color:{rgb:'D1D5DB'}},right:{style:'thin',color:{rgb:'D1D5DB'}}};
    sheets.forEach(([sheetName,aoa,meta={}])=>{
      const ws=XLSX.utils.aoa_to_sheet(aoa);
      const rows=aoa.length, cols=rows?aoa[0].length:0;
      const amtCols=new Set(meta.amtCols||[]);
      const dateCols=new Set(meta.dateCols||[]);
      const siteCol=meta.siteCol!=null?meta.siteCol:-1;
      const overdueRows=new Set(meta.overdueRows||[]);
      const colWidths=Array.from({length:cols},(_,c)=>Math.max(10,String(aoa[0]?.[c]||'').length+4));
      for(let r=0;r<rows;r++){
        const isHdr=r===0;
        const isOverdue=!isHdr && overdueRows.has(r);
        const isBanded=!isHdr && !isOverdue && (r%2===0);
        for(let c=0;c<cols;c++){
          const addr=XLSX.utils.encode_cell({r,c});
          if(!ws[addr])ws[addr]={t:'s',v:''};
          const cell=ws[addr];
          const strVal=cell.v==null?'':String(cell.v);
          colWidths[c]=Math.min(44,Math.max(colWidths[c],strVal.length+3));
          if(isHdr){
            cell.s={
              font:{bold:true,color:{rgb:'FFFFFF'},sz:10,name:'Calibri'},
              fill:{patternType:'solid',fgColor:{rgb:'10281C'}},
              alignment:{vertical:'center',horizontal:amtCols.has(c)?'right':'left',wrapText:true},
              border
            };
          }else{
            let fillRgb=isOverdue?'FEE2E2':(isBanded?'F6FBF7':'FFFFFF');
            let fontRgb=isOverdue?'991B1B':'111827';
            let isBold=false;
            if(c===siteCol){
              const sKey=String(cell.v||'').toLowerCase().trim();
              if(SITE_XL_COLORS[sKey]){fillRgb=SITE_XL_COLORS[sKey];fontRgb='0F172A';isBold=true;}
            }
            if(amtCols.has(c)&&cell.v!==''&&cell.v!=null&&isFinite(+cell.v)){
              cell.t='n';cell.v=+cell.v;cell.z='#,##0';
            }
            cell.s={
              font:{bold:isBold,color:{rgb:fontRgb},sz:10,name:'Calibri'},
              fill:{patternType:'solid',fgColor:{rgb:fillRgb}},
              alignment:{vertical:'center',horizontal:amtCols.has(c)?'right':(dateCols.has(c)?'center':'left')},
              border
            };
            if(amtCols.has(c))cell.s.numFmt='#,##0';
          }
        }
      }
      ws['!cols']=colWidths.map(w=>({wch:w}));
      if(rows>1&&cols>0){
        ws['!autofilter']={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:rows-1,c:cols-1}})};
      }
      ws['!views']=[{state:'frozen',ySplit:1}];
      ws['!freeze']={xSplit:0,ySplit:1};
      XLSX.utils.book_append_sheet(wb,ws,String(sheetName).slice(0,31));
    });
    XLSX.writeFile(wb,name);
    toast('Downloaded '+name);
  }catch(e){
    wbk(sheets.map(([n,a])=>[n,a]),name);
  }
}

function exportBackup(){
  S.lastBackup=TODAY;LS.s('asof',S.asof||'');
  const blob=new Blob([JSON.stringify(S)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`Vendor_Planner_Backup_${TODAY}.json`;a.click();URL.revokeObjectURL(a.href);toast('Backup JSON downloaded');
}
async function importBackup(e){
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    const data=JSON.parse(await f.text());
    if(!Array.isArray(data.inv)||!Array.isArray(data.paid)||!Array.isArray(data.master)){toast('Invalid backup file');return}
    if(!await ask('Restore this backup? Current data will be replaced.'))return;
    S=data;SEL.clear();sv();LS.s('master',S.master);LS.s('asof',S.asof||'');toast('Backup restored successfully');render();
  }catch(err){toast('Could not read backup file')}
}

