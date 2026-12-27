/* === EXCEL-STYLE TABLE HEADER MULTI-FILTER & SORT ENGINE === */
const XL={state:{},sort:{},active:null};
function xlPopEl(){let el=$('#xlPop');if(!el){el=document.createElement('div');el.id='xlPop';el.hidden=true;el.onclick=e=>e.stopPropagation();document.body.appendChild(el);}return el;}
function xlClose(){const el=$('#xlPop');if(el)el.hidden=true;XL.active=null;}
document.addEventListener('click',e=>{if(!e.target.closest('#xlPop')&&!e.target.closest('.xl-btn'))xlClose();});
window.addEventListener('scroll',e=>{if(!e.target||!e.target.closest||!e.target.closest('#xlPop'))xlClose();},true);
function xlCellVal(td){if(!td)return'(Blank)';const pills=[...td.querySelectorAll('.pill')].map(p=>p.textContent.trim()).filter(Boolean);const txt=(pills.length?pills.join(', '):td.textContent).replace(/\s+/g,' ').trim();return txt||'(Blank)';}
function xlParseNum(s){const clean=s.replace(/[₹,\s]/g,'').replace(/d$/i,'');return/^[-+]?\d+(\.\d+)?$/.test(clean)?parseFloat(clean):NaN;}

function xlEnhanceTables(){
  $$('main .tw table').forEach((tbl,idx)=>{
    const thead=tbl.querySelector('thead'),tbody=tbl.querySelector('tbody');if(!thead||!tbody)return;
    const hRow=thead.querySelector('tr');if(!hRow)return;
    const tid=tbl.dataset.xltid||`${T}_tbl_${idx}`;tbl.dataset.xltid=tid;XL.state[tid]=XL.state[tid]||{};
    [...hRow.children].forEach((th,cIdx)=>{
      if(th.querySelector('input[type=checkbox]'))return;
      const rawTitle=th.dataset.xlTitle||th.textContent.trim();
      if(!rawTitle||/^(action|actions|view|plan)$/i.test(rawTitle))return;
      th.dataset.xlTitle=rawTitle;
      const isOn=XL.state[tid][cIdx]&&XL.state[tid][cIdx].size>0,sDir=XL.sort[tid]?.colIdx===cIdx?XL.sort[tid].dir:0,arrow=sDir===1?'▲':sDir===-1?'▼':'';
      th.innerHTML=`<div class="xl-th"><span>${esc(rawTitle)}${arrow?' <small>'+arrow+'</small>':''}</span><button type="button" class="xl-btn ${isOn?'on':''}" title="Filter ${esc(rawTitle)}" onclick="xlOpen(event,'${tid}',${cIdx})"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg></button></div>`;
    });
    xlApply(tbl);
  });
}

function xlOpen(ev,tid,cIdx){
  ev.stopPropagation();const btn=ev.currentTarget,tbl=btn.closest('table'),tbody=tbl.querySelector('tbody'),pop=xlPopEl();
  if(XL.active&&XL.active.tid===tid&&XL.active.colIdx===cIdx&&!pop.hidden){xlClose();return;}
  XL.active={tid,colIdx:cIdx};
  const otherFilters=XL.state[tid]||{},valsSet=new Set();
  [...tbody.querySelectorAll('tr')].forEach(tr=>{
    if(tr.classList.contains('tot')||tr.classList.contains('grp'))return;
    let passOther=true;for(const[k,allowed]of Object.entries(otherFilters)){if(+k===cIdx||!allowed||!allowed.size)continue;if(!allowed.has(xlCellVal(tr.children[+k]))){passOther=false;break;}}
    if(passOther)valsSet.add(xlCellVal(tr.children[cIdx]));
  });
  const vals=[...valsSet].sort((a,b)=>{const na=xlParseNum(a),nb=xlParseNum(b);if(!isNaN(na)&&!isNaN(nb))return na-nb;return a.localeCompare(b,undefined,{numeric:true});});
  const curSel=otherFilters[cIdx],hasFilter=curSel&&curSel.size>0;
  pop.innerHTML=`<div class="xl-sort"><button type="button" class="btn xs" onclick="xlDoSort('${tid}',${cIdx},1)">↑ Sort A–Z / Low</button><button type="button" class="btn xs" onclick="xlDoSort('${tid}',${cIdx},-1)">↓ Sort Z–A / High</button></div><div class="search-wrap">${IC.search}<input id="xlSearchIn" type="search" placeholder="Search values..." oninput="xlSearchVals(this.value)"></div><div class="mb"><button type="button" class="btn xs pri" onclick="xlTickAll(1)">Select All</button><button type="button" class="btn xs" onclick="xlTickAll(0)">Clear All</button></div><div class="xl-list" id="xlValList">${vals.map(v=>`<label><input type="checkbox" value="${esc(v)}" ${!hasFilter||curSel.has(v)?'checked':''}><span>${esc(v)}</span></label>`).join('')||'<p class="note" style="padding:6px">No values</p>'}</div><div class="xl-act">${hasFilter?`<button type="button" class="btn xs bad" onclick="xlResetCol('${tid}',${cIdx})">Reset Filter</button>`:''}<button type="button" class="btn xs" onclick="xlClose()">Cancel</button><button type="button" class="btn xs pri" onclick="xlCommit('${tid}',${cIdx})">OK (Apply)</button></div>`;
  pop.hidden=false;const r=btn.getBoundingClientRect();
  pop.style.left=Math.min(window.innerWidth-pop.offsetWidth-12,Math.max(10,r.left))+'px';
  pop.style.top=Math.min(window.innerHeight-pop.offsetHeight-12,r.bottom+6)+'px';
  setTimeout(()=>$('#xlSearchIn')?.focus(),30);
}

function xlSearchVals(q){const term=q.toLowerCase();$$('#xlValList label').forEach(l=>{l.style.display=l.textContent.toLowerCase().includes(term)?'':'none';});}
function xlTickAll(on){$$('#xlValList label').forEach(l=>{if(l.style.display==='none')return;l.firstElementChild.checked=!!on;});}
function xlCommit(tid,cIdx){const boxes=$$('#xlValList input[type=checkbox]'),checked=boxes.filter(b=>b.checked).map(b=>b.value);XL.state[tid]=XL.state[tid]||{};if(!boxes.length||checked.length===boxes.length)delete XL.state[tid][cIdx];else XL.state[tid][cIdx]=new Set(checked);xlClose();xlEnhanceTables();}
function xlResetCol(tid,cIdx){if(XL.state[tid])delete XL.state[tid][cIdx];xlClose();xlEnhanceTables();}
function xlDoSort(tid,cIdx,dir){XL.sort[tid]={colIdx:cIdx,dir};xlClose();xlEnhanceTables();}

function xlApply(tbl){
  const tid=tbl.dataset.xltid,tbody=tbl.querySelector('tbody');if(!tbody)return;
  const filters=XL.state[tid]||{},sortCfg=XL.sort[tid];
  if(sortCfg){
    const allRows=[...tbody.querySelectorAll('tr')],dataRows=allRows.filter(r=>!r.classList.contains('tot')&&!r.classList.contains('grp')),totRows=allRows.filter(r=>r.classList.contains('tot'));
    if(!allRows.some(r=>r.classList.contains('grp'))){
      dataRows.sort((ra,rb)=>{const va=xlCellVal(ra.children[sortCfg.colIdx]),vb=xlCellVal(rb.children[sortCfg.colIdx]),na=xlParseNum(va),nb=xlParseNum(vb);if(!isNaN(na)&&!isNaN(nb))return(na-nb)*sortCfg.dir;return va.localeCompare(vb,undefined,{numeric:true})*sortCfg.dir;});
      dataRows.forEach(r=>tbody.appendChild(r));totRows.forEach(r=>tbody.appendChild(r));
    }
  }
  [...tbody.querySelectorAll('tr')].forEach(tr=>{
    if(tr.classList.contains('tot')||tr.classList.contains('grp'))return;
    let show=true;for(const[k,allowed]of Object.entries(filters)){if(!allowed||!allowed.size)continue;if(!allowed.has(xlCellVal(tr.children[+k]))){show=false;break;}}
    tr.style.display=show?'':'none';
  });
  let curGrp=null,grpVis=0;
  [...tbody.querySelectorAll('tr')].forEach(tr=>{
    if(tr.classList.contains('grp')){if(curGrp)curGrp.style.display=grpVis>0?'':'none';curGrp=tr;grpVis=0;}
    else if(!tr.classList.contains('tot')&&tr.style.display!=='none')grpVis++;
  });
  if(curGrp)curGrp.style.display=grpVis>0?'':'none';
}

const _xlOrigRender=render;render=function(){_xlOrigRender();xlEnhanceTables();};
const _xlOrigPRes=pRes;pRes=function(){_xlOrigPRes();xlEnhanceTables();};
const _xlOrigPTab=pTab;pTab=function(){_xlOrigPTab();xlEnhanceTables();};
const _xlOrigMTab=mTab;mTab=function(){_xlOrigMTab();xlEnhanceTables();};
const _xlOrigRunSim=runSim;runSim=function(){_xlOrigRunSim();xlEnhanceTables();};

const _xlOrigReset=resetFilters;
resetFilters=function(){Object.keys(XL.state).forEach(k=>{if(k.startsWith('plan_'))delete XL.state[k];});Object.keys(XL.sort).forEach(k=>{if(k.startsWith('plan_'))delete XL.sort[k];});_xlOrigReset();};

const _xlOrigExpPlan=expPlan;
expPlan=function(onlySel=false){
  const tbl=$('#t-plan table[data-xltid$="_tbl_1"]');if(!tbl||onlySel){_xlOrigExpPlan(onlySel);return;}
  const visIdx=new Set();
  [...tbl.querySelectorAll('tbody tr')].forEach(tr=>{if(tr.classList.contains('tot')||tr.style.display==='none')return;const chk=tr.querySelector('.row-chk');if(chk){const m=chk.getAttribute('onchange')?.match(/togSel\((\d+)/);if(m)visIdx.add(+m[1]);}});
  let{L}=flt();L=L.filter(e=>visIdx.has(e.i));if(!L.length){toast('Nothing to download');return;}
  const vm=new Map();L.forEach(e=>{let o=vm.get(e.v);if(!o){o={v:e.v,s:new Set,n:0,amt:0};vm.set(e.v,o);}e.sites.forEach(s=>o.s.add(s));o.n++;o.amt+=e.amt;});
  const V=[...vm.values()].sort((a,b)=>b.amt-a.amt);
  wbk([['Payment Plan',[COL_ORDER.map(j=>COLS[j][0]),...L.map(e=>COL_ORDER.map(j=>xv(COLS[j],val(e.r,j)))),COL_ORDER.map(j=>j===2?'Total':j===5?Math.round(sum(L)*100)/100:'')]],['Vendor Summary',[['Vendor','Site','Invoices','Amount'],...V.map(x=>[x.v,[...x.s].join(', '),x.n,Math.round(x.amt)])]]],`Payment_Plan_Filtered_${TODAY}.xlsx`);
};
