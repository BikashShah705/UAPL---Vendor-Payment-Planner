/* ================= v7 UPGRADES: Upload Check · Data Quality · Handover Report · Safe Delete ================= */
function v7Preview(rows, src) {
  const old = new Map(S.inv.map(r => [r.k, r])), nw = new Map(rows.map(r => [r.k, r]));
  let nNew = 0, nGone = 0, up = 0, down = 0, upAmt = 0, downAmt = 0;
  rows.forEach(n => {
    const o = old.get(n.k);
    if (!o) { nNew++; return; }
    const d = (+n.f[5] || 0) - (+val(o, 5) || 0);
    if (d > 1) { up++; upAmt += d; } else if (d < -1) { down++; downAmt -= d; }
  });
  old.forEach((o, k) => { if (!nw.has(k)) nGone++; });
  const oldT = S.inv.reduce((s, r) => s + (+val(r, 5) || 0), 0), newT = rows.reduce((s, r) => s + (+r.f[5] || 0), 0);
  const masterSet = new Set(S.master.map(m => nk(m.v)));
  const badDate = rows.filter(r => !isValidDate(r.f[8])).length;
  const dup = rows.filter(r => /#(?!1$)\d+$/.test(r.k || '')).length;
  const badAmt = rows.filter(r => !(+r.f[5] > 0)).length;
  const noCp = rows.filter(r => r.f[7] === '').length;
  const unkV = S.master.length ? new Set(rows.filter(r => !masterSet.has(nk(r.f[2]))).map(r => nk(r.f[2]))).size : 0;
  const issues = [];
  if (badDate) issues.push('• ' + badDate + ' invoice(s) with invalid/missing due date');
  if (dup) issues.push('• ' + dup + ' duplicate invoice number(s) for the same vendor');
  if (badAmt) issues.push('• ' + badAmt + ' invoice(s) with zero/negative amount');
  if (noCp) issues.push('• ' + noCp + ' invoice(s) without credit period');
  if (unkV) issues.push('• ' + unkV + ' vendor(s) not found in Vendor Master');
  let t = 'UPLOAD CHECK — ' + src + '\n\n';
  t += 'Invoices: ' + S.inv.length + '  →  ' + rows.length + '\n';
  t += 'Outstanding: ' + inr(oldT) + '  →  ' + inr(newT) + '\n\n';
  t += '+ ' + nNew + ' new\n− ' + nGone + ' missing / cleared\n↑ ' + up + ' increased (' + inr(upAmt) + ')\n↓ ' + down + ' reduced (' + inr(downAmt) + ')\n\n';
  t += issues.length ? 'Data issues found (fix later in Quality tab):\n' + issues.join('\n') : 'No data issues found.';
  if (S.inv.length && nGone > S.inv.length * 0.4) t += '\n\n⚠ Many invoices are missing compared to last data. Make sure the complete sheet was uploaded.';
  t += '\n\nProceed with this upload?';
  return t;
}

const _v7Ingest = ingestOutRows;
ingestOutRows = async function (rows, sourceName, opts = {}) {
  if (!opts.isAuto && rows && rows.length) {
    assignStableKeys(S.inv);
    assignStableKeys(rows);
    const nw = new Map(rows.map(r => [r.k, r]));
    const nwIda = new Set(rows.map(r => normKeyPart(r.f[4]) + '|' + pd(r.f[6]) + '|' + Math.round(+r.f[5] || 0)));
    const hasDiffs = S.inv.some(o => {
      const n = nw.get(o.k);
      if (n) return ((+val(o, 5) || 0) - (+n.f[5] || 0)) > 1;
      const ida = normKeyPart(val(o, 4)) + '|' + pd(val(o, 6)) + '|' + Math.round(+val(o, 5) || 0);
      return !nwIda.has(ida);
    });
    // If there are missing/reduced rows, openDiffPreviewModal handles full interactive confirmation
    if (!hasDiffs) {
      if (!await ask(v7Preview(rows, sourceName))) { toast('Upload cancelled — nothing changed'); return false; }
    }
  }
  return _v7Ingest(rows, sourceName, opts);
};

function v7Issues() {
  const R = enr(), hasM = S.master.length > 0;
  const dupCounts = new Map();
  R.forEach(e => {
    const key = normKeyPart(e.v) + '|' + normKeyPart(val(e.r, 4));
    dupCounts.set(key, (dupCounts.get(key) || 0) + 1);
  });
  const nearDupSet = new Set();
  const byVA = new Map();
  R.forEach(e => {
    const k = normKeyPart(e.v) + '|' + Math.round(e.amt);
    if (!byVA.has(k)) byVA.set(k, []);
    byVA.get(k).push(e);
  });
  byVA.forEach(arr => {
    if (arr.length < 2) return;
    for (let a = 0; a < arr.length; a++) {
      for (let b = a + 1; b < arr.length; b++) {
        const d1 = Date.parse(val(arr[a].r, 6) || arr[a].due || '');
        const d2 = Date.parse(val(arr[b].r, 6) || arr[b].due || '');
        if (!isNaN(d1) && !isNaN(d2) && Math.abs(d1 - d2) <= 3 * 864e5) {
          nearDupSet.add(arr[a].i);
          nearDupSet.add(arr[b].i);
        }
      }
    }
  });
  const defs = [
    ['baddate', 'Invalid or missing due date', 'Treated as "Not yet due" until fixed', e => !isValidDate(e.due)],
    ['site', 'Site not mapped (Unassigned)', 'Add the vendor to Vendor Master with its site', e => e.site === 'Unassigned'],
    ['master', 'Vendor missing in Vendor Master', 'Add these vendors in the Vendors tab', e => hasM && !MM.has(nk(e.v))],
    ['cp', 'Credit period missing', 'Due-date logic may be wrong', e => String(val(e.r, 7)).trim() === ''],
    ['amt', 'Zero or negative amount', 'Check the pending amount', e => e.amt <= 0],
    ['dup', 'Duplicate invoice number (same vendor)', 'Same vendor + same invoice number', e => {
      const key = normKeyPart(e.v) + '|' + normKeyPart(val(e.r, 4));
      return (dupCounts.get(key) || 0) > 1;
    }],
    ['neardup', 'Possible duplicate (same vendor + amount within 3 days)', 'Check for double-booked bills with different invoice nos.', e => nearDupSet.has(e.i)],
    ['rem', 'Overdue >90 days with no remark', 'Add a remark so payers know the status', e => e.od > 90 && String(val(e.r, 15)).trim() === '']
  ];
  return defs.map(([id, t, d, fn]) => ({ id, t, d, list: R.filter(fn) }));
}

function v7Inject() {
  const nav = $('nav.sidebar'); if (!nav) return;
  if (!$('nav button[data-t="qual"]')) {
    const b = document.createElement('button');
    b.dataset.t = 'qual'; b.onclick = () => go('qual');
    b.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>Quality <span class="nav-cnt" id="cnt-qual">0</span>';
    const adm = nav.querySelector('button[data-t="admin"]');
    adm ? nav.insertBefore(b, adm) : nav.appendChild(b);
  }
  if (!$('#t-qual')) { const s = document.createElement('section'); s.id = 't-qual'; s.hidden = true; $('main').appendChild(s); }
}

function v7Badge() {
  const c = $('#cnt-qual'); if (!c) return;
  const qPending = Array.isArray(S.reconQueue) ? S.reconQueue.filter(x => x && x.status === 'pending').length : 0;
  c.textContent = (S.inv.length ? v7Issues().reduce((s, x) => s + x.list.length, 0) : 0) + qPending;
}

function rQual() {
  const el = $('#t-qual'); if (!el) return;
  if (!S.inv.length) { el.innerHTML = E; return; }
  const I = v7Issues(), tot = I.reduce((s, x) => s + x.list.length, 0);
  const asofD = S.asof.split('|')[1] || '', age = asofD ? Math.floor((T0 - Date.parse(asofD)) / 864e5) : 0;
  const stale = age > 7 ? `<span class="pill amb">Outstanding sheet last updated ${age} days ago</span>` : '';
  const reconHtml = (typeof renderReconApprovalSection === 'function') ? renderReconApprovalSection() : '';
  el.innerHTML = reconHtml + `<div class="card"><div class="row-between"><div><h3>Data Quality Check ${tot ? `<span class="pill amb">${tot} issue(s)</span>` : '<span class="pill ok">All clean</span>'} ${stale}</h3><p class="note" style="margin:0">Fix these so payers always get correct and complete data.</p></div><div class="row" style="margin:0"><button class="btn sm ok" onclick="v8QuickFixQuality()">✨ 1-Click Fix Spaces &amp; Dates</button><button class="btn sm inf" onclick="v8CleanDuplicatesAndReconcile()">🧹 Clean Duplicates &amp; Reconcile</button><button class="btn sm" onclick="expIssues()">${IC.dl} Export Issues</button><button class="btn sm pri" onclick="expHandover()">${IC.dl} Handover Report</button></div></div></div>` +
    I.map(x => `<details class="card" ${x.list.length ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">${x.list.length ? '⚠' : '✓'} ${esc(x.t)} <span class="pill ${x.list.length ? 'amb' : 'ok'}">${x.list.length}</span>${x.list.length ? ' · ' + inrS(sum(x.list)) : ''} <small class="note">${esc(x.d)}</small></summary>` +
      (x.list.length ? `<div class="tw" style="max-height:34vh;margin-top:10px"><table><thead><tr><th>Vendor</th><th>Invoice No.</th><th>Amount</th><th>Due</th><th>Site</th><th>Action</th></tr></thead><tbody>${x.list.slice(0, 60).map(e => `<tr><td><a class="v-link" data-v="${esc(e.v)}" onclick="openVendor360(this.dataset.v)">${esc(e.v)}</a></td><td>${esc(val(e.r, 4))}</td><td class="num">${inr(e.amt)}</td><td>${esc(fd(e.due) || '—')}</td><td>${esc(e.site)}</td><td><button class="btn xs" onclick="edR(${e.i})">${IC.edit} Fix</button></td></tr>`).join('')}</tbody></table></div>${x.list.length > 60 ? `<p class="note">Showing first 60 of ${x.list.length}. Export for the full list.</p>` : ''}` : '') + `</details>`).join('');
  applyRBAC();
}

function expIssues() {
  const rows = [];
  v7Issues().forEach(x => x.list.forEach(e => rows.push([x.t, e.v, val(e.r, 4), Math.round(e.amt), fd(e.due), e.site])));
  if (!rows.length) { toast('No issues to export'); return; }
  wbk([['Data Issues', [['Issue', 'Vendor', 'Invoice No.', 'Amount', 'Due Date', 'Site'], ...rows]]], `Data_Quality_${TODAY}.xlsx`);
}

function expHandover() {
  const R = enr(); if (!R.length) { toast('No data to report'); return; }
  const ov = R.filter(e => e.od >= 0), d7 = R.filter(e => e.od < 0 && e.od >= -7), cr = R.filter(e => e.od > 90);
  const byV = L => { const m = new Map(); L.forEach(e => { let o = m.get(e.v); if (!o) { o = { v: e.v, s: new Set, n: 0, amt: 0, mx: -9999 }; m.set(e.v, o); } e.sites.forEach(s => o.s.add(s)); o.n++; o.amt += e.amt; o.mx = Math.max(o.mx, e.od); }); return [...m.values()].sort((a, b) => b.amt - a.amt); };
  const inv = L => [['Vendor', 'Site', 'Invoice No.', 'Invoice Date', 'Due Date', 'Amount', 'Overdue Days', 'Remark'], ...[...L].sort((a, b) => b.od - a.od).map(e => [e.v, e.sites.join(', '), val(e.r, 4), fd(val(e.r, 6)), fd(e.due), Math.round(e.amt), e.od, val(e.r, 15)])];
  wbk([
    ['Summary', [['Report date', fd(TODAY)], ['Data as of', S.asof.split('|')[0] || ''], ['Open invoices', R.length], ['Total outstanding', Math.round(sum(R))], ['Due / overdue now', Math.round(sum(ov))], ['Critical (>90 days)', Math.round(sum(cr))], ['Due in next 7 days', Math.round(sum(d7))]]],
    ['Overdue by Vendor', [['Vendor', 'Site', 'Invoices', 'Amount', 'Max Overdue Days'], ...byV(ov).map(x => [x.v, [...x.s].join(', '), x.n, Math.round(x.amt), x.mx])]],
    ['Due Next 7 Days', inv(d7)],
    ['Critical >90 Days', inv(cr)]
  ], `Handover_Report_${TODAY}.xlsx`);
}

// Safe "Delete All": auto backup download + type DELETE to confirm
const typedConfirm = (msg, word) => new Promise(res => {
  modal(`<h3 style="margin-bottom:8px">Confirm Action</h3><p style="white-space:pre-line;color:var(--mut);margin:0 0 12px">${esc(msg)}</p><input id="tcIn" placeholder="Type ${esc(word)} to confirm" style="width:100%;margin-bottom:14px" autocomplete="off"><div class="row" style="justify-content:flex-end;margin:0"><button class="btn" id="tcN">Cancel</button><button class="btn bad" id="tcY" disabled>Confirm</button></div>`);
  const inp = $('#tcIn'), y = $('#tcY');
  inp.oninput = () => { y.disabled = inp.value.trim() !== word; };
  y.onclick = () => { closeModal(); res(true); };
  $('#tcN').onclick = () => { closeModal(); res(false); };
  $('#dlg').oncancel = () => res(false);
});
delAll = async function () {
  if (!S.inv.length) { toast('No outstanding data to delete'); return; }
  if (!await typedConfirm('Delete ALL ' + S.inv.length + ' outstanding invoices from cloud?\nPayment Complete records stay safe.\nA backup file will download automatically first.', 'DELETE')) return;
  exportBackup();
  S.inv = []; S.asof = ''; SEL.clear(); LS.s('asof', ''); sv(); addLog('Delete All Outstanding', 'Backup downloaded first'); render(); toast('Outstanding data cleared');
};

const _v7Render = render;
render = function () {
  v7Inject();
  if (T === 'qual') {
    destroyCharts(CH); destroyCharts(PLCH); updateBadges(); updateHeroStats(); rQual(); v7Badge(); applyRBAC();
    return;
  }
  _v7Render();
  v7Badge();
};
