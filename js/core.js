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

let S={inv:[],paid:[],master:[],asof:'',utr:[]};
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
  ['30-60','n','30-60'],['60-91','n','60-91'],['>91','n','>91'],['Remark','t','remark']
];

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

const SITES=[['Haryana',/har[a]?yana|gurgaon|gurugram/i],['West Bengal',/west ?bengal|kolkata/i],['Bengaluru',/\bblr\b|bangalore|bengaluru/i],['Pune',/pune/i],['Mumbai',/mumbai/i]];
const nsite=t=>{for(const[n,r]of SITES)if(r.test(t))return n;return ''};
const canonS=x=>String(x).trim().replace(/^UAPL\s*-\s*/i,'').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
const sortSite=(a,b)=>(+(a==='Unassigned'||a==='Multiple sites')-+(b==='Unassigned'||b==='Multiple sites'))||a.localeCompare(b);

let MM=new Map();
function enr1(r,i){
  const m=MM.get(nk(r.f[2])),n=nsite(val(r,3)),ms=m&&m.s.length?m.s:null;
  const sites=ms?(ms.length===1?ms:n&&ms.includes(n)?[n]:ms):(n?[n]:['Unassigned']);
  return{r,i,v:r.f[2],cat:r.cat||'Uncategorized',sites,site:sites.length>1?'Multiple sites':sites[0],types:m&&m.d.Type?m.d.Type.split(' / '):[],amt:+val(r,5)||0,od:odOf(r),cp:+val(r,7)||0,due:val(r,8)}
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
    const H=R[h].map(x=>String(x).toLowerCase().replace(/\s+/g,' ')),ix=COLS.map(c=>H.findIndex(x=>x.includes(c[2])));
    let cat='';
    for(let i=h+1;i<R.length;i++){
      const r=R[i],f=COLS.map((c,j)=>{const v=ix[j]<0?'':r[ix[j]];if(c[1]==='d')return pd(v);if(c[1]==='n'){const x=parseFloat(String(v).replace(/,/g,''));return v===''||isNaN(x)?'':x}return String(v).trim()});
      if(f[2]&&!f[4]&&f[5]==='')cat=f[2];
      if(!f[2]||!f[4]||f[5]===''||/total/i.test(f[2]))continue;
      out.push({f,cat,ed:{}})
    }
  }
  const c={};out.forEach(r=>{const b=nk(r.f[2])+'|'+nk(r.f[4]);c[b]=(c[b]||0)+1;r.k=b+'#'+c[b]});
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

function exportBackup(){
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

