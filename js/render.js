const E=`<div class="empty"><div class="empty-ic">${IC.upload}</div><h2>Start with your Outstanding Sheet</h2><p>Click the <b>Upload Sheet</b> button at the top right (.xlsx, .xls, .csv).<br>Data stays securely synced in Firebase Cloud.</p></div>`;
const k=(t,v,s,c='',ic=IC.wallet,oc='')=>`<div class="kpi ${c}${oc?' click':''}" ${oc?`onclick="${oc}" title="Click for financial breakdown pop-up"`:''}><div class="kpi-body"><span>${t}</span><b>${v}</b><small>${s}</small></div><div class="kpi-ic">${ic}</div></div>`;

function updateBadges(){const R=enr();$('#cnt-plan').textContent=R.filter(e=>e.od>=0).length;$('#cnt-paid').textContent=S.paid.length;$('#cnt-mast').textContent=S.master.length;}
function go(t){T=t;$$('nav button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));$$('main>section').forEach(s=>s.hidden=s.id!=='t-'+t);render();}
function render(){
  destroyCharts(CH);destroyCharts(PLCH);
  const a=S.asof.split('|');
  $('#meta').innerHTML=S.asof?`<span class="dot"></span> ${esc(a[0])} · Updated ${fd(a[1])}`:`<span class="dot off"></span> UAPL Financial Control · Secured Cloud Sync`;
  updateBadges();({dash:rDash,fin:rFin,plan:rPlan,paid:rPaid,mast:rMast})[T]();
}

function pick(s){Object.assign(F,{vendor:new Set,type:new Set,cat:new Set,st:'due',q:'',chip:''});F.site=new Set(s==='Multiple sites'?[]:[s]);SEL.clear();closeModal();go('plan');}
function isolateVendorInPlan(vName){Object.assign(F,{site:new Set,type:new Set,cat:new Set,st:'all',q:'',chip:''});F.vendor=new Set([vName]);SEL.clear();closeModal();go('plan');}
function resetFilters(){Object.assign(F,{site:new Set,type:new Set,cat:new Set,vendor:new Set,st:'due',q:'',multi:true,chip:''});SEL.clear();rPlan();toast('Filters reset');}

function allVendorsDirectory(){
  const R=enr(),mp=new Map();
  const touch=v=>{const key=nk(v);if(!mp.has(key))mp.set(key,{v,openAmt:0,odAmt:0,openCnt:0,paidAmt:0,paidCnt:0,sites:new Set});return mp.get(key)};
  S.master.forEach(m=>{const o=touch(m.v);m.s.forEach(s=>o.sites.add(s))});
  R.forEach(e=>{const o=touch(e.v);o.openAmt+=e.amt;o.openCnt++;if(e.od>=0)o.odAmt+=e.amt;e.sites.forEach(s=>o.sites.add(s))});
  S.paid.forEach(p=>{const o=touch(p.r.f[2]);o.paidAmt+=p.paid;o.paidCnt++});
  return[...mp.values()].sort((a,b)=>(b.openAmt+b.paidAmt)-(a.openAmt+a.paidAmt));
}

function filterVLookup(q){
  const drop=$('#vLookupDrop');if(!drop)return;
  const term=nk(q);
  const list=allVendorsDirectory().filter(x=>!term||nk(x.v+' '+[...x.sites].join(' ')).includes(term)).slice(0,25);
  drop.innerHTML=list.length?list.map(x=>`<div class="v-drop-item" data-v="${esc(x.v)}" onclick="openVendor360(this.dataset.v);$('#vLookupDrop').classList.remove('on')"><div><div class="vn">${esc(x.v)}</div><div class="vs">${[...x.sites].join(', ')||'Unassigned'} · ${x.openCnt} Open · ${x.paidCnt} Paid</div></div><div style="text-align:right"><div style="font-weight:700;color:${x.odAmt>0?'var(--bad)':'var(--ink)'}">${inrS(x.openAmt)}</div><div class="vs" style="color:var(--ok)">Paid: ${inrS(x.paidAmt)}</div></div></div>`).join(''):'<div style="padding:14px;text-align:center;color:var(--mut)">No matching vendor found</div>';
  drop.classList.add('on');
}

function finMetrics(R){
  const tot=sum(R),pay=R.filter(e=>e.od>=0),payAmt=sum(pay),crit=R.filter(e=>e.od>90),critAmt=sum(crit);
  const w7=R.filter(e=>e.od<0&&e.od>=-7),w7Amt=sum(w7),w14=R.filter(e=>e.od<0&&e.od>=-14),w14Amt=sum(w14),w30=R.filter(e=>e.od<0&&e.od>=-30),w30Amt=sum(w30);
  const wAvgOd=payAmt?Math.round(pay.reduce((s,e)=>s+e.amt*e.od,0)/payAmt):0;
  const withCp=R.filter(e=>e.cp>0),avgCp=withCp.length?Math.round(withCp.reduce((s,e)=>s+e.cp,0)/withCp.length):0;
  const vm={};pay.forEach(e=>vm[e.v]=(vm[e.v]||0)+e.amt);
  const vSort=Object.entries(vm).sort((a,b)=>b[1]-a[1]);
  const top3Amt=vSort.slice(0,3).reduce((s,x)=>s+x[1],0),top5Amt=vSort.slice(0,5).reduce((s,x)=>s+x[1],0);
  return{tot,pay,payAmt,crit,critAmt,w7,w7Amt,w14,w14Amt,w30,w30Amt,wAvgOd,avgCp,vSort,top3Amt,top5Amt,unmap:R.filter(e=>e.site==='Unassigned'),paidTot:S.paid.filter(x=>!x.historical).reduce((s,x)=>s+x.paid,0)};
}

function initChartDefaults(){if(!window.Chart)return;Chart.defaults.color=getC('--mut');Chart.defaults.borderColor=getC('--line');}

/* 1. VENDOR 360 POP-UP */
function openVendor360(vName,tab='open'){
  CUR_POP_VENDOR=vName;CUR_POP_TAB=tab;
  const R=enr().filter(e=>nk(e.v)===nk(vName)),P=S.paid.map((p,idx)=>({p,idx})).filter(x=>nk(x.p.r.f[2])===nk(vName)),m=S.master.find(x=>nk(x.v)===nk(vName));
  const openTot=sum(R),odList=R.filter(e=>e.od>=0),odTot=sum(odList),ndTot=openTot-odTot,paidTot=P.reduce((s,x)=>s+x.p.paid,0),lifeVol=openTot+paidTot;
  const settledPct=lifeVol?Math.round((paidTot/lifeVol)*100):0,maxOd=R.length?Math.max(...R.map(e=>e.od)):0;
  const withCp=R.filter(e=>e.cp>0),avgCp=withCp.length?Math.round(withCp.reduce((s,e)=>s+e.cp,0)/withCp.length):0;
  const riskCls=maxOd>90?'bad':maxOd>=30?'amb':maxOd>=0?'inf':'ok',riskTxt=maxOd>90?'Critical Overdue':maxOd>=30?'High Risk':maxOd>=0?'Payment Due':'Healthy';
  const sites=m&&m.s.length?m.s:[...new Set(R.flatMap(e=>e.sites))];

  modal(`<div class="pop-head"><div><div class="pop-title">${IC.user} ${esc(vName)} <span class="pill ${riskCls}">${riskTxt}${maxOd>0?' · Max '+maxOd+'d':''}</span></div><div class="row" style="margin:6px 0 0;gap:6px">${sites.map(s=>`<span class="pill site">${esc(s)}</span>`).join('')}${m&&m.d.Type?`<span class="pill">${esc(m.d.Type)}</span>`:''}${m&&Object.entries(m.d).filter(([k])=>k!=='Type').slice(0,3).map(([k,v])=>`<span class="note">${esc(k)}: <b>${esc(v)}</b></span>`).join(' · ')}</div></div><div class="row" style="margin:0"><button class="btn sm inf" data-v="${esc(vName)}" onclick="isolateVendorInPlan(this.dataset.v)">${IC.filter} Open in Plan</button><button class="btn sm pri" data-v="${esc(vName)}" onclick="expVendor360(this.dataset.v)">${IC.dl} Export Statement</button><button class="btn sm ghost" onclick="closeModal()">${IC.close}</button></div></div>
  <div class="kpis" style="margin-bottom:14px">${k('Lifetime Volume',inr(lifeVol),(R.length+P.length)+' total bills · '+settledPct+'% paid','pur',IC.trend)}${k('Pending Now',inr(openTot),R.length+' open bills · Not due: '+inrS(ndTot),'',IC.wallet)}${k('Overdue Payable',inr(odTot),odList.length+' overdue · Max '+Math.max(0,maxOd)+'d','bad',IC.alert)}${k('Completed Payments',inr(paidTot),P.length+' settled entries','pri',IC.done)}${k('Avg Credit Period',avgCp?avgCp+' Days':'N/A','Settled Ratio: '+settledPct+'%','amb',IC.cal)}</div>
  <div class="grid" style="margin-bottom:10px"><div class="card" style="padding:12px 14px"><h3 style="font-size:13.5px">${IC.pie} Vendor Payment &amp; Ageing Split</h3><div class="cv-pop"><canvas id="vpPie"></canvas></div></div><div class="card" style="padding:12px 14px"><h3 style="font-size:13.5px">${IC.trend} Financial Comparison (Paid vs Pending Buckets)</h3><div class="cv-pop"><canvas id="vpBar"></canvas></div></div></div>
  <div class="ptabs"><button class="${tab==='open'?'on':''}" onclick="switchVendorTab('open')">Open Invoices (${R.length}) · ${inrS(openTot)}</button><button class="${tab==='paid'?'on':''}" onclick="switchVendorTab('paid')">Completed Payments (${P.length}) · ${inrS(paidTot)}</button><button class="${tab==='all'?'on':''}" onclick="switchVendorTab('all')">Combined Financial Statement (${R.length+P.length})</button></div><div id="vpTabBody"></div>`,true);

  renderVendorTabBody(vName,tab);
  if(!window.Chart)return;
  initChartDefaults();
  const base={responsive:true,maintainAspectRatio:false};
  const b0=sum(R.filter(e=>e.od<0)),b1=sum(R.filter(e=>e.od>=0&&e.od<=30)),b2=sum(R.filter(e=>e.od>30&&e.od<=60)),b3=sum(R.filter(e=>e.od>60&&e.od<=90)),b4=sum(R.filter(e=>e.od>90));
  PCH.push(new Chart($('#vpPie'),{type:'doughnut',data:{labels:['Paid / Cleared','Not Yet Due','0–30d Overdue','31–60d Overdue','61–90d Overdue','>90d Critical'],datasets:[{data:[paidTot,b0,b1,b2,b3,b4],backgroundColor:[getC('--ok'),getC('--c1'),getC('--c2'),getC('--c4'),getC('--c5'),getC('--c3')],borderWidth:2,borderColor:getC('--card')}]},options:{...base,cutout:'58%',plugins:{legend:{position:'right',labels:{boxWidth:10,font:{size:11}}},tooltip:{callbacks:{label:c=>c.label+': '+inr(c.parsed)+' ('+pct(c.parsed,lifeVol)+')'}}}}}));
  PCH.push(new Chart($('#vpBar'),{type:'bar',data:{labels:['Total Paid','Not Due','0–30d','31–60d','61–90d','>90d'],datasets:[{data:[paidTot,b0,b1,b2,b3,b4],backgroundColor:[getC('--ok'),getC('--c1'),getC('--c2'),getC('--c4'),getC('--c5'),getC('--c3')],borderRadius:6}]},options:{...base,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>inr(c.parsed.y)}}},scales:{x:{grid:{display:false}},y:{ticks:{callback:v=>inrS(v)}}}}}));
}

function switchVendorTab(tab){CUR_POP_TAB=tab;$$('.ptabs button').forEach((b,idx)=>b.classList.toggle('on',(idx===0&&tab==='open')||(idx===1&&tab==='paid')||(idx===2&&tab==='all')));renderVendorTabBody(CUR_POP_VENDOR,tab);}

function renderVendorTabBody(vName,tab){
  const el=$('#vpTabBody');if(!el)return;
  const R=enr().filter(e=>nk(e.v)===nk(vName)).sort((a,b)=>b.od-a.od),P=S.paid.map((p,idx)=>({p,idx})).filter(x=>nk(x.p.r.f[2])===nk(vName));
  const canEdit=(CUR_USER&&CUR_USER.role==='admin')||SEC.perms.staffEdit;
  if(tab==='open'){
    el.innerHTML=R.length?`<div class="tw" style="max-height:36vh"><table><thead><tr><th>Invoice No.</th><th>Invoice Date</th><th>Due Date</th><th>Site</th><th>Narration / Remark</th><th class="num">Overdue</th><th class="num">Pending Amt</th>${canEdit?'<th>Action</th>':''}</tr></thead><tbody>${R.map(e=>`<tr><td><b>${esc(val(e.r,4))}</b></td><td>${fd(val(e.r,6))}</td><td>${fd(e.due)}</td><td><span class="pill site">${esc(e.site)}</span></td><td style="max-width:240px;color:var(--mut);font-size:12px">${esc(val(e.r,3)||val(e.r,15)||'-')}</td><td class="num">${e.od>=0?`<span class="pill ${e.od>90?'bad':'amb'}">${e.od} d</span>`:`<span class="pill ok">Due in ${Math.abs(e.od)}d</span>`}</td><td class="num"><b>${inr(e.amt)}</b></td>${canEdit?`<td><div class="act"><button class="btn xs" onclick="edR(${e.i})">${IC.edit}</button><button class="btn xs ok" onclick="payR(${e.i},true)">${IC.check} Paid</button></div></td>`:''}</tr>`).join('')}<tr class="tot"><td colspan="6">Total Open Pending</td><td class="num">${inr(sum(R))}</td>${canEdit?'<td></td>':''}</tr></tbody></table></div>`:'<p class="note" style="text-align:center;padding:18px">Zero open pending invoices for this vendor!</p>';
  }else if(tab==='paid'){
    const canDel=(CUR_USER&&CUR_USER.role==='admin')||SEC.perms.staffDelete;
    el.innerHTML=P.length?`<div class="tw" style="max-height:36vh"><table><thead><tr><th>Paid On</th><th>Status</th><th>Invoice No.</th><th>Invoice Date</th><th>UTR</th><th>Narration</th><th class="num">Paid Amt</th>${canEdit||canDel?'<th>Actions</th>':''}</tr></thead><tbody>${P.map(({p,idx})=>{enrichPaidEntry(p);const utrTxt=p.utr||(p.utrs&&p.utrs.length?p.utrs.map(u=>u.utr).join(', '):'');return`<tr><td><b>${fd(p.at)}</b></td><td><span class="pill ${p.kind==='Part'?'amb':'ok'}">${KL[p.kind]||p.kind}</span></td><td>${esc(p.invNo||p.r.f[4])}</td><td>${fd(p.invDate||val(p.r,6))}</td><td>${utrTxt?`<span class="utr-code">${esc(utrTxt)}</span>`:'<span class="note">—</span>'}</td><td style="max-width:220px;color:var(--mut);font-size:12px">${esc(val(p.r,3)||'-')}</td><td class="num" style="color:var(--ok)"><b>${inr(p.paid)}</b></td>${canEdit||canDel?`<td><div class="act">${canEdit?`<button class="btn xs" onclick="editPaidModal(${idx},true)" title="Edit Paid Entry">${IC.edit} Edit</button><button class="btn xs inf" onclick="undoP(${idx},true)" title="Move back to Outstanding">${IC.undo} Restore</button>`:''}${canDel?`<button class="btn xs bad" onclick="delP(${idx},true)" title="Delete Paid Entry">${IC.trash}</button>`:''}</div></td>`:''}</tr>`;}).join('')}<tr class="tot"><td colspan="6">Total Completed Payments</td><td class="num">${inr(P.reduce((s,x)=>s+x.p.paid,0))}</td>${canEdit||canDel?'<td></td>':''}</tr></tbody></table></div>`:'<p class="note" style="text-align:center;padding:18px">No completed payment records found yet for this vendor.</p>';
  }else{
    const rows=[...R.map(e=>({dt:val(e.r,6)||e.due||'',inv:val(e.r,4),type:'Open Pending',cls:e.od>=0?'bad':'inf',amt:e.amt,note:e.od>=0?e.od+'d overdue':'Not yet due'})),...P.map(({p})=>({dt:p.at,inv:p.r.f[4],type:KL[p.kind]||'Paid',cls:'ok',amt:p.paid,note:'Cleared on '+fd(p.at)}))].sort((a,b)=>b.dt.localeCompare(a.dt));
    el.innerHTML=rows.length?`<div class="tw" style="max-height:36vh"><table><thead><tr><th>Date</th><th>Invoice No.</th><th>Entry Type</th><th>Status Note</th><th class="num">Amount</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${fd(x.dt)}</td><td><b>${esc(x.inv)}</b></td><td><span class="pill ${x.cls}">${esc(x.type)}</span></td><td style="color:var(--mut)">${esc(x.note)}</td><td class="num"><b>${inr(x.amt)}</b></td></tr>`).join('')}</tbody></table></div>`:'<p class="note" style="text-align:center;padding:18px">No financial history available.</p>';
  }
}

function expVendor360(vName){
  const R=enr().filter(e=>nk(e.v)===nk(vName)),P=S.paid.filter(p=>nk(p.r.f[2])===nk(vName)),safeName=vName.replace(/\W+/g,'_').slice(0,28);
  wbk([['Open Invoices',[COL_ORDER.map(j=>COLS[j][0]),...R.map(e=>COL_ORDER.map(j=>xv(COLS[j],val(e.r,j)))),COL_ORDER.map(j=>j===2?'Total':j===5?Math.round(sum(R)*100)/100:'')]],['Completed Payments',[['Paid On','Status','Paid Amount',...COL_ORDER.map(j=>COLS[j][0])],...P.map(p=>[fd(p.at),KL[p.kind]||p.kind,p.paid,...COL_ORDER.map(j=>xv(COLS[j],val(p.r,j)))])]]],`Vendor_Statement_${safeName}_${TODAY}.xlsx`);
}

/* 2. KPI & SITE POP-UPS */
function openKpiPopup(mode){
  const R=enr();let title='',list=[],isPaid=false;
  if(mode==='all'){title='Total Outstanding Breakdown';list=R;}
  else if(mode==='due'){title='Payable Now (Overdue) Breakdown';list=R.filter(e=>e.od>=0);}
  else if(mode==='crit'){title='Critical Exposure (>90 Days Overdue)';list=R.filter(e=>e.od>90);}
  else if(mode==='w7'){title='Upcoming Payments (Next 7 Days)';list=R.filter(e=>e.od<0&&e.od>=-7);}
  else if(mode==='paid'){title='Payment Complete Summary';isPaid=true;}

  if(isPaid){
    const totP=S.paid.reduce((s,x)=>s+x.paid,0),byV={},byS={};
    S.paid.forEach(p=>{const v=p.r.f[2],e=enr1(p.r,0);byV[v]=(byV[v]||0)+p.paid;byS[e.site]=(byS[e.site]||0)+p.paid;});
    const tv=Object.entries(byV).sort((a,b)=>b[1]-a[1]).slice(0,15),ts=Object.entries(byS).sort((a,b)=>b[1]-a[1]);
    modal(`<div class="pop-head"><div><div class="pop-title">${IC.done} ${title}</div><p class="note" style="margin:2px 0 0">${S.paid.length} settled entries · Total Cleared: <b>${inr(totP)}</b></p></div><div class="row" style="margin:0"><button class="btn sm inf" onclick="closeModal();go('paid')">Open Payment Complete Tab</button><button class="btn sm pri" onclick="expPaid()">${IC.dl} Export Excel</button><button class="btn sm ghost" onclick="closeModal()">${IC.close}</button></div></div><div class="grid" style="margin-bottom:14px"><div class="card" style="padding:12px"><h3>${IC.pie} Cleared by Site</h3><div class="cv-pop"><canvas id="kpPie"></canvas></div></div><div class="card" style="padding:12px"><h3>${IC.user} Top Paid Vendors</h3><div class="cv-pop"><canvas id="kpBar"></canvas></div></div></div><div class="tw" style="max-height:32vh"><table><thead><tr><th>Vendor (Click for 360° View)</th><th class="num">Total Paid</th><th class="num">Share %</th></tr></thead><tbody>${tv.map(([v,a])=>`<tr class="k" data-v="${esc(v)}" onclick="openVendor360(this.dataset.v,'paid')"><td><b>${esc(v)}</b></td><td class="num" style="color:var(--ok)"><b>${inr(a)}</b></td><td class="num">${pct(a,totP)}</td></tr>`).join('')}</tbody></table></div>`,true);
    if(!window.Chart)return;initChartDefaults();const cols=[getC('--c1'),getC('--c4'),getC('--c2'),getC('--c5'),getC('--c3'),getC('--ok')];
    PCH.push(new Chart($('#kpPie'),{type:'doughnut',data:{labels:ts.map(x=>x[0]),datasets:[{data:ts.map(x=>x[1]),backgroundColor:cols,borderWidth:2,borderColor:getC('--card')}]},options:{responsive:true,maintainAspectRatio:false,cutout:'58%',plugins:{legend:{position:'right'}}}}));
    PCH.push(new Chart($('#kpBar'),{type:'bar',data:{labels:tv.slice(0,8).map(x=>x[0].slice(0,22)),datasets:[{data:tv.slice(0,8).map(x=>x[1]),backgroundColor:getC('--ok'),borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',plugins:{legend:{display:false}},scales:{x:{ticks:{callback:v=>inrS(v)}},y:{grid:{display:false}}}}}));
    return;
  }

  const tot=sum(list),byS={},byV={};list.forEach(e=>{byS[e.site]=(byS[e.site]||0)+e.amt;byV[e.v]=(byV[e.v]||0)+e.amt});
  const ts=Object.entries(byS).sort((a,b)=>b[1]-a[1]),tv=Object.entries(byV).sort((a,b)=>b[1]-a[1]);
  modal(`<div class="pop-head"><div><div class="pop-title">${IC.pie} ${title}</div><p class="note" style="margin:2px 0 0">${list.length} invoices · ${tv.length} vendors · Total: <b>${inr(tot)}</b></p></div><div class="row" style="margin:0"><button class="btn sm inf" onclick="closeModal();go('plan')">Open Payment Plan</button><button class="btn sm ghost" onclick="closeModal()">${IC.close}</button></div></div><div class="grid" style="margin-bottom:14px"><div class="card" style="padding:12px"><h3>${IC.pin} Site Share</h3><div class="cv-pop"><canvas id="kpPie"></canvas></div></div><div class="card" style="padding:12px"><h3>${IC.user} Top Vendors</h3><div class="cv-pop"><canvas id="kpBar"></canvas></div></div></div><div class="tw" style="max-height:34vh"><table><thead><tr><th>Vendor (Click for 360° Financial View)</th><th class="num">Amount</th><th class="num">Share %</th></tr></thead><tbody>${tv.slice(0,25).map(([v,a])=>`<tr class="k" data-v="${esc(v)}" onclick="openVendor360(this.dataset.v)"><td><b>${esc(v)}</b></td><td class="num"><b>${inr(a)}</b></td><td class="num">${pct(a,tot)}</td></tr>`).join('')}</tbody></table></div>`,true);
  if(!window.Chart)return;initChartDefaults();const cols=[getC('--c3'),getC('--c2'),getC('--c4'),getC('--c1'),getC('--c5'),getC('--ok')];
  PCH.push(new Chart($('#kpPie'),{type:'doughnut',data:{labels:ts.map(x=>x[0]),datasets:[{data:ts.map(x=>x[1]),backgroundColor:cols,borderWidth:2,borderColor:getC('--card')}]},options:{responsive:true,maintainAspectRatio:false,cutout:'58%',plugins:{legend:{position:'right'},tooltip:{callbacks:{label:c=>c.label+': '+inr(c.parsed)+' ('+pct(c.parsed,tot)+')'}}}}}));
  PCH.push(new Chart($('#kpBar'),{type:'bar',data:{labels:tv.slice(0,8).map(x=>x[0].slice(0,22)),datasets:[{data:tv.slice(0,8).map(x=>x[1]),backgroundColor:getC('--c3'),borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>inr(c.parsed.x)}}},scales:{x:{ticks:{callback:v=>inrS(v)}},y:{grid:{display:false}}}}}));
}

function openSitePopup(siteName){
  const R=enr().filter(e=>e.site===siteName),tot=sum(R),pay=R.filter(e=>e.od>=0),payAmt=sum(pay),crit=sum(R.filter(e=>e.od>90));
  const vm={};R.forEach(e=>vm[e.v]=(vm[e.v]||0)+e.amt);const tv=Object.entries(vm).sort((a,b)=>b[1]-a[1]);
  modal(`<div class="pop-head"><div><div class="pop-title">${IC.pin} Site Financial Snapshot: <span class="pill site" style="font-size:14px">${esc(siteName)}</span></div><p class="note" style="margin:2px 0 0">${R.length} open invoices across ${tv.length} vendors</p></div><div class="row" style="margin:0"><button class="btn sm pri" data-s="${esc(siteName)}" onclick="pick(this.dataset.s)">Open Site in Payment Plan</button><button class="btn sm ghost" onclick="closeModal()">${IC.close}</button></div></div><div class="kpis" style="margin-bottom:14px">${k('Site Total',inr(tot),R.length+' bills','',IC.wallet)}${k('Payable Now',inr(payAmt),pay.length+' overdue ('+pct(payAmt,tot)+')','bad',IC.alert)}${k('Critical >90d',inr(crit),pct(crit,tot)+' of site book','amb',IC.flame)}</div><div class="grid" style="margin-bottom:14px"><div class="card" style="padding:12px"><h3>${IC.pie} Site Ageing Pie</h3><div class="cv-pop"><canvas id="spPie"></canvas></div></div><div class="card" style="padding:12px"><h3>${IC.user} Top Vendors at ${esc(siteName)}</h3><div class="cv-pop"><canvas id="spBar"></canvas></div></div></div><div class="tw" style="max-height:32vh"><table><thead><tr><th>Vendor (Click for 360° Profile)</th><th class="num">Total Pending</th><th class="num">Share %</th></tr></thead><tbody>${tv.slice(0,25).map(([v,a])=>`<tr class="k" data-v="${esc(v)}" onclick="openVendor360(this.dataset.v)"><td><b>${esc(v)}</b></td><td class="num"><b>${inr(a)}</b></td><td class="num">${pct(a,tot)}</td></tr>`).join('')}</tbody></table></div>`,true);
  if(!window.Chart)return;initChartDefaults();
  const B=[['Not due',e=>e.od<0],['0–30d',e=>e.od>=0&&e.od<=30],['31–60d',e=>e.od>30&&e.od<=60],['61–90d',e=>e.od>60&&e.od<=90],['>90d',e=>e.od>90]];
  PCH.push(new Chart($('#spPie'),{type:'doughnut',data:{labels:B.map(b=>b[0]),datasets:[{data:B.map(b=>sum(R.filter(b[1]))),backgroundColor:[getC('--c1'),getC('--c2'),getC('--c4'),getC('--c5'),getC('--c3')],borderWidth:2,borderColor:getC('--card')}]},options:{responsive:true,maintainAspectRatio:false,cutout:'58%',plugins:{legend:{position:'right'}}}}));
  PCH.push(new Chart($('#spBar'),{type:'bar',data:{labels:tv.slice(0,8).map(x=>x[0].slice(0,22)),datasets:[{data:tv.slice(0,8).map(x=>x[1]),backgroundColor:getC('--c4'),borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,indexAxis:'y',plugins:{legend:{display:false}},scales:{x:{ticks:{callback:v=>inrS(v)}},y:{grid:{display:false}}}}}));
}

/* 3. DASHBOARD */
function rDash(){
  const R=enr(),el=$('#t-dash');if(!R.length){el.innerHTML=E;return}
  const M=finMetrics(R),ss=[...new Set(R.map(e=>e.site))].sort(sortSite),odRatio=M.tot?Math.round((M.payAmt/M.tot)*100):0;
  const ins=[];
  if(M.crit.length)ins.push({cls:'bad',t:'Critical Ageing (>90 Days)',v:`${inrS(M.critAmt)} locked across ${M.crit.length} bill(s) — ${pct(M.critAmt,M.tot)} of total book`});
  if(M.vSort.length)ins.push({cls:'amb',t:'Vendor Concentration Risk',v:`Top 3 overdue vendors hold ${pct(M.top3Amt,M.payAmt)} (${inrS(M.top3Amt)}) of payable now`});
  ins.push({cls:'ok',t:'14-Day Cash Outflow Need',v:`${inrS(M.payAmt+M.w14Amt)} total (${inrS(M.payAmt)} overdue + ${inrS(M.w14Amt)} maturing in 14d)`});
  if(M.unmap.length)ins.push({cls:'pur',t:'Unmapped Site Exposure',v:`${M.unmap.length} invoice(s) worth ${inrS(sum(M.unmap))} have no Vendor Master site`});
  else ins.push({cls:'pur',t:'Payment Clearing Velocity',v:`${inrS(M.paidTot)} cleared historically across ${S.paid.length} settled entries`});

  el.innerHTML=`
  <div class="v-lookup"><div><div style="font:700 15px/1.2 var(--serif);display:flex;align-items:center;gap:7px">${IC.eye} Quick Vendor 360° Financial Lookup</div><div class="note" style="margin:2px 0 0">Search any vendor to open full pop-up with invoices, completed payments, pie chart &amp; statement</div></div><div class="v-lookup-box"><div class="search-wrap">${IC.search}<input id="vLookupIn" type="search" placeholder="Type vendor name or site (e.g. Pune, August...)" onfocus="filterVLookup(this.value)" oninput="filterVLookup(this.value)"></div><div id="vLookupDrop" class="v-drop"></div></div></div>
  <div class="kpis">${k('Total Outstanding',inr(M.tot),R.length+' invoices · Click for pop-up','',IC.wallet,"openKpiPopup('all')")}${k('Payable Now ('+odRatio+'%)',inr(M.payAmt),M.pay.length+' overdue · Click for pop-up','bad',IC.alert,"openKpiPopup('due')")}${k('Critical >90 Days',inr(M.critAmt),M.crit.length+' bills · Click for pop-up','bad',IC.flame,"openKpiPopup('crit')")}${k('Due in Next 7 Days',inr(M.w7Amt),M.w7.length+' bills · Click for pop-up','amb',IC.cal,"openKpiPopup('w7')")}${k('Weighted Avg Overdue',M.wAvgOd+' Days','Avg Credit: '+(M.avgCp?M.avgCp+'d':'N/A'),'pur',IC.trend)}${k('Payment Complete',inr(M.paidTot),S.paid.length+' cleared · Click for pop-up','pri',IC.done,"openKpiPopup('paid')")}</div>
  <div class="ins-strip">${ins.map(x=>`<div class="ins-item ${x.cls}"><div class="ins-t">${x.t}</div><div class="ins-v">${x.v}</div></div>`).join('')}</div>
  <div class="grid"><div class="card"><h3>${IC.pin} Site-wise Payable vs Not Due</h3><div class="cv"><canvas id="c1"></canvas></div></div><div class="card"><h3>${IC.clock} Ageing Risk Distribution</h3><div class="cv"><canvas id="c2"></canvas></div></div><div class="card wide"><h3>${IC.user} Top 10 Overdue Vendors <span class="note" style="font-family:var(--sans);font-weight:400">(Click any bar to open Vendor 360° Financial Pop-up)</span></h3><div class="cv"><canvas id="c3"></canvas></div></div></div>
  <div class="card" style="margin-top:16px"><div class="row-between" style="margin-bottom:8px"><h3>${IC.pin} Site × Ageing Financial Matrix <span class="note" style="font-family:var(--sans);font-weight:400">(Click any site row for Site Financial Pop-up)</span></h3><button class="btn sm pri" onclick="go('fin')">${IC.calc} Open Cash Budget Simulator</button></div><div class="tw"><table><thead><tr><th>Site</th><th class="num">Vendors</th><th class="num">Not Due</th><th class="num">0–30d</th><th class="num">31–60d</th><th class="num">61–90d</th><th class="num">&gt;90d</th><th class="num">Total</th><th style="min-width:110px">Overdue %</th><th>Plan</th></tr></thead><tbody>${ss.map(s=>{const x=R.filter(e=>e.site===s),totS=sum(x),nd=sum(x.filter(e=>e.od<0)),b1=sum(x.filter(e=>e.od>=0&&e.od<=30)),b2=sum(x.filter(e=>e.od>30&&e.od<=60)),b3=sum(x.filter(e=>e.od>60&&e.od<=90)),b4=sum(x.filter(e=>e.od>90)),odP=totS?Math.round(((totS-nd)/totS)*100):0,barCls=odP>=70?'bad':odP>=40?'amb':'';return`<tr class="k" data-s="${esc(s)}" onclick="openSitePopup(this.dataset.s)"><td><span class="pill site">${esc(s)}</span></td><td class="num">${new Set(x.map(e=>e.v)).size}</td><td class="num">${inr(nd)}</td><td class="num">${inr(b1)}</td><td class="num">${inr(b2)}</td><td class="num">${inr(b3)}</td><td class="num ${b4>0?'od':''}">${inr(b4)}</td><td class="num"><b>${inr(totS)}</b></td><td><div style="display:flex;align-items:center;gap:6px"><span class="pbar ${barCls}"><i style="width:${odP}%"></i></span><span style="font-size:11.5px;font-weight:700;min-width:32px">${odP}%</span></div></td><td onclick="event.stopPropagation()"><button class="btn xs" data-s="${esc(s)}" onclick="pick(this.dataset.s)">Plan →</button></td></tr>`}).join('')}<tr class="tot"><td>All Sites</td><td class="num">${new Set(R.map(e=>e.v)).size}</td><td class="num">${inr(sum(R.filter(e=>e.od<0)))}</td><td class="num">${inr(sum(R.filter(e=>e.od>=0&&e.od<=30)))}</td><td class="num">${inr(sum(R.filter(e=>e.od>30&&e.od<=60)))}</td><td class="num">${inr(sum(R.filter(e=>e.od>60&&e.od<=90)))}</td><td class="num od">${inr(M.critAmt)}</td><td class="num">${inr(M.tot)}</td><td>${odRatio}%</td><td></td></tr></tbody></table></div></div>`;

  if(!window.Chart)return;initChartDefaults();
  const L=v=>'₹'+(v/1e5).toFixed(0)+'L',base={responsive:true,maintainAspectRatio:false};
  CH.push(new Chart($('#c1'),{type:'bar',data:{labels:ss,datasets:[{label:'Payable Now',data:ss.map(s=>sum(R.filter(e=>e.site===s&&e.od>=0))),backgroundColor:getC('--c3'),borderRadius:4},{label:'Not Yet Due',data:ss.map(s=>sum(R.filter(e=>e.site===s&&e.od<0))),backgroundColor:getC('--c1'),borderRadius:4}]},options:{...base,onClick:(_,els)=>{if(els.length)openSitePopup(ss[els[0].index])},scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,ticks:{callback:L}}},plugins:{tooltip:{callbacks:{label:c=>c.dataset.label+': '+inr(c.parsed.y)}}}}}));
  const B=[['Not yet due',e=>e.od<0],['0–30 days',e=>e.od>=0&&e.od<=30],['31–60 days',e=>e.od>30&&e.od<=60],['61–90 days',e=>e.od>60&&e.od<=90],['Over 90 days',e=>e.od>90]];
  CH.push(new Chart($('#c2'),{type:'doughnut',data:{labels:B.map(b=>b[0]),datasets:[{data:B.map(b=>sum(R.filter(b[1]))),backgroundColor:[getC('--c1'),getC('--c2'),getC('--c4'),getC('--c5'),getC('--c3')],borderWidth:2,borderColor:getC('--card')}]},options:{...base,cutout:'62%',plugins:{tooltip:{callbacks:{label:c=>c.label+': '+inr(c.parsed)+' ('+pct(c.parsed,M.tot)+')'}}}}}));
  const tv=M.vSort.slice(0,10);
  CH.push(new Chart($('#c3'),{type:'bar',data:{labels:tv.map(x=>x[0].slice(0,28)),datasets:[{data:tv.map(x=>x[1]),backgroundColor:getC('--c3'),borderRadius:6}]},options:{...base,indexAxis:'y',onClick:(_,els)=>{if(els.length)openVendor360(tv[els[0].index][0])},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>inr(c.parsed.x)+' (Click for Vendor 360°)'}}},scales:{x:{ticks:{callback:L}},y:{grid:{display:false}}}}}));
}

/* 4. FINANCIAL INSIGHTS & BUDGET SIMULATOR */
function rFin(){
  const R=enr(),el=$('#t-fin');if(!R.length){el.innerHTML=E;return}
  const M=finMetrics(R),ss=[...new Set(R.flatMap(e=>e.sites))].sort(sortSite);
  const purAmt=sum(R.filter(e=>e.types.some(t=>/purchase/i.test(t)))),srvAmt=sum(R.filter(e=>e.types.some(t=>/service/i.test(t))&&!e.types.some(t=>/purchase/i.test(t)))),othAmt=Math.max(0,M.tot-purAmt-srvAmt);
  const catM={};R.forEach(e=>catM[e.cat]=(catM[e.cat]||0)+e.amt);const catS=Object.entries(catM).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const wfLabels=['Overdue Now','Week 1','Week 2','Week 3','Week 4','Week 5–6','Week 7–8','60d+ Future'];
  const wfVals=[sum(R.filter(e=>e.od>=0)),sum(R.filter(e=>e.od<0&&e.od>=-7)),sum(R.filter(e=>e.od<-7&&e.od>=-14)),sum(R.filter(e=>e.od<-14&&e.od>=-21)),sum(R.filter(e=>e.od<-21&&e.od>=-28)),sum(R.filter(e=>e.od<-28&&e.od>=-42)),sum(R.filter(e=>e.od<-42&&e.od>=-56)),sum(R.filter(e=>e.od<-56))];
  const vMap=new Map();R.forEach(e=>{let o=vMap.get(e.v);if(!o){o={v:e.v,tot:0,odAmt:0,maxOd:-999,n:0,sites:new Set};vMap.set(e.v,o)}o.tot+=e.amt;if(e.od>=0)o.odAmt+=e.amt;if(e.od>o.maxOd)o.maxOd=e.od;o.n++;e.sites.forEach(s=>o.sites.add(s));});
  const pareto=[...vMap.values()].sort((a,b)=>b.tot-a.tot);let cum=0;
  const paretoRows=pareto.slice(0,25).map((x,idx)=>{cum+=x.tot;const sh=M.tot?(x.tot/M.tot)*100:0,cumP=M.tot?(cum/M.tot)*100:0,rCls=x.maxOd>90?'bad':x.maxOd>=30?'amb':x.maxOd>=0?'inf':'ok',rLbl=x.maxOd>90?'Critical':x.maxOd>=30?'High Risk':x.maxOd>=0?'Due Now':'On Track';return`<tr class="k" data-v="${esc(x.v)}" onclick="openVendor360(this.dataset.v)"><td><b>${idx+1}. ${esc(x.v)}</b></td><td>${[...x.sites].map(s=>`<span class="pill site">${esc(s)}</span>`).join(' ')}</td><td class="num">${x.n}</td><td class="num"><b>${inr(x.tot)}</b></td><td class="num ${x.odAmt>0?'od':''}">${inr(x.odAmt)}</td><td class="num">${sh.toFixed(1)}%</td><td><div style="display:flex;align-items:center;gap:6px"><span class="pbar"><i style="width:${Math.min(100,cumP)}%"></i></span><span style="font-size:11.5px;font-weight:700">${cumP.toFixed(0)}%</span></div></td><td><span class="pill ${rCls}">${rLbl}${x.maxOd>0?' ('+x.maxOd+'d)':''}</span></td><td><button class="btn xs inf">${IC.eye} 360°</button></td></tr>`;}).join('');
  const pdMap={};S.paid.forEach(p=>pdMap[p.at]=(pdMap[p.at]||0)+p.paid);const pdDates=Object.keys(pdMap).sort().slice(-12);

  el.innerHTML=`
  <div class="kpis">${k('Overdue Exposure',pct(M.payAmt,M.tot),inrS(M.payAmt)+' of '+inrS(M.tot),'bad',IC.alert,"openKpiPopup('due')")}${k('Top-5 Concentration',pct(M.top5Amt,M.payAmt),inrS(M.top5Amt)+' in top 5 overdue','amb',IC.user)}${k('Next 30-Day Outflow',inr(M.w30Amt),M.w30.length+' upcoming bills','inf',IC.cal)}${k('Weighted Avg Overdue',M.wAvgOd+' Days','Avg Credit Term: '+(M.avgCp?M.avgCp+' days':'N/A'),'pur',IC.trend)}</div>
  <div class="card sim-box"><div class="row-between" style="margin-bottom:8px"><h3>${IC.calc} Cash Budget Allocator (Payment Run Simulator)</h3><button class="btn sm pri" onclick="expSim()">${IC.dl} Export Budgeted Batch (.xlsx)</button></div><p class="note" style="margin-bottom:12px">Enter available cash budget for today's payment run. The planner auto-selects invoices to clear within budget.</p><div class="bar" style="margin-bottom:0"><div class="fld"><span>Available Cash Budget (₹)</span><input id="simAmt" type="number" step="50000" min="0" value="${BUD.amt}" oninput="BUD.amt=+this.value||0;runSim()"></div><div class="fld"><span>Allocation Strategy</span><select id="simStrat" onchange="BUD.strat=this.value;runSim()"><option value="oldest" ${BUD.strat==='oldest'?'selected':''}>Oldest Overdue First (Reduce Ageing Risk)</option><option value="small" ${BUD.strat==='small'?'selected':''}>Smallest Bills First (Clear Max Vendors)</option><option value="large" ${BUD.strat==='large'?'selected':''}>Largest Bills First (Clear Key Suppliers)</option><option value="alldue" ${BUD.strat==='alldue'?'selected':''}>Include Upcoming (Soonest Due Date)</option></select></div><div class="fld"><span>Filter Site (Optional)</span><select id="simSite" onchange="BUD.site=this.value;runSim()"><option value="">All Sites</option>${ss.map(s=>`<option value="${esc(s)}" ${BUD.site===s?'selected':''}>${esc(s)}</option>`).join('')}</select></div><div class="row" style="margin:0;height:39px"><button class="btn sm" onclick="BUD.amt=500000;$('#simAmt').value=500000;runSim()">₹5L</button><button class="btn sm" onclick="BUD.amt=1000000;$('#simAmt').value=1000000;runSim()">₹10L</button><button class="btn sm" onclick="BUD.amt=2500000;$('#simAmt').value=2500000;runSim()">₹25L</button><button class="btn sm" onclick="BUD.amt=5000000;$('#simAmt').value=5000000;runSim()">₹50L</button></div></div><div id="simOut"></div></div>
  <div class="grid" style="margin-bottom:16px"><div class="card wide"><h3>${IC.trend} 8-Week Cash Outflow Forecast (Liquidity Planning)</h3><div class="cv"><canvas id="cf1"></canvas></div></div><div class="card"><h3>${IC.tag} Purchase vs Service Liability</h3><div class="cv-sm"><canvas id="cf2"></canvas></div></div><div class="card"><h3>${IC.filter} Category-wise Exposure</h3><div class="cv-sm"><canvas id="cf3"></canvas></div></div>${pdDates.length?`<div class="card wide"><h3>${IC.done} Historical Payment Clearing Velocity</h3><div class="cv-sm"><canvas id="cf4"></canvas></div></div>`:''}</div>
  <div class="card"><h3>${IC.user} Vendor Concentration &amp; Pareto (80/20) Analysis <span class="note" style="font-family:var(--sans);font-weight:400">(Click any vendor row for 360° Financial Pop-up)</span></h3><div class="tw" style="max-height:58vh"><table><thead><tr><th>Vendor Name</th><th>Site(s)</th><th class="num">Bills</th><th class="num">Total Liability</th><th class="num">Overdue Now</th><th class="num">Share %</th><th style="min-width:110px">Cumulative %</th><th>Risk Level</th><th>View</th></tr></thead><tbody>${paretoRows}</tbody></table></div></div>`;

  runSim();
  if(!window.Chart)return;initChartDefaults();
  const L=v=>'₹'+(v/1e5).toFixed(0)+'L',base={responsive:true,maintainAspectRatio:false};
  CH.push(new Chart($('#cf1'),{type:'bar',data:{labels:wfLabels,datasets:[{label:'Cash Required',data:wfVals,backgroundColor:wfVals.map((_,i)=>i===0?getC('--c3'):i<=2?getC('--c2'):getC('--c4')),borderRadius:6}]},options:{...base,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>'Cash Needed: '+inr(c.parsed.y)}}},scales:{x:{grid:{display:false}},y:{ticks:{callback:L}}}}}));
  CH.push(new Chart($('#cf2'),{type:'doughnut',data:{labels:['Purchase','Service','Unclassified'],datasets:[{data:[purAmt,srvAmt,othAmt],backgroundColor:[getC('--c1'),getC('--c4'),getC('--c5')],borderWidth:2,borderColor:getC('--card')}]},options:{...base,cutout:'60%',plugins:{tooltip:{callbacks:{label:c=>c.label+': '+inr(c.parsed)+' ('+pct(c.parsed,M.tot)+')'}}}}}));
  CH.push(new Chart($('#cf3'),{type:'bar',data:{labels:catS.map(x=>x[0].slice(0,22)),datasets:[{data:catS.map(x=>x[1]),backgroundColor:getC('--c5'),borderRadius:5}]},options:{...base,indexAxis:'y',plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>inr(c.parsed.x)}}},scales:{x:{ticks:{callback:L}},y:{grid:{display:false}}}}}));
  if(pdDates.length&&$('#cf4'))CH.push(new Chart($('#cf4'),{type:'bar',data:{labels:pdDates.map(fd),datasets:[{label:'Cleared Amount',data:pdDates.map(d=>pdMap[d]),backgroundColor:getC('--c1'),borderRadius:6}]},options:{...base,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>'Cleared: '+inr(c.parsed.y)}}},scales:{x:{grid:{display:false}},y:{ticks:{callback:L}}}}}));
}

function getSimBatch(){
  let pool=enr();if(BUD.site)pool=pool.filter(e=>e.sites.includes(BUD.site));if(BUD.strat!=='alldue')pool=pool.filter(e=>e.od>=0);
  if(BUD.strat==='oldest')pool.sort((a,b)=>b.od-a.od||b.amt-a.amt);else if(BUD.strat==='small')pool.sort((a,b)=>a.amt-b.amt||b.od-a.od);else if(BUD.strat==='large')pool.sort((a,b)=>b.amt-a.amt||b.od-a.od);else pool.sort((a,b)=>b.od-a.od);
  let rem=BUD.amt,picked=[];for(const e of pool){if(e.amt<=0)continue;if(e.amt<=rem){picked.push(e);rem-=e.amt}}
  return{picked,used:BUD.amt-rem,rem,poolTot:sum(pool)};
}
function runSim(){
  const out=$('#simOut');if(!out)return;
  const{picked,used,rem,poolTot}=getSimBatch(),vCnt=new Set(picked.map(e=>e.v)).size,util=BUD.amt?Math.round((used/BUD.amt)*100):0;
  out.innerHTML=`<div class="sim-stat"><div><span>Budget Utilized</span><b style="color:var(--ok)">${inr(used)}</b><small style="color:var(--mut)">${util}% of ${inrS(BUD.amt)}</small></div><div><span>Unspent Balance</span><b>${inr(rem)}</b><small style="color:var(--mut)">Remaining cash</small></div><div><span>Invoices Cleared</span><b>${picked.length}</b><small style="color:var(--mut)">Across ${vCnt} vendors</small></div><div><span>Eligible Pool</span><b>${inrS(poolTot)}</b><small style="color:var(--mut)">${pct(used,poolTot)} covered</small></div></div>${picked.length?`<div class="tw" style="max-height:34vh"><table><thead><tr><th>#</th><th>Vendor Name</th><th>Site</th><th>Invoice No.</th><th>Due Date</th><th class="num">Overdue</th><th class="num">Amount</th></tr></thead><tbody>${picked.slice(0,100).map((e,idx)=>`<tr class="k" data-v="${esc(e.v)}" onclick="openVendor360(this.dataset.v)"><td>${idx+1}</td><td><b>${esc(e.v)}</b></td><td><span class="pill site">${esc(e.site)}</span></td><td>${esc(val(e.r,4))}</td><td>${fd(e.due)}</td><td class="num">${e.od>=0?`<span class="pill bad">${e.od} d</span>`:`<span class="pill ok">In ${Math.abs(e.od)}d</span>`}</td><td class="num"><b>${inr(e.amt)}</b></td></tr>`).join('')}</tbody></table></div>${picked.length>100?`<p class="note">Showing first 100 of ${picked.length} bills. Click Export Budgeted Batch for all.</p>`:''}`:'<p class="note" style="text-align:center;padding:10px">No full invoices fit inside this budget/filter. Increase budget or change strategy.</p>'}`;
}
function expSim(){
  const{picked}=getSimBatch();if(!picked.length){toast('No invoices in simulated batch');return}
  const vm=new Map();picked.forEach(e=>{let o=vm.get(e.v);if(!o){o={v:e.v,s:new Set,n:0,amt:0};vm.set(e.v,o)}e.sites.forEach(s=>o.s.add(s));o.n++;o.amt+=e.amt});
  const V=[...vm.values()].sort((a,b)=>b.amt-a.amt);
  wbk([['Budgeted Payment Plan',[COL_ORDER.map(j=>COLS[j][0]),...picked.map(e=>COL_ORDER.map(j=>xv(COLS[j],val(e.r,j)))),COL_ORDER.map(j=>j===2?'Total':j===5?Math.round(sum(picked)*100)/100:'')]],['Vendor Summary',[['Vendor','Site','Invoices','Amount'],...V.map(x=>[x.v,[...x.s].join(', '),x.n,Math.round(x.amt)])]]],`Budget_Payment_Run_${Math.round(BUD.amt/1e5)}L_${TODAY}.xlsx`);
}

/* 5. PAYMENT PLAN */
function msBox(key,label,icon){return`<div class="ms"><span>${icon} ${label}</span><details id="d-${key}"><summary id="s-${key}"><span class="lbl-txt">${label} <span id="n-${key}"></span></span>${IC.chev}</summary><div class="pop"><div class="search-wrap">${IC.search}<input type="search" placeholder="Search ${label.toLowerCase()}..." oninput="msq(this)"></div><div class="mb"><button class="btn xs pri" onclick="msAll('${key}',1)">Select Shown</button><button class="btn xs" onclick="msAll('${key}',0)">Clear</button></div><div class="lst" id="l-${key}"></div></div></details></div>`;}
function msFill(key,list){$('#l-'+key).innerHTML=list.length?list.map(x=>`<label><input type="checkbox" value="${esc(x)}" ${F[key].has(x)?'checked':''} onchange="msTog('${key}',this)"><span>${esc(x)}</span></label>`).join(''):'<p class="note" style="padding:6px">No options</p>';msCnt(key);}
function msCnt(key){const n=F[key].size;$('#n-'+key).innerHTML=n?`<span class="ms-badge">${n}</span>`:'<span style="color:var(--mut);font-weight:400">(All)</span>';const sm=$('#s-'+key);if(sm)sm.classList.toggle('has-val',n>0);}
function msTog(key,el){el.checked?F[key].add(el.value):F[key].delete(el.value);msCnt(key);dep(key)}
function msq(i){const q=i.value.toLowerCase();i.closest('.pop').querySelectorAll('.lst label').forEach(l=>l.style.display=l.textContent.toLowerCase().includes(q)?'':'none')}
function msAll(key,on){$$('#l-'+key+' label').forEach(l=>{if(l.style.display==='none')return;const c=l.firstElementChild;c.checked=!!on;on?F[key].add(c.value):F[key].delete(c.value)});msCnt(key);dep(key)}
function dep(key){SEL.clear();if(key!=='vendor')vFill();pRes()}

function pass(e,full){
  if(F.site.size){if(!e.sites.some(s=>F.site.has(s)))return false;if(!F.multi&&e.sites.length>1)return false}
  if(F.type.size&&!e.types.some(t=>F.type.has(t)))return false;
  if(F.cat.size&&!F.cat.has(e.cat))return false;
  if(!full)return true;
  if(F.vendor.size&&!F.vendor.has(e.v))return false;
  if(!{due:e=>e.od>=0,d7:e=>e.od<0&&e.od>=-7,d15:e=>e.od<0&&e.od>=-15,nd:e=>e.od<0,all:()=>true}[F.st](e))return false;
  if(F.chip==='c90'&&!(e.od>90))return false;if(F.chip==='c60'&&!(e.od>60&&e.od<=90))return false;
  if(F.chip==='c30'&&!(e.od>30&&e.od<=60))return false;if(F.chip==='hv'&&!(e.amt>=100000))return false;
  const q=F.q.toLowerCase();return!q||(e.v+' '+val(e.r,3)+' '+(val(e.r,16)||'')+' '+val(e.r,4)+' '+val(e.r,15)+' '+e.sites.join(' ')).toLowerCase().includes(q);
}
function setChip(c){F.chip=F.chip===c?'':c;if(F.chip&&F.chip!=='hv'&&F.st!=='due'&&F.st!=='all'){F.st='due';const s=$('#stSel');if(s)s.value='due';}SEL.clear();rPlan();}
function vFill(){const vs=[...new Set(enr().filter(e=>pass(e)).map(e=>e.v))].sort((a,b)=>a.localeCompare(b));[...F.vendor].forEach(v=>{if(!vs.includes(v))F.vendor.delete(v)});msFill('vendor',vs);}

function rPlan(){
  const el=$('#t-plan');if(!S.inv.length){el.innerHTML=E;return}
  const ST=[['due','Credit Complete (Due / Overdue)'],['d7','Due in Next 7 Days'],['d15','Due in Next 15 Days'],['nd','Not Yet Due'],['all','All Outstanding']];
  el.innerHTML=`<div class="card"><div class="filter-head"><div class="filter-title">${IC.filter} Payment Plan Filters</div><div class="row" style="margin:0"><button class="btn sm ghost" onclick="resetFilters()">${IC.reset} Reset Filters</button><button class="btn sm pri" onclick="expPlan()">${IC.dl} Download Excel</button><button class="btn sm bad" onclick="delAll()">${IC.trash} Delete All Data</button></div></div><div class="bar">${msBox('site','Site',IC.pin)}${msBox('type','Vendor Type',IC.tag)}${msBox('cat','Category',IC.filter)}${msBox('vendor','Vendor',IC.user)}<div class="fld"><span>${IC.clock} Payment Status</span><select id="stSel" onchange="F.st=this.value;SEL.clear();pRes()">${ST.map(s=>`<option value="${s[0]}"${s[0]===F.st?' selected':''}>${s[1]}</option>`).join('')}</select></div><div class="fld"><span>${IC.search} Quick Search</span><div class="search-wrap">${IC.search}<input type="search" value="${esc(F.q)}" placeholder="Vendor, invoice, remark..." oninput="F.q=this.value;SEL.clear();pRes()"></div></div></div><div class="row-between" style="margin-bottom:0"><label class="chk"><input type="checkbox" ${F.multi?'checked':''} onchange="F.multi=this.checked;SEL.clear();pRes()"> Include vendors registered at multiple sites</label><div class="chips" style="margin-top:0"><button class="chip bad ${F.chip==='c90'?'on':''}" onclick="setChip('c90')">Critical (&gt;90d)</button><button class="chip ${F.chip==='c60'?'on':''}" onclick="setChip('c60')">61–90 Days</button><button class="chip ${F.chip==='c30'?'on':''}" onclick="setChip('c30')">31–60 Days</button><button class="chip ${F.chip==='hv'?'on':''}" onclick="setChip('hv')">High Value (≥₹1L)</button></div></div></div><div id="pr"></div>`;
  const R=enr();msFill('site',[...new Set(R.flatMap(e=>e.sites))].sort(sortSite));msFill('type',['Purchase','Service']);msFill('cat',[...new Set(R.map(e=>e.cat).filter(Boolean))]);vFill();pRes();
}

const fmt=(c,v,j)=>v===''||v==null?'':c==='d'?fd(v):c==='n'?(j===5?Number(v).toLocaleString('en-IN'):v):esc(v);
const tds=e=>COL_ORDER.map(j=>{const c=COLS[j],v=val(e.r,j);if(j===2)return`<td><a class="v-link" data-v="${esc(v)}" onclick="openVendor360(this.dataset.v)">${esc(v)}</a></td>`;if(j===16){const bs=parseBookingSite(v);return`<td>${v?`<span class="pill site" title="${esc(bs||v)}">${esc(v)}</span>`:''}</td>`;}return`<td class="${c[1]==='n'?'num':''}${j===10&&e.od>=0?' od':''}">${j===10&&e.od>=0?`<span class="pill bad">${fmt(c[1],v,j)} d</span>`:fmt(c[1],v,j)}</td>`;}).join('');

function flt(){
  const L=enr().filter(e=>pass(e,true)).sort((a,b)=>a.v.localeCompare(b.v)||val(a.r,8).localeCompare(val(b.r,8))),vm=new Map();
  L.forEach(e=>{let o=vm.get(e.v);if(!o){o={v:e.v,s:new Set,n:0,amt:0,maxOd:-999};vm.set(e.v,o)}e.sites.forEach(s=>o.s.add(s));o.n++;o.amt+=e.amt;if(e.od>o.maxOd)o.maxOd=e.od});
  return{L,V:[...vm.values()].sort((a,b)=>b.amt-a.amt)};
}

function togSel(idx,chk){if(chk)SEL.add(idx);else SEL.delete(idx);renderBulkBar();}
function togSelAll(chk){const{L}=flt();if(chk)L.forEach(e=>SEL.add(e.i));else SEL.clear();$$('.row-chk').forEach(c=>c.checked=chk);renderBulkBar();}
function renderBulkBar(){
  const b=$('#bulkSlot');if(!b)return;
  const{L}=flt(),picked=L.filter(e=>SEL.has(e.i));if(!picked.length){b.innerHTML='';return}
  const canEdit=(CUR_USER&&CUR_USER.role==='admin')||SEC.perms.staffEdit;
  b.innerHTML=`<div class="bulk-bar"><div><b>${picked.length}</b> invoice(s) selected · Total: <b>${inr(sum(picked))}</b></div><div class="row" style="margin:0"><button class="btn sm pri" onclick="expPlan(true)">${IC.dl} Export Selected (.xlsx)</button>${canEdit?`<button class="btn sm ok" onclick="bulkPay()">${IC.check} Mark Selected Paid</button>`:''}<button class="btn sm" style="background:rgba(255,255,255,.15);color:#fff;border-color:rgba(255,255,255,.25)" onclick="SEL.clear();$$('.row-chk,#chkAll').forEach(c=>c.checked=false);renderBulkBar()">Clear</button></div></div>`;
}

async function bulkPay(){
  const idxs=[...SEL].sort((a,b)=>b-a);if(!idxs.length)return;
  const tot=idxs.reduce((s,i)=>s+(+val(S.inv[i],5)||0),0);
  if(!await ask(`Mark ${idxs.length} selected invoice(s) worth ${inr(tot)} as PAID and move to Payment Complete?`))return;
  const moved=[];
  idxs.forEach(i=>{
    const r=S.inv[i];
    if(r){
      const entry=makePaidEntry(r,'Manual',+val(r,5)||0,TODAY,'');
      S.paid.unshift(entry);
      S.inv.splice(i,1);
      moved.push({idx:i,r,entry});
    }
  });
  SEL.clear();sv();
  addLog('Bulk Paid',`${moved.length} invoices (${inr(tot)})`);
  addAudit('Bulk Mark Paid',`${moved.length} invoices`,'Outstanding',`Payment Complete (${inr(tot)})`);
  updateBadges();vFill();pRes();
  if(typeof pushUndo==='function' && moved.length){
    pushUndo(`Marked ${moved.length} invoice(s) Paid`,()=>{
      moved.slice().reverse().forEach(({idx,r,entry})=>{
        const pi=S.paid.indexOf(entry);if(pi>=0)S.paid.splice(pi,1);
        S.inv.splice(Math.min(idx,S.inv.length),0,r);
      });
      sv();render();toast('Undid Bulk Mark Paid');
    });
  }else{
    toast(moved.length+' invoices moved to Payment Complete');
  }
}

function pRes(){
  destroyCharts(PLCH);const{L,V}=flt(),el=$('#pr');
  if(!L.length){el.innerHTML='<div class="card"><p class="note" style="text-align:center;padding:18px">No invoices match your active filters. Try changing Status or clicking <b>Reset Filters</b>.</p></div>';return}
  const totL=sum(L),critL=sum(L.filter(e=>e.od>90));
  el.innerHTML=`
  <div class="kpis">${k('Filtered Payable',inr(totL),L.length+' matching invoices','bad',IC.alert)}${k('Critical (>90d) in View',inr(critL),pct(critL,totL)+' of filtered view','amb',IC.flame)}${k('Vendors Selected',V.length,F.site.size?[...F.site].join(', '):'All Sites','',IC.wallet)}</div>
  <div class="grid" style="margin-bottom:16px"><div class="card"><h3>${IC.pie} Filtered Ageing Split</h3><div class="cv-sm"><canvas id="plPie"></canvas></div></div><div class="card"><h3>${IC.user} Top Vendors in Filter <span class="note" style="font-family:var(--sans);font-weight:400">(Click bar for 360° Pop-up)</span></h3><div class="cv-sm"><canvas id="plBar"></canvas></div></div></div>
  <div class="card"><h3>${IC.user} Vendor-wise Summary <span class="note" style="font-family:var(--sans);font-weight:400">(Click any row for Vendor 360° Pop-up, or Filter to isolate table)</span></h3><div class="tw" style="max-height:40vh"><table><thead><tr><th>Vendor Name</th><th>Site(s)</th><th class="num">Invoices</th><th class="num">Max Overdue</th><th class="num">Pending Amount</th><th>Actions</th></tr></thead><tbody>${V.map(x=>`<tr class="k" data-v="${esc(x.v)}" onclick="openVendor360(this.dataset.v)"><td><b>${esc(x.v)}</b></td><td>${[...x.s].map(s=>`<span class="pill site">${esc(s)}</span>`).join(' ')}</td><td class="num">${x.n}</td><td class="num">${x.maxOd>=0?`<span class="pill ${x.maxOd>90?'bad':'amb'}">${x.maxOd} d</span>`:'<span class="pill ok">Not due</span>'}</td><td class="num"><b>${inr(x.amt)}</b></td><td onclick="event.stopPropagation()"><div class="act"><button class="btn xs inf" data-v="${esc(x.v)}" onclick="openVendor360(this.dataset.v)">${IC.eye} 360°</button><button class="btn xs" data-v="${esc(x.v)}" onclick="F.vendor=new Set([this.dataset.v]);msFill('vendor',[...F.vendor]);SEL.clear();pRes()">Filter</button></div></td></tr>`).join('')}<tr class="tot"><td colspan="2">Total</td><td class="num">${L.length}</td><td></td><td class="num">${inr(totL)}</td><td></td></tr></tbody></table></div></div>
  <div class="card"><h3>Invoice Details (${L.length}) <span class="note" style="font-family:var(--sans);font-weight:400">(Click any vendor name for 360° Pop-up · Check boxes for bulk actions)</span></h3><div class="tw" style="max-height:66vh"><table><thead><tr><th style="width:32px"><input id="chkAll" type="checkbox" class="row-chk" onchange="togSelAll(this.checked)"></th>${COL_ORDER.map(j=>`<th>${hd(COLS[j])}</th>`).join('')}<th>Actions</th></tr></thead><tbody>${L.map(e=>`<tr><td><input type="checkbox" class="row-chk" ${SEL.has(e.i)?'checked':''} onchange="togSel(${e.i},this.checked)"></td>${tds(e)}<td><div class="act"><button class="btn xs" onclick="edR(${e.i})" title="Edit">${IC.edit}</button><button class="btn xs ok" onclick="payR(${e.i})" title="Mark Paid">${IC.check} Paid</button><button class="btn xs bad" onclick="delR(${e.i})" title="Delete">${IC.trash}</button></div></td></tr>`).join('')}<tr class="tot"><td></td><td></td><td></td><td>Total</td><td></td><td></td><td></td><td class="num">${Math.round(totL).toLocaleString('en-IN')}</td><td colspan="11"></td></tr></tbody></table></div><div id="bulkSlot"></div></div>`;
  renderBulkBar();if(typeof applyRBAC==='function')applyRBAC();
  if(!window.Chart)return;initChartDefaults();
  const base={responsive:true,maintainAspectRatio:false},B=[['Not due',e=>e.od<0],['0–30d',e=>e.od>=0&&e.od<=30],['31–60d',e=>e.od>30&&e.od<=60],['61–90d',e=>e.od>60&&e.od<=90],['>90d',e=>e.od>90]];
  PLCH.push(new Chart($('#plPie'),{type:'doughnut',data:{labels:B.map(b=>b[0]),datasets:[{data:B.map(b=>sum(L.filter(b[1]))),backgroundColor:[getC('--c1'),getC('--c2'),getC('--c4'),getC('--c5'),getC('--c3')],borderWidth:2,borderColor:getC('--card')}]},options:{...base,cutout:'58%',plugins:{legend:{position:'right'},tooltip:{callbacks:{label:c=>c.label+': '+inr(c.parsed)+' ('+pct(c.parsed,totL)+')'}}}}}));
  const topV=V.slice(0,8);
  PLCH.push(new Chart($('#plBar'),{type:'bar',data:{labels:topV.map(x=>x.v.slice(0,22)),datasets:[{data:topV.map(x=>x.amt),backgroundColor:getC('--c3'),borderRadius:5}]},options:{...base,indexAxis:'y',onClick:(_,els)=>{if(els.length)openVendor360(topV[els[0].index].v)},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>inr(c.parsed.x)+' (Click for 360°)'}}},scales:{x:{ticks:{callback:v=>inrS(v)}},y:{grid:{display:false}}}}}));
}

const xv=(c,v)=>c[1]==='d'?fd(v):v;
function expPlan(onlySel=false){
  let{L,V}=flt();
  if(onlySel){L=L.filter(e=>SEL.has(e.i));const vm=new Map();L.forEach(e=>{let o=vm.get(e.v);if(!o){o={v:e.v,s:new Set,n:0,amt:0};vm.set(e.v,o)}e.sites.forEach(s=>o.s.add(s));o.n++;o.amt+=e.amt});V=[...vm.values()].sort((a,b)=>b.amt-a.amt);}
  if(!L.length){toast('Nothing to download');return}
  wbk([['Payment Plan',[COL_ORDER.map(j=>COLS[j][0]),...L.map(e=>COL_ORDER.map(j=>xv(COLS[j],val(e.r,j)))),COL_ORDER.map(j=>j===2?'Total':j===5?Math.round(sum(L)*100)/100:'')]],['Vendor Summary',[['Vendor','Site','Invoices','Amount'],...V.map(x=>[x.v,[...x.s].join(', '),x.n,Math.round(x.amt)])]]],`Payment_Plan_${onlySel?'Selected_':''}${F.site.size?[...F.site].join('_').replace(/\W+/g,'_'):'All'}_${TODAY}.xlsx`);
}

function edR(i){
  const r=S.inv[i];if(!r)return;
  const gross=+val(r,5)||0;
  const gst=r.gst!=null?r.gst:'';
  const tdsR=r.tdsRate!=null?r.tdsRate:'';
  const tdsA=r.tdsAmt!=null?r.tdsAmt:(tdsR?Math.round(gross*(+tdsR/100)):'');
  const net=netPayableOf(r);
  modal(`<h3>${IC.edit} Edit Invoice</h3>
    <div class="fg">${COL_ORDER.map(j=>{const c=COLS[j];return`<label>${hd(c)}<input id="ef${j}" type="${c[1]==='d'?'date':c[1]==='n'?'number':'text'}" step="any" value="${esc(val(r,j)||'')}"></label>`;}).join('')}</div>
    <div class="card" style="padding:10px 12px;background:var(--card-alt);margin-bottom:14px">
      <div style="font-weight:700;font-size:12.5px;margin-bottom:8px">Optional Tax Fields (GST / TDS) — Leave blank if not needed</div>
      <div class="fg" style="margin:0">
        <label>GST Amount (₹)<input id="efGst" type="number" step="any" value="${esc(gst)}" placeholder="Optional"></label>
        <label>TDS Rate (%)<input id="efTdsR" type="number" step="0.1" value="${esc(tdsR)}" placeholder="e.g. 2 or 10" oninput="const g=+($('#ef5')?.value||0);const rt=+this.value||0;if(rt>=0){const ta=Math.round(g*rt/100);$('#efTdsA').value=ta||'';$('#efNet').value=Math.max(0,g-ta);}"></label>
        <label>TDS Amount (₹)<input id="efTdsA" type="number" step="any" value="${esc(tdsA)}" placeholder="Auto or manual" oninput="const g=+($('#ef5')?.value||0);$('#efNet').value=Math.max(0,g-(+this.value||0));"></label>
        <label>Net Payable (₹)<input id="efNet" type="number" step="any" value="${esc(net)}" readonly style="background:var(--card)"></label>
      </div>
    </div>
    <div class="row" style="justify-content:flex-end;margin:0"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" onclick="svR(${i})">${IC.check} Save Changes</button></div>`,false);
}
function svR(i){
  const r=S.inv[i];if(!r)return;
  const oldAmt=+val(r,5)||0, oldDue=val(r,8)||'';
  COLS.forEach((c,j)=>{let v=$('#ef'+j).value;if(c[1]==='n')v=v===''?'':+v;if(c[1]==='d'&&v===''&&r.f[j]&&!/^\d{4}-/.test(r.f[j]))return;if(j===2){r.f[2]=String(v||'').trim();delete r.ed[2];return;}if(j===4){v=invNoAsText(v);}if(v===r.f[j])delete r.ed[j];else r.ed[j]=v});
  const gstV=$('#efGst')?.value??'', tdsRV=$('#efTdsR')?.value??'', tdsAV=$('#efTdsA')?.value??'';
  if(gstV==='')delete r.gst;else r.gst=+gstV;
  if(tdsRV==='')delete r.tdsRate;else r.tdsRate=+tdsRV;
  if(tdsAV==='')delete r.tdsAmt;else r.tdsAmt=+tdsAV;
  if(r.tdsAmt!=null||r.tdsRate!=null)r.netPayable=netPayableOf(r);else delete r.netPayable;
  assignStableKeys(S.inv);
  addAudit('Edited Invoice',`${r.f[2]} · ${val(r,4)}`,`Amt ${inr(oldAmt)}, Due ${fd(oldDue)}`,`Amt ${inr(+val(r,5)||0)}, Due ${fd(val(r,8))}${r.tdsAmt?`, Net ${inr(r.netPayable)}`:''}`);
  sv();closeModal();toast('Invoice updated');render();
}
async function delR(i){if(await ask('Delete this invoice?\n'+S.inv[i].f[2]+' · '+S.inv[i].f[4])){S.inv.splice(i,1);SEL.clear();sv();render();toast('Invoice deleted')}}
async function payR(i,reopenPop=false){
  const r=S.inv[i];if(!r)return;
  const vName=r.f[2],invNo=val(r,4),amt=+val(r,5)||0;
  if(await ask('Mark as Paid and move to Payment Complete?\n'+vName+' · '+invNo+' · '+inr(amt))){
    const entry=makePaidEntry(r,'Manual',amt,TODAY,'');
    S.paid.unshift(entry);S.inv.splice(i,1);SEL.clear();sv();
    addLog('Marked Paid',`${vName} · ${invNo} (${inr(amt)})`);
    addAudit('Mark Paid',`${vName} · ${invNo}`,`Outstanding (${inr(amt)})`,`Payment Complete (${inr(amt)})`);
    render();
    if(typeof pushUndo==='function'){
      pushUndo(`Marked Paid: ${vName} · ${invNo}`,()=>{
        const pi=S.paid.indexOf(entry);if(pi>=0)S.paid.splice(pi,1);
        S.inv.splice(Math.min(i,S.inv.length),0,r);
        sv();render();toast('Undid Mark Paid');
      });
    }else{toast('Moved to Payment Complete');}
    if(reopenPop)openVendor360(vName,'open');
  }
}
async function delAll(){if(await ask('Delete ALL outstanding data from cloud? Payment Complete records will be kept safe.')){S.inv=[];S.asof='';SEL.clear();LS.s('asof','');sv();render();toast('Outstanding data cleared')}}

/* 6. PAYMENT COMPLETE */
function rPaid(){
  const el=$('#t-paid');
  if(!S.paid.length){el.innerHTML=`<div class="empty"><div class="empty-ic">${IC.done}</div><h2>No Payments Recorded Yet</h2><p>When you upload a newer Outstanding Sheet, cleared invoices automatically move here with full details.<br>You can also click <b>Paid</b> on any invoice in Payment Plan.</p></div>`;return}
  const totP=S.paid.reduce((s,x)=>s+x.paid,0),fullCnt=S.paid.filter(x=>x.kind!=='Part').length,partCnt=S.paid.filter(x=>x.kind==='Part').length;
  el.innerHTML=`<div class="kpis">${k('Total Cleared',inr(totP),S.paid.length+' payment entries','pri',IC.done)}${k('Vendors Paid',new Set(S.paid.map(x=>x.r.f[2])).size,'Unique vendors settled','',IC.wallet)}${k('Full Settlements',fullCnt,partCnt+' part-payment entries','inf',IC.trend)}</div><div class="grid" style="margin-bottom:16px"><div class="card"><h3>${IC.pie} Cleared Payments by Site</h3><div class="cv-sm"><canvas id="pdPie"></canvas></div></div><div class="card"><h3>${IC.user} Top Paid Vendors <span class="note" style="font-family:var(--sans);font-weight:400">(Click bar for 360°)</span></h3><div class="cv-sm"><canvas id="pdTop"></canvas></div></div><div class="card wide"><h3>${IC.trend} Payment Clearing Timeline (Outflow by Date)</h3><div class="cv-sm"><canvas id="pdTrend"></canvas></div></div></div><div class="card"><div class="row-between"><div class="search-wrap" style="min-width:260px;flex:1;max-width:420px">${IC.search}<input type="search" placeholder="Search vendor, invoice, site..." value="${esc(LQ)}" oninput="LQ=this.value;pTab()"></div><button class="btn sm pri" onclick="expPaid()">${IC.dl} Download Excel</button></div><div id="pt"></div></div>`;
  pTab();if(!window.Chart)return;initChartDefaults();
  MM=new Map(S.master.map(m=>[nk(m.v),m]));const byS={},byV={},byD={};S.paid.forEach(p=>{const e=enr1(p.r,0);byS[e.site]=(byS[e.site]||0)+p.paid;byV[e.v]=(byV[e.v]||0)+p.paid;byD[p.at]=(byD[p.at]||0)+p.paid;});
  const ts=Object.entries(byS).sort((a,b)=>b[1]-a[1]),tv=Object.entries(byV).sort((a,b)=>b[1]-a[1]).slice(0,8),td=Object.keys(byD).sort().slice(-14),base={responsive:true,maintainAspectRatio:false},cols=[getC('--ok'),getC('--c4'),getC('--c2'),getC('--c5'),getC('--c1'),getC('--c3')];
  CH.push(new Chart($('#pdPie'),{type:'doughnut',data:{labels:ts.map(x=>x[0]),datasets:[{data:ts.map(x=>x[1]),backgroundColor:cols,borderWidth:2,borderColor:getC('--card')}]},options:{...base,cutout:'58%',plugins:{legend:{position:'right'},tooltip:{callbacks:{label:c=>c.label+': '+inr(c.parsed)+' ('+pct(c.parsed,totP)+')'}}}}}));
  CH.push(new Chart($('#pdTop'),{type:'bar',data:{labels:tv.map(x=>x[0].slice(0,22)),datasets:[{data:tv.map(x=>x[1]),backgroundColor:getC('--ok'),borderRadius:5}]},options:{...base,indexAxis:'y',onClick:(_,els)=>{if(els.length)openVendor360(tv[els[0].index][0],'paid')},plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>inr(c.parsed.x)}}},scales:{x:{ticks:{callback:v=>inrS(v)}},y:{grid:{display:false}}}}}));
  CH.push(new Chart($('#pdTrend'),{type:'bar',data:{labels:td.map(fd),datasets:[{data:td.map(d=>byD[d]),backgroundColor:getC('--c1'),borderRadius:6}]},options:{...base,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>'Cleared: '+inr(c.parsed.y)}}},scales:{x:{grid:{display:false}},y:{ticks:{callback:v=>inrS(v)}}}}}));
}

const KL={Full:'Paid',Part:'Part Paid',Manual:'Marked Paid',Statement:'Historical (Stmt)'};
const PAID_SEL=new Set();
function togPaidSel(i,chk){if(chk)PAID_SEL.add(i);else PAID_SEL.delete(i);renderPaidBulkBar();}
function togPaidSelAll(chk){const L=pList();if(chk)L.forEach(x=>PAID_SEL.add(x.i));else PAID_SEL.clear();$$('.paid-chk').forEach(c=>c.checked=chk);renderPaidBulkBar();}
function renderPaidBulkBar(){
  const el=$('#paidBulkSlot');if(!el)return;
  const idxs=[...PAID_SEL].filter(i=>S.paid[i]);
  if(!idxs.length){el.innerHTML='';return;}
  const tot=idxs.reduce((s,i)=>s+(+S.paid[i].paid||0),0);
  el.innerHTML=`<div class="bulk-bar"><div><b>${idxs.length}</b> paid entry(s) selected · Total: <b>${inr(tot)}</b></div><div class="row" style="margin:0"><button class="btn sm pri" onclick="bulkUndoPaid()">${IC.undo} Move Selected back to Outstanding</button><button class="btn sm" style="background:rgba(255,255,255,.15);color:#fff;border-color:rgba(255,255,255,.25)" onclick="PAID_SEL.clear();$$('.paid-chk,#paidChkAll').forEach(c=>c.checked=false);renderPaidBulkBar()">Clear</button></div></div>`;
}
function dismissReviewItem(idx){
  if(!Array.isArray(S.needsReview))return;
  S.needsReview.splice(idx,1);sv();pTab();toast('Review item dismissed');
}
function pList(){MM=new Map(S.master.map(m=>[nk(m.v),m]));const q=LQ.toLowerCase();return S.paid.map((p,i)=>({p:enrichPaidEntry(p),i,e:enr1(p.r,i)})).filter(x=>!q||(x.e.v+' '+(x.p.invNo||x.p.r.f[4])+' '+x.e.sites.join(' ')+' '+(x.p.utr||'')).toLowerCase().includes(q))}
function pTab(){
  const L=pList(),gs={};L.forEach(x=>(gs[x.p.at]=gs[x.p.at]||[]).push(x));
  const rev=Array.isArray(S.needsReview)?S.needsReview:[];
  const revHtml=rev.length?`<div class="card" style="border-left:4px solid var(--amb);background:var(--amb-bg);margin-bottom:14px">
    <h3 style="margin-bottom:6px">⚠ Needs Review (${rev.length}) — UTR-Linked Paid Invoices Reappeared in Outstanding</h3>
    <p class="note" style="color:var(--ink);margin-bottom:8px">These entries have a bank UTR so they were <b>NOT</b> auto-reversed. Verify with your accounts team.</p>
    <div class="tw" style="max-height:24vh;background:var(--card)"><table><thead><tr><th>Vendor</th><th>Invoice No.</th><th>Inv Date</th><th>UTR</th><th class="num">Paid Amt</th><th class="num">Pending Now</th><th>Action</th></tr></thead><tbody>
      ${rev.map((rv,idx)=>`<tr><td><b>${esc(rv.vendor)}</b></td><td>${esc(rv.invNo)}</td><td>${esc(fd(rv.invDate)||'—')}</td><td><span class="utr-code">${esc(rv.utr)}</span></td><td class="num">${inr(rv.paidAmt)}</td><td class="num od">${inr(rv.pendingAmt)}</td><td><button class="btn xs" onclick="dismissReviewItem(${idx})">Mark Reviewed</button></td></tr>`).join('')}
    </tbody></table></div></div>`:'';
  let h='',last='';
  L.forEach(x=>{
    if(x.p.at!==last){last=x.p.at;const a=gs[last];h+=`<tr class="grp"><td colspan="${COLS.length+6}">Paid on ${fd(last)} · ${a.length} entries · ${inr(a.reduce((s,y)=>s+y.p.paid,0))}</td></tr>`;}
    const pCls=x.p.kind==='Part'?'amb':'ok';
    const utrTxt=x.p.utr||(x.p.utrs&&x.p.utrs.length?x.p.utrs.map(u=>u.utr).join(', '):'');
    h+=`<tr>
      <td><input type="checkbox" class="row-chk paid-chk" ${PAID_SEL.has(x.i)?'checked':''} onchange="togPaidSel(${x.i},this.checked)"></td>
      <td>${fd(x.p.at)}</td>
      <td><span class="pill ${pCls}">${KL[x.p.kind]||x.p.kind}</span></td>
      <td>${utrTxt?`<span class="utr-code">${esc(utrTxt)}</span>`:'<span class="note">—</span>'}</td>
      <td class="num"><b>${Math.round(x.p.paid).toLocaleString('en-IN')}</b></td>
      ${tds(x.e)}
      <td><div class="act"><button class="btn xs" onclick="editPaidModal(${x.i})" title="Edit Payment Complete Entry">${IC.edit} Edit</button><button class="btn xs inf" onclick="undoP(${x.i})" title="Move back to Outstanding">${IC.undo} Move back to Outstanding</button><button class="btn xs bad" onclick="delP(${x.i})" title="Delete">${IC.trash}</button></div></td>
    </tr>`;
  });
  $('#pt').innerHTML=revHtml+(L.length?`<div class="tw" style="max-height:68vh"><table><thead><tr><th style="width:32px"><input id="paidChkAll" type="checkbox" class="row-chk" onchange="togPaidSelAll(this.checked)"></th><th>Paid On</th><th>Status</th><th>UTR</th><th class="num">Paid Amt</th>${COL_ORDER.map(j=>`<th>${hd(COLS[j])}</th>`).join('')}<th>Actions</th></tr></thead><tbody>${h}</tbody></table></div><div id="paidBulkSlot"></div>`:'<p class="note" style="text-align:center;padding:16px">No matching records.</p>');
  renderPaidBulkBar();
  if(typeof applyRBAC==='function')applyRBAC();
}
function restorePaidEntryToInv(p){
  enrichPaidEntry(p);
  const r=p.r||{f:COLS.map(()=>''),cat:'',k:p.normKey||'',ed:{}};
  if(!Array.isArray(r.f)||r.f.length<COLS.length){
    const padded=COLS.map((_,idx)=>r.f&&r.f[idx]!=null?r.f[idx]:'');
    r.f=padded;
  }
  if(p.vendor)r.f[2]=p.vendor;
  if(p.invNo)r.f[4]=p.invNo;
  if(p.invDate)r.f[6]=p.invDate;
  if(p.origAmt>0){r.f[5]=p.origAmt;if(r.ed&&5 in r.ed)r.ed[5]=p.origAmt;}
  assignStableKeys([r]);
  const exIdx=S.inv.findIndex(x=>getInvStableKey(x)===r.k);
  if(exIdx>=0){
    if(p.kind==='Part')S.inv[exIdx].f[5]=(+val(S.inv[exIdx],5)||0)+(+p.paid||0);
  }else{
    S.inv.push(r);
  }
  return r;
}
function editPaidModal(i,reopenPop=false){
  const p=S.paid[i];if(!p)return;
  enrichPaidEntry(p);
  const vName=p.vendor||p.r?.f?.[2]||'';
  modal(`
    <h3>${IC.edit} Edit Payment Complete Entry</h3>
    <div class="fg">
      <label>Vendor Name<input id="epV" type="text" value="${esc(vName)}"></label>
      <label>Invoice No.<input id="epInv" type="text" value="${esc(p.invNo||p.r?.f?.[4]||'')}"></label>
      <label>Invoice Date<input id="epInvDt" type="date" value="${esc(isValidDate(p.invDate)?p.invDate:'')}"></label>
      <label>Paid On Date<input id="epAt" type="date" value="${esc(isValidDate(p.at)?p.at:TODAY)}"></label>
      <label>Paid Amount (₹)<input id="epAmt" type="number" step="any" value="${esc(p.paid||0)}"></label>
      <label>Status<select id="epKind">
        <option value="Full" ${p.kind==='Full'?'selected':''}>Paid (Full)</option>
        <option value="Part" ${p.kind==='Part'?'selected':''}>Part Paid</option>
        <option value="Manual" ${p.kind==='Manual'?'selected':''}>Marked Paid</option>
      </select></label>
      <label>UTR Number (Optional)<input id="epUtr" type="text" value="${esc(p.utr||'')}" placeholder="Leave blank if no UTR"></label>
      <label>Narration / Remark<input id="epNarr" type="text" value="${esc(val(p.r,3)||'')}"></label>
    </div>
    <div class="row" style="justify-content:flex-end;margin:0">
      <button class="btn" onclick="${reopenPop?`openVendor360('${esc(vName)}','paid')`:'closeModal()'}">Cancel</button>
      <button class="btn pri" onclick="savePaidEdit(${i},${reopenPop?'true':'false'})">${IC.check} Save Changes</button>
    </div>
  `,false);
}
function savePaidEdit(i,reopenPop=false){
  const p=S.paid[i];if(!p)return;
  enrichPaidEntry(p);
  const oldDesc=`${p.vendor} · ${p.invNo} · ${inr(p.paid)} · UTR:${p.utr||'—'}`;
  const nv=($('#epV')?.value||'').trim()||p.vendor;
  const nInv=($('#epInv')?.value||'').trim()||p.invNo;
  const nInvDt=$('#epInvDt')?.value||p.invDate;
  const nAt=$('#epAt')?.value||p.at||TODAY;
  const nAmt=+($('#epAmt')?.value||0);
  const nKind=$('#epKind')?.value||p.kind||'Manual';
  const nUtr=($('#epUtr')?.value||'').trim().toUpperCase();
  const nNarr=($('#epNarr')?.value||'').trim();
  p.vendor=nv;p.invNo=nInv;p.invDate=nInvDt;p.at=nAt;p.paid=nAmt;p.kind=nKind;p.utr=nUtr;
  p.normKey=buildStableKeyBase(nv,nInv,nInvDt);
  if(p.r&&Array.isArray(p.r.f)){
    p.r.f[2]=nv;p.r.f[4]=nInv;if(nInvDt)p.r.f[6]=nInvDt;p.r.f[3]=nNarr;
    if(p.r.ed){delete p.r.ed[2];delete p.r.ed[4];delete p.r.ed[6];delete p.r.ed[3];}
  }
  sv();
  addLog('Edited Paid Entry',`${nv} · ${nInv} (${inr(nAmt)})`);
  addAudit('Edited Paid Entry',`${nv} · ${nInv}`,oldDesc,`${nv} · ${nInv} · ${inr(nAmt)} · UTR:${nUtr||'—'}`);
  if(reopenPop){render();openVendor360(nv,'paid');}else{closeModal();render();}
  toast('Payment Complete record updated');
}
async function undoP(i,reopenPop=false){
  const p=S.paid[i];if(!p)return;
  enrichPaidEntry(p);
  const vName=p.vendor||p.r?.f?.[2]||'';
  if(!await ask(`Move this invoice back to Outstanding?\n${vName} · ${p.invNo} · ${inr(p.origAmt||p.paid)}`))return;
  const restoredR=restorePaidEntryToInv(p);
  S.paid.splice(i,1);PAID_SEL.delete(i);sv();
  addLog('Moved Back to Outstanding',`${vName} · ${p.invNo} (${inr(p.origAmt||p.paid)})`);
  addAudit('Reverse to Outstanding',`${vName} · ${p.invNo}`,`Payment Complete (${inr(p.paid)})`,`Outstanding (${inr(p.origAmt||p.paid)})`);
  render();
  if(reopenPop)openVendor360(vName,'open');
  if(typeof pushUndo==='function'){
    pushUndo(`Moved ${vName} · ${p.invNo} back to Outstanding`,()=>{
      const idx=S.inv.indexOf(restoredR);if(idx>=0)S.inv.splice(idx,1);
      S.paid.splice(Math.min(i,S.paid.length),0,p);
      sv();render();toast('Undid Move Back to Outstanding');
    });
  }else{toast('Restored to Outstanding');}
}
async function bulkUndoPaid(){
  const idxs=[...PAID_SEL].filter(i=>S.paid[i]).sort((a,b)=>b-a);
  if(!idxs.length)return;
  const tot=idxs.reduce((s,i)=>s+(+S.paid[i].paid||0),0);
  if(!await ask(`Move ${idxs.length} selected Payment Complete entry(s) worth ${inr(tot)} back to Outstanding?`))return;
  const snap=[];
  idxs.forEach(i=>{
    const p=S.paid[i];
    if(p){
      const restoredR=restorePaidEntryToInv(p);
      S.paid.splice(i,1);
      snap.push({i,p,restoredR});
    }
  });
  PAID_SEL.clear();sv();
  addLog('Bulk Moved Back to Outstanding',`${snap.length} entries (${inr(tot)})`);
  addAudit('Bulk Reverse to Outstanding',`${snap.length} entries`,'Payment Complete',`Outstanding (${inr(tot)})`);
  render();
  if(typeof pushUndo==='function' && snap.length){
    pushUndo(`Moved ${snap.length} entry(s) back to Outstanding`,()=>{
      snap.slice().reverse().forEach(({i,p,restoredR})=>{
        const idx=S.inv.indexOf(restoredR);if(idx>=0)S.inv.splice(idx,1);
        S.paid.splice(Math.min(i,S.paid.length),0,p);
      });
      sv();render();toast('Undid Bulk Reverse');
    });
  }else{toast(`${snap.length} invoice(s) restored to Outstanding`);}
}
async function delP(i,reopenPop=false){const p=S.paid[i];if(!p)return;const vName=p.vendor||p.r?.f?.[2]||'';if(await ask('Permanently delete this payment record?\n'+vName+' · '+(p.invNo||p.r?.f?.[4]||''))){S.paid.splice(i,1);PAID_SEL.delete(i);addAudit('Deleted Paid Record',`${vName} · ${p.invNo||p.r?.f?.[4]||''}`,inr(p.paid||0),'Deleted');sv();render();if(reopenPop)openVendor360(vName,'paid');toast('Record deleted')}}
function expPaid(){
  const L=pList();
  if(!L.length){toast('No payment records to export');return;}
  const hdr=['Paid On','Status','UTR','Paid Amount','Site',...COL_ORDER.map(j=>hd(COLS[j]))];
  const rows=[hdr];
  const overdueRows=[];
  L.forEach((x,idx)=>{
    if(x.e.od>0)overdueRows.push(idx+1);
    const utrTxt=x.p.utr||(x.p.utrs&&x.p.utrs.length?x.p.utrs.map(u=>u.utr).join(', '):'');
    rows.push([fd(x.p.at),KL[x.p.kind]||x.p.kind,utrTxt,Math.round(x.p.paid),x.e.site,...COL_ORDER.map(j=>xv(COLS[j],val(x.p.r,j)))]);
  });
  wbkStyled([['Payment Complete',rows,{
    amtCols:[3,11],
    dateCols:[0,5,6,12,14],
    siteCol:4,
    overdueRows
  }]],`Payment_Complete_${TODAY}.xlsx`);
}

/* 7. VENDOR MASTER */
function getMasterVendorId(m){
  if(!m||!m.d)return '';
  const k=Object.keys(m.d).find(x=>/^vendor\s*id$/i.test(x.trim()))||Object.keys(m.d).find(x=>/vendor\s*id/i.test(x));
  return k?String(m.d[k]||'').trim():'';
}
function setMasterVendorId(m,vid){
  if(!m)return;
  m.d=m.d||{};
  const k=Object.keys(m.d).find(x=>/^vendor\s*id$/i.test(x.trim()))||'Vendor ID';
  const clean=String(vid||'').trim().toUpperCase();
  if(clean)m.d[k]=clean;
  else delete m.d[k];
}
function findMasterByVendorId(vid,excludeIdx=-1){
  const target=nk(vid);
  if(!target)return -1;
  return S.master.findIndex((m,i)=>{
    if(i===excludeIdx)return false;
    const raw=getMasterVendorId(m);
    if(!raw)return false;
    return raw.split(/\s*\/\s*/).some(part=>nk(part)===target);
  });
}
function propagateVendorRename(oldName,newName){
  const oNk=nk(oldName), nClean=String(newName||'').trim();
  if(!oNk||!nClean||oNk===nk(nClean))return {inv:0,paid:0,utr:0,stmt:0};
  let invC=0,paidC=0,utrC=0,stmtC=0;
  S.inv.forEach(r=>{
    if(nk(r.f?.[2])===oNk){
      r.f[2]=nClean;
      if(r.ed&&2 in r.ed)delete r.ed[2];
      invC++;
    }
  });
  if(invC && typeof assignStableKeys==='function')assignStableKeys(S.inv);
  S.paid.forEach(p=>{
    const pv=p.vendor||p.r?.f?.[2]||'';
    if(nk(pv)===oNk){
      p.vendor=nClean;
      if(p.r&&Array.isArray(p.r.f))p.r.f[2]=nClean;
      if(p.r&&p.r.ed&&2 in p.r.ed)delete p.r.ed[2];
      if(typeof buildStableKeyBase==='function')p.normKey=buildStableKeyBase(nClean,p.invNo||p.r?.f?.[4]||'',p.invDate||p.r?.f?.[6]||'');
      paidC++;
    }
  });
  if(Array.isArray(S.utr)){
    S.utr.forEach(u=>{if(nk(u.v)===oNk){u.v=nClean;utrC++;}});
  }
  if(S.stmt){
    (S.stmt.ledger||[]).forEach(x=>{if(nk(x.vendor)===oNk){x.vendor=nClean;stmtC++;}});
    (S.stmt.histPending||[]).forEach(x=>{if(nk(x.vendor)===oNk){x.vendor=nClean;stmtC++;}});
  }
  if(invC||paidC)sv();
  if(utrC)LS.s('utr',S.utr);
  if(stmtC)LS.s('stmt',S.stmt);
  return {inv:invC,paid:paidC,utr:utrC,stmt:stmtC};
}
function checkDupVendorIdUI(){
  const box=$('#mIdWarn');if(!box)return;
  const vid=($('#mid')?.value||'').trim();
  if(!vid){box.innerHTML='';return;}
  const hitIdx=findMasterByVendorId(vid);
  if(hitIdx>=0){
    const ex=S.master[hitIdx];
    box.innerHTML=`<div class="gs-banner" style="margin-top:10px;margin-bottom:0;border-left-color:var(--amb);background:var(--amb-bg)">
      <div><b>⚠ Duplicate Vendor ID (${esc(vid.toUpperCase())}):</b> Already assigned to <b>${esc(ex.v)}</b> (${esc(ex.s.join(', ')||'No site')} · ${esc(ex.d?.Type||'Unset')}).</div>
      <div class="row" style="margin:0">
        <button type="button" class="btn xs pri" onclick="addM()">Merge / Update</button>
        <button type="button" class="btn xs inf" onclick="editMasterVendorModal(${hitIdx})">${IC.edit} Edit Existing</button>
      </div>
    </div>`;
  }else{
    box.innerHTML='';
  }
}
function mergeMasterVendorEntries(targetIdx,sourceIdx,finalName,extraSitesStr,newType,newVid,cascade=true){
  const target=S.master[targetIdx];
  if(!target)return;
  const oldTargetName=target.v;
  const src=sourceIdx>=0&&sourceIdx!==targetIdx?S.master[sourceIdx]:null;
  const oldSrcName=src?src.v:'';
  if(finalName&&finalName.trim())target.v=finalName.trim();
  if(src){
    (src.s||[]).forEach(s=>{if(s&&!target.s.includes(s))target.s.push(s);});
    Object.entries(src.d||{}).forEach(([dk,dv])=>{
      if(!dv)return;
      if(!target.d[dk])target.d[dk]=dv;
      else if(nk(target.d[dk])!==nk(dv)&&!/vendor\s*id/i.test(dk)){
        const parts=target.d[dk].split(' / ');
        dv.split(' / ').forEach(x=>{if(x&&!parts.includes(x))parts.push(x);});
        target.d[dk]=parts.join(' / ');
      }
    });
  }
  if(extraSitesStr){
    extraSitesStr.split(/[,;\/&]/).map(canonS).filter(Boolean).forEach(x=>{if(!target.s.includes(x))target.s.push(x);});
  }
  if(newType)target.d.Type=newType;
  if(newVid)setMasterVendorId(target,newVid);
  if(src&&sourceIdx>=0&&sourceIdx!==targetIdx){
    S.master.splice(sourceIdx,1);
  }
  let c1={inv:0,paid:0,utr:0,stmt:0},c2={inv:0,paid:0,utr:0,stmt:0};
  if(cascade){
    if(oldTargetName&&nk(oldTargetName)!==nk(target.v))c1=propagateVendorRename(oldTargetName,target.v);
    if(oldSrcName&&nk(oldSrcName)!==nk(target.v))c2=propagateVendorRename(oldSrcName,target.v);
  }
  LS.s('master',S.master);
  const totInv=c1.inv+c2.inv,totPaid=c1.paid+c2.paid,totUtr=c1.utr+c2.utr;
  addLog('Merged/Renamed Vendor',`${oldSrcName||oldTargetName} → ${target.v}${newVid?' ('+newVid.toUpperCase()+')':''}`);
  if(typeof addAudit==='function')addAudit('Vendor Master Merge/Rename',target.v,oldSrcName||oldTargetName,`${target.v} (${getMasterVendorId(target)||'No ID'}) · Updated ${totInv} inv, ${totPaid} paid, ${totUtr} UTR`);
  closeModal();
  toast(`Saved & merged into "${target.v}"${totInv||totPaid?` · Synced ${totInv} open, ${totPaid} paid`:''}`);
  render();
}
function openVendorDupMergeModal(existingIdx,incoming){
  const ex=S.master[existingIdx];if(!ex)return;
  const exId=getMasterVendorId(ex);
  const srcIdx=incoming.sourceIdx!=null?incoming.sourceIdx:-1;
  modal(`
    <h3>⚠ Duplicate Vendor ID / Match Found</h3>
    <p class="note" style="margin-bottom:12px">Vendor ID <b>${esc((incoming.vid||exId).toUpperCase())}</b> already exists in Vendor Master. Choose how to merge so no duplicate is created:</p>
    <div class="grid" style="margin-bottom:12px">
      <div class="card" style="padding:12px;background:var(--card-alt);margin:0">
        <div class="note" style="font-weight:700;text-transform:uppercase">Existing in Master</div>
        <div style="font-weight:700;font-size:14px;margin:4px 0">${esc(ex.v)}</div>
        <div class="note">ID: <b>${esc(exId||'—')}</b> · Sites: <b>${esc(ex.s.join(', ')||'—')}</b> · Type: <b>${esc(ex.d?.Type||'—')}</b></div>
      </div>
      <div class="card" style="padding:12px;background:var(--pri2);margin:0">
        <div class="note" style="font-weight:700;text-transform:uppercase">Your Entered Details</div>
        <div style="font-weight:700;font-size:14px;margin:4px 0">${esc(incoming.v)}</div>
        <div class="note">ID: <b>${esc((incoming.vid||exId||'—').toUpperCase())}</b> · Sites: <b>${esc(incoming.s||'—')}</b> · Type: <b>${esc(incoming.t||'—')}</b></div>
      </div>
    </div>
    <label class="chk" style="margin-bottom:14px"><input id="vmCascade" type="checkbox" checked> Also update vendor name across Outstanding, Payment Complete, UTR &amp; Statement Ledger</label>
    <div class="row" style="justify-content:flex-end;margin:0;gap:8px">
      <button type="button" class="btn sm" onclick="closeModal()">Cancel</button>
      <button type="button" class="btn sm inf" id="vmKeepOldBtn">${IC.check} Merge &amp; Keep "${esc(ex.v)}"</button>
      <button type="button" class="btn sm pri" id="vmUseNewBtn">${IC.check} Merge &amp; Rename to "${esc(incoming.v)}"</button>
    </div>
  `,false);
  $('#vmKeepOldBtn').onclick=()=>{
    const casc=!!$('#vmCascade')?.checked;
    if(casc && nk(incoming.v)!==nk(ex.v))propagateVendorRename(incoming.v,ex.v);
    mergeMasterVendorEntries(existingIdx,srcIdx,ex.v,incoming.s,incoming.t,incoming.vid||exId,casc);
  };
  $('#vmUseNewBtn').onclick=()=>{
    const casc=!!$('#vmCascade')?.checked;
    mergeMasterVendorEntries(existingIdx,srcIdx,incoming.v,incoming.s,incoming.t,incoming.vid||exId,casc);
  };
}
function editMasterVendorModal(idx){
  const m=S.master[idx];if(!m)return;
  const curId=getMasterVendorId(m);
  const curSites=(m.s||[]).join(', ');
  const curType=m.d?.Type||'';
  modal(`
    <h3>${IC.edit} Edit / Rename Vendor Master</h3>
    <p class="note" style="margin-bottom:10px">Rename this vendor if its name changed in your Outstanding Sheet, or update Vendor ID / Site(s) / Type.</p>
    <div class="fg">
      <label style="grid-column:1/-1">Vendor Name<input id="emV" type="text" value="${esc(m.v)}"></label>
      <label>Vendor ID<input id="emId" type="text" value="${esc(curId)}" placeholder="e.g. UG7788" oninput="checkEditMasterIdDup(${idx})"></label>
      <label>Site(s)<input id="emS" type="text" value="${esc(curSites)}" placeholder="e.g. Pune, Mumbai"></label>
      <label>Vendor Type<input id="emT" type="text" value="${esc(curType)}" placeholder="Purchase / Service"></label>
    </div>
    <div id="emIdWarn"></div>
    <label class="chk" style="margin:10px 0 14px"><input id="emCasc" type="checkbox" checked> Also rename across Outstanding, Payment Complete, UTR &amp; Statement Ledger</label>
    <div class="row" style="justify-content:flex-end;margin:0">
      <button type="button" class="btn" onclick="closeModal()">Cancel</button>
      <button type="button" class="btn pri" onclick="saveMasterVendorEdit(${idx})">${IC.check} Save Changes</button>
    </div>
  `,false);
}
function checkEditMasterIdDup(idx){
  const box=$('#emIdWarn');if(!box)return;
  const vid=($('#emId')?.value||'').trim();
  if(!vid){box.innerHTML='';return;}
  const hit=findMasterByVendorId(vid,idx);
  box.innerHTML=hit>=0?`<div class="note" style="color:var(--amb);font-weight:700;margin-bottom:6px">⚠ Duplicate Vendor ID "${esc(vid.toUpperCase())}" already belongs to "${esc(S.master[hit].v)}". Saving will offer to Merge them.</div>`:'';
}
function saveMasterVendorEdit(idx){
  const m=S.master[idx];if(!m)return;
  const newName=($('#emV')?.value||'').trim();
  const newId=($('#emId')?.value||'').trim().toUpperCase();
  const newSitesStr=($('#emS')?.value||'').trim();
  const newType=($('#emT')?.value||'').trim();
  const cascade=!!$('#emCasc')?.checked;
  if(!newName){toast('Vendor name cannot be empty');return;}

  // Duplicate Vendor ID check against OTHER master rows
  const idDupIdx=newId?findMasterByVendorId(newId,idx):-1;
  if(idDupIdx>=0){
    openVendorDupMergeModal(idDupIdx,{v:newName,s:newSitesStr,t:newType,vid:newId,sourceIdx:idx});
    return;
  }
  // Duplicate exact Vendor Name check against OTHER master rows
  const nameDupIdx=S.master.findIndex((x,i)=>i!==idx&&nk(x.v)===nk(newName));
  if(nameDupIdx>=0){
    openVendorDupMergeModal(nameDupIdx,{v:newName,s:newSitesStr,t:newType,vid:newId||getMasterVendorId(m),sourceIdx:idx});
    return;
  }

  const oldName=m.v;
  const oldId=getMasterVendorId(m);
  m.v=newName;
  m.s=newSitesStr?newSitesStr.split(/[,;\/&]/).map(canonS).filter((x,i,a)=>x&&a.indexOf(x)===i):[];
  m.d=m.d||{};
  if(newType)m.d.Type=newType;else delete m.d.Type;
  setMasterVendorId(m,newId);

  let stats={inv:0,paid:0,utr:0,stmt:0};
  if(cascade && nk(oldName)!==nk(newName)){
    stats=propagateVendorRename(oldName,newName);
  }
  LS.s('master',S.master);
  addLog('Edited Vendor Master',`${oldName}${oldName!==newName?' → '+newName:''}${newId?' ('+newId+')':''}`);
  if(typeof addAudit==='function')addAudit('Edited Vendor Master',newName,`${oldName} (${oldId||'No ID'})`,`${newName} (${newId||'No ID'}) · Sites: ${m.s.join(', ')||'—'}`);
  closeModal();
  const extra=(stats.inv||stats.paid||stats.utr)?` · Renamed in ${stats.inv} open, ${stats.paid} paid, ${stats.utr} UTR`:'';
  toast('Vendor updated'+extra);
  render();
}
function rMast(){
  const have=new Set(S.master.map(m=>nk(m.v))),miss=[...new Set(S.inv.map(r=>r.f[2]))].filter(v=>!have.has(nk(v))).sort(),el=$('#t-mast'),bs={};
  S.master.forEach(m=>m.s.forEach(s=>bs[s]=(bs[s]||0)+1));
  el.innerHTML=`<div class="card"><div class="row-between" style="margin-bottom:8px"><h3>${IC.user} Vendor Master Directory</h3><label class="btn sm pri" data-perm="staffUpload">${IC.plus} Upload Vendor Master<input type="file" accept=".xlsx,.xls,.csv" hidden onchange="upMas(event)"></label></div><p class="note">Upload your master sheet (Main Sheet with Vendor Name, Owner Site Short Name, Vendor ID, Type). Smart Merge keeps manually added vendors safe.</p><div class="row" style="margin:10px 0 0"><span class="pill">${S.master.length} Total Vendors</span>${Object.entries(bs).map(([s,n])=>`<span class="pill site">${esc(s)}: ${n}</span>`).join('')}</div></div>${S.master.length?`<div class="grid" style="margin-bottom:16px"><div class="card"><h3>${IC.pin} Vendors Mapped by Site</h3><div class="cv-sm"><canvas id="msSite"></canvas></div></div><div class="card"><h3>${IC.tag} Vendor Type Mix (Purchase vs Service)</h3><div class="cv-sm"><canvas id="msType"></canvas></div></div></div>`:''}${miss.length?`<div class="card" style="border-left:4px solid var(--amb)"><h3>${miss.length} Unmapped Vendors in Outstanding Sheet</h3><p class="note">Click any vendor name to pre-fill the form below and assign their site &amp; Vendor ID.</p><div class="row" style="margin-top:10px;margin-bottom:0">${miss.map(v=>`<button class="btn xs" onclick="$('#mv').value=this.textContent;$('#mid').focus()">${esc(v)}</button>`).join('')}</div></div>`:''}<div class="card"><h3>${IC.plus} Add or Update Vendor</h3><div class="bar" style="margin-bottom:0"><div class="fld"><span>Vendor Name</span><input id="mv" type="text" placeholder="e.g. August Assortments"></div><div class="fld"><span>Vendor ID</span><input id="mid" type="text" placeholder="e.g. UG7788" oninput="checkDupVendorIdUI()"></div><div class="fld"><span>Site(s)</span><input id="ms" type="text" placeholder="e.g. Pune, Mumbai"></div><div class="fld"><span>Vendor Type</span><input id="mt" type="text" placeholder="Purchase / Service"></div><button class="btn pri" onclick="addM()" style="height:39px">${IC.check} Save Vendor</button></div><div id="mIdWarn"></div></div><div class="card"><div class="row"><div class="search-wrap" style="min-width:260px;flex:1;max-width:420px">${IC.search}<input type="search" placeholder="Search vendor, Vendor ID, site, GSTIN..." value="${esc(MQ)}" oninput="MQ=this.value;mTab()"></div></div><div id="mtb"></div></div>`;
  mTab();if(!window.Chart||!S.master.length)return;initChartDefaults();
  const base={responsive:true,maintainAspectRatio:false},cols=[getC('--c1'),getC('--c4'),getC('--c2'),getC('--c5'),getC('--c3'),getC('--ok')],bsEnt=Object.entries(bs).sort((a,b)=>b[1]-a[1]);
  CH.push(new Chart($('#msSite'),{type:'doughnut',data:{labels:bsEnt.map(x=>x[0]),datasets:[{data:bsEnt.map(x=>x[1]),backgroundColor:cols,borderWidth:2,borderColor:getC('--card')}]},options:{...base,cutout:'58%',plugins:{legend:{position:'right'}}}}));
  let pC=0,sC=0,oC=0;S.master.forEach(m=>{const t=m.d.Type||'';if(/purchase/i.test(t))pC++;else if(/service/i.test(t))sC++;else oC++});
  CH.push(new Chart($('#msType'),{type:'pie',data:{labels:['Purchase','Service','Other / Unset'],datasets:[{data:[pC,sC,oC],backgroundColor:[getC('--c1'),getC('--c4'),getC('--c5')],borderWidth:2,borderColor:getC('--card')}]},options:{...base,plugins:{legend:{position:'right'}}}}));
}
function mTab(){
  const q=nk(MQ),L=S.master.map((m,i)=>({...m,i})).filter(m=>!q||nk(m.v+' '+m.s.join(' ')+' '+Object.values(m.d).join(' ')).includes(q)).slice(0,300);
  const canEdit=(CUR_USER&&CUR_USER.role==='admin')||SEC.perms.staffEdit;
  $('#mtb').innerHTML=L.length?`<div class="tw" style="max-height:60vh"><table><thead><tr><th>Vendor Name (Click for 360°)</th><th>Mapped Sites</th><th>Additional Details</th><th>Action</th></tr></thead><tbody>${L.map(m=>`<tr class="k" data-v="${esc(m.v)}" onclick="openVendor360(this.dataset.v)"><td><b>${esc(m.v)}</b></td><td>${m.s.length?m.s.map(s=>`<span class="pill site">${esc(s)}</span>`).join(' '):'<span class="note">Not set</span>'}</td><td style="color:var(--mut);font-size:12.5px">${esc(Object.entries(m.d).map(([a,b])=>a+': '+b).join(' · '))}</td><td onclick="event.stopPropagation()"><div class="act"><button class="btn xs inf" data-v="${esc(m.v)}" onclick="openVendor360(this.dataset.v)">${IC.eye} 360°</button>${canEdit?`<button class="btn xs" onclick="editMasterVendorModal(${m.i})" title="Edit / Rename Vendor">${IC.edit} Edit</button>`:''}<button class="btn xs bad" onclick="delM(${m.i})">${IC.trash}</button></div></td></tr>`).join('')}</tbody></table></div>${S.master.length>300?'<p class="note" style="margin-top:8px">Showing first 300 matches. Use search to narrow down.</p>':''}`:'<p class="note" style="text-align:center;padding:16px">No vendors found. Upload your Vendor Master Excel.</p>';
  if(typeof applyRBAC==='function')applyRBAC();
}
function addM(){
  const v=($('#mv')?.value||'').trim(), vid=($('#mid')?.value||'').trim().toUpperCase(), s=($('#ms')?.value||'').trim(), t=($('#mt')?.value||'').trim();
  if(!v){toast('Enter a vendor name');return;}
  // 1. Check Duplicate Vendor ID first
  const idDupIdx=vid?findMasterByVendorId(vid):-1;
  if(idDupIdx>=0){
    const ex=S.master[idDupIdx];
    if(nk(ex.v)!==nk(v)){
      openVendorDupMergeModal(idDupIdx,{v,s,t,vid,sourceIdx:-1});
      return;
    }
    // Exact same vendor name + same Vendor ID -> update cleanly in place
    s.split(/[,;\/&]/).map(canonS).filter(Boolean).forEach(x=>{if(!ex.s.includes(x))ex.s.push(x);});
    if(t)ex.d.Type=t;
    setMasterVendorId(ex,vid);
    LS.s('master',S.master);
    toast('Existing vendor updated');render();return;
  }
  // 2. Check existing vendor by exact or fuzzy name (respecting state tags)
  const fk=typeof vFuzzyKey==='function'?vFuzzyKey(v):'';
  const stTag=typeof extractVendorStateTag==='function'?extractVendorStateTag(v):'';
  const nameIdx=S.master.findIndex(m=>{
    if(nk(m.v)===nk(v))return true;
    if(fk && typeof vFuzzyKey==='function' && vFuzzyKey(m.v)===fk){
      const mTag=typeof extractVendorStateTag==='function'?extractVendorStateTag(m.v):'';
      return mTag===stTag;
    }
    return false;
  });
  if(nameIdx>=0){
    const ex=S.master[nameIdx];
    const exId=getMasterVendorId(ex);
    if(nk(ex.v)!==nk(v) || (vid && exId && nk(exId)!==nk(vid))){
      openVendorDupMergeModal(nameIdx,{v,s,t,vid:vid||exId,sourceIdx:-1});
      return;
    }
    s.split(/[,;\/&]/).map(canonS).filter(Boolean).forEach(x=>{if(!ex.s.includes(x))ex.s.push(x);});
    if(t)ex.d.Type=t;
    if(vid)setMasterVendorId(ex,vid);
    LS.s('master',S.master);
    toast('Vendor updated');render();return;
  }
  // 3. Brand new vendor
  const e={v,s:[],d:{}};
  s.split(/[,;\/&]/).map(canonS).filter(Boolean).forEach(x=>{if(!e.s.includes(x))e.s.push(x);});
  if(t)e.d.Type=t;
  if(vid)setMasterVendorId(e,vid);
  S.master.push(e);
  LS.s('master',S.master);
  addLog('Added Vendor',`${v}${vid?' ('+vid+')':''}`);
  toast('Vendor saved');render();
}
async function delM(i){if(await ask('Remove '+S.master[i].v+' from Vendor Master?')){S.master.splice(i,1);LS.s('master',S.master);render();toast('Vendor removed')}}
