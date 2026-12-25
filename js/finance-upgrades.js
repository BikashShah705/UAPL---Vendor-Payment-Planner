/* =====================================================================
   FINANCIAL CONTROL UPGRADE: LOADED PAYMENT QUEUE + UTR RECONCILIATION
   (100% Firebase Auth & Admin-UID Secured · Zero localStorage Caching)
   ===================================================================== */
S.utr = Array.isArray(S.utr) ? S.utr : [];
let UQ = '', LQ_BATCH = '';

// 1. Extend LS.s cloud push hook to also sync 'utr' securely to Firebase
const _finOrigLSs = LS.s;
LS.s = function (k, v) {
  const ok = _finOrigLSs(k, v);
  if (ok && !IS_PULLING && k === 'utr') cloudPush();
  return ok;
};

// 2. Preserve r.ld (Loaded metadata) & S.utr during Firebase Cloud Pull
const _finOrigNorm = normalizeState;
normalizeState = function (d) {
  _finOrigNorm(d);
  if (d && d.S) {
    if (Array.isArray(d.S.inv)) {
      d.S.inv.forEach((raw, idx) => {
        if (S.inv[idx] && raw && raw.ld) S.inv[idx].ld = raw.ld;
      });
    }
    S.utr = Array.isArray(d.S.utr) ? d.S.utr.map(u => ({
      id: u.id || ('utr_' + Math.random().toString(36).slice(2, 9)),
      dt: u.dt || '',
      mode: u.mode || 'NEFT',
      utr: u.utr || '',
      desc: u.desc || '',
      amt: +u.amt || 0,
      v: u.v || '',
      ref: u.ref || '',
      sheet: u.sheet || ''
    })) : [];
    if (Array.isArray(S.paid)) S.paid.forEach(p => enrichPaidEntry(p));
    reconcilePaidWithInv(false);
  }
};

// 3. Logout cleanup for S.utr is consolidated in js/auth.js -> ugLogout()

// 4. Preserve Loaded flags & auto-detect Loaded remarks on new Outstanding upload
const _finOrigUpOut = upOut;
upOut = async function (e) {
  const prevLoaded = new Map(S.inv.filter(r => r.ld && r.ld.on).map(r => [r.k, r.ld]));
  await _finOrigUpOut(e);
  let restored = 0, autoDet = 0;
  S.inv.forEach(r => {
    if (prevLoaded.has(r.k)) {
      r.ld = prevLoaded.get(r.k);
      restored++;
    } else if (/loaded|uploaded|in\s*bank|cms|processing|payment\s*queue/i.test(String(val(r, 15) || ''))) {
      r.ld = { on: true, dt: TODAY, amt: +val(r, 5) || 0, batch: 'Sheet Marked', note: String(val(r, 15) || '').trim() };
      autoDet++;
    }
  });
  if (restored || autoDet) {
    sv();
    render();
    toast(`Loaded Queue synced: ${restored} kept · ${autoDet} auto-detected`);
  }
};

// 5. Inject 'Loaded' & 'UTR' Sidebar Tabs + Sections (Right before Admin)
function injectFinTabs() {
  const nav = $('nav.sidebar') || $('nav');
  const admBtn = nav.querySelector('button[data-t="admin"]');
  if (!$('nav button[data-t="load"]')) {
    const b = document.createElement('button');
    b.dataset.t = 'load';
    b.onclick = () => go('load');
    b.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 2v10"/><polyline points="8 8 12 12 16 8"/><rect x="3" y="14" width="18" height="7" rx="2"/></svg>Loaded <span class="nav-cnt" id="cnt-load">0</span>';
    admBtn ? nav.insertBefore(b, admBtn) : nav.appendChild(b);
  }
  if (!$('nav button[data-t="utr"]')) {
    const b = document.createElement('button');
    b.dataset.t = 'utr';
    b.onclick = () => go('utr');
    b.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/></svg>UTR <span class="nav-cnt" id="cnt-utr">0</span>';
    admBtn ? nav.insertBefore(b, admBtn) : nav.appendChild(b);
  }
  if (!$('#t-load')) {
    const s = document.createElement('section'); s.id = 't-load'; s.hidden = true;
    $('main').appendChild(s);
  }
  if (!$('#t-utr')) {
    const s = document.createElement('section'); s.id = 't-utr'; s.hidden = true;
    $('main').appendChild(s);
  }
}

// 6. Smart UTR Bank Sheet Parser (Supports DD-MM-YYYY, NEFT/IFT, Multi-Sheets)
function pdUtr(v) {
  if (v === '' || v == null) return '';
  if (typeof v === 'number') return v > 20000 ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : '';
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})$/);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    const mo = +m[2] - 1, d = +m[1];
    if (mo >= 0 && mo <= 11 && d >= 1 && d <= 31) return iso(y, mo, d);
  }
  return pd(s);
}

function cleanNameKey(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\b(pvt|private|ltd|limited|llp|india|co|company)\b/g, '').replace(/\s+/g, ' ').trim();
}

function matchVendorFromBank(hint) {
  const h = cleanNameKey(hint);
  if (!h || h.length < 3) return hint.trim();
  const pool = [...new Set([...S.master.map(m => m.v), ...S.inv.map(r => r.f[2]), ...S.paid.map(p => p.r.f[2])])].filter(Boolean);
  for (const v of pool) {
    const vn = cleanNameKey(v);
    if (!vn) continue;
    if (vn === h || (h.length >= 6 && (vn.startsWith(h) || h.startsWith(vn)))) return v;
  }
  const hToks = h.split(' ').filter(w => w.length >= 3);
  if (hToks.length >= 2) {
    for (const v of pool) {
      const vn = cleanNameKey(v);
      if (vn.includes(hToks[0]) && vn.includes(hToks[1])) return v;
    }
  }
  return hint.trim();
}

function parseBankDesc(desc) {
  const raw = String(desc || '').trim();
  let mode = 'NEFT', utr = '', benef = raw;
  const mMode = raw.match(/^(NEFT|IFT|RTGS|IMPS|UPI|CHQ)[-\s:]+/i);
  if (mMode) {
    mode = mMode[1].toUpperCase();
    benef = raw.slice(mMode[0].length).trim();
  }
  const mUtr = benef.match(/[-\s]+(CMS\d+|FCM-[A-Z0-9]+|[A-Z]{2,5}\d{8,}|[A-Z0-9]{10,})$/i);
  if (mUtr) {
    utr = mUtr[1].toUpperCase();
    benef = benef.slice(0, mUtr.index).replace(/[-\s]+$/, '').trim();
  }
  return { mode, utr, benef };
}

function parseUtrWB(wb) {
  const out = [];
  for (const sn of wb.SheetNames) {
    const R = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
    let h = -1;
    for (let i = 0; i < Math.min(R.length, 25); i++) {
      const j = R[i].map(x => String(x).toLowerCase()).join('|');
      if (j.includes('description') && j.includes('amount')) { h = i; break; }
    }
    if (h < 0) continue;
    const H = R[h].map(x => String(x).toLowerCase().replace(/\s+/g, ' ').trim());
    const iDt = H.findIndex(x => /^date|paid on|txn date/.test(x));
    const iDesc = H.findIndex(x => x.includes('description') || x.includes('narration') || x.includes('utr'));
    const iAmt = H.findIndex(x => x.includes('amount'));
    const iVend = H.findIndex(x => x.includes('vendor'));
    const iRef = H.findIndex(x => x.includes('ref') || x.includes('invoice') || x.includes('advance'));

    for (let i = h + 1; i < R.length; i++) {
      const r = R[i];
      const desc = iDesc >= 0 ? String(r[iDesc] || '').trim() : '';
      const amtRaw = iAmt >= 0 ? parseFloat(String(r[iAmt]).replace(/,/g, '')) : NaN;
      if (!desc || isNaN(amtRaw) || amtRaw <= 0 || /total/i.test(desc)) continue;
      const dt = iDt >= 0 ? pdUtr(r[iDt]) : TODAY;
      const parsed = parseBankDesc(desc);
      const vCell = iVend >= 0 ? String(r[iVend] || '').trim() : '';
      const refCell = iRef >= 0 ? String(r[iRef] || '').trim() : '';
      const vendor = vCell || matchVendorFromBank(parsed.benef);
      const key = (parsed.utr || nk(desc)) + '|' + Math.round(amtRaw) + '|' + dt;
      out.push({ id: key, dt, mode: parsed.mode, utr: parsed.utr || '-', desc, amt: amtRaw, v: vendor, ref: refCell, sheet: sn });
    }
  }
  return out;
}

async function upUtr(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const incoming = parseUtrWB(await readWB(f));
    if (!incoming.length) { toast('No UTR rows found. Sheet needs Description & Amount columns.'); return; }
    const existing = new Map(S.utr.map(u => [u.id, u]));
    let added = 0, updated = 0;
    incoming.forEach(u => {
      const ex = existing.get(u.id);
      if (!ex) {
        S.utr.unshift(u);
        existing.set(u.id, u);
        added++;
      } else {
        if (!ex.v && u.v) ex.v = u.v;
        if (!ex.ref && u.ref) ex.ref = u.ref;
        updated++;
      }
    });
    S.utr.sort((a, b) => (b.dt || '').localeCompare(a.dt || ''));
    LS.s('utr', S.utr);
    addLog('UTR Sheet Uploaded', `${f.name} (+${added} new, ${updated} existing)`);
    addAudit('UTR Sheet Uploaded', f.name, '', `+${added} new, ${updated} existing`);
    toast(`UTR Synced: +${added} new · ${updated} matched`);
    render();
    if (incoming.length > 0 && typeof openUtrMatchSuggestions === 'function') {
      openUtrMatchSuggestions(incoming);
    }
  } catch (err) { toast('Could not read UTR file'); }
}

function copyUtr(txt) {
  navigator.clipboard?.writeText(txt).then(() => toast('Copied UTR: ' + txt)).catch(() => toast(txt));
}

function findVendorUtrs(vName) {
  const target = cleanNameKey(vName);
  if (!target) return [];
  return S.utr.filter(u => {
    const uv = cleanNameKey(u.v), ud = cleanNameKey(u.desc);
    return (uv && (uv === target || (uv.length >= 6 && (target.startsWith(uv) || uv.startsWith(target))))) || (target.length >= 6 && ud.includes(target.slice(0, 14)));
  });
}

// 7. Loaded Payment Queue Actions (Single, Bulk, Manual Edit, Mark Paid + UTR)
function editLoadedModal(idx) {
  const r = S.inv[idx]; if (!r) return;
  const ld = r.ld || { on: true, dt: TODAY, amt: +val(r, 5) || 0, batch: 'Bank Batch ' + fd(TODAY), note: '' };
  modal(`
    <h3>⏳ Loaded for Payment Details</h3>
    <p class="note" style="margin-bottom:12px"><b>${esc(r.f[2])}</b> · Inv: <b>${esc(val(r, 4))}</b> · Pending: <b>${inr(+val(r, 5) || 0)}</b></p>
    <div class="fg">
      <label>Loaded Status<select id="ldOn"><option value="1" ${ld.on !== false ? 'selected' : ''}>Loaded / Uploaded for Payment</option><option value="0" ${ld.on === false ? 'selected' : ''}>Not Loaded (Remove from Queue)</option></select></label>
      <label>Loaded Date<input id="ldDt" type="date" value="${esc(ld.dt || TODAY)}"></label>
      <label>Loaded Amount (₹)<input id="ldAmt" type="number" step="any" value="${esc(ld.amt || +val(r, 5) || 0)}"></label>
      <label>Bank Batch / Reference<input id="ldBatch" type="text" value="${esc(ld.batch || '')}" placeholder="e.g. HDFC CMS Batch 1"></label>
      <label style="grid-column:1/-1">Remark / Note<input id="ldNote" type="text" value="${esc(ld.note || '')}" placeholder="e.g. Sent to director for bank approval"></label>
    </div>
    <div class="row" style="justify-content:flex-end;margin:0">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn pri" onclick="saveLoaded(${idx})">${IC.check} Save Status</button>
    </div>
  `, false);
}

function saveLoaded(idx) {
  const r = S.inv[idx]; if (!r) return;
  const on = $('#ldOn').value === '1';
  if (!on) { delete r.ld; }
  else {
    const prevLd = r.ld ? Object.assign({}, r.ld) : null;
    r.ld = {
      on: true,
      dt: $('#ldDt').value || TODAY,
      amt: +$('#ldAmt').value || (+val(r, 5) || 0),
      batch: $('#ldBatch').value.trim() || ('Batch ' + fd(TODAY)),
      note: $('#ldNote').value.trim(),
      by: (CUR_USER && CUR_USER.email) ? CUR_USER.email : 'system',
      approvedBy: prevLd && prevLd.approvedBy ? prevLd.approvedBy : '',
      approvedAt: prevLd && prevLd.approvedAt ? prevLd.approvedAt : ''
    };
    addAudit('Loaded for Payment', `${r.f[2]} · ${val(r, 4)}`, prevLd ? (prevLd.batch || 'Loaded') : 'Outstanding', `${r.ld.batch} (${inr(r.ld.amt)})`);
  }
  sv(); closeModal();
  addLog(on ? 'Marked Loaded' : 'Unloaded Payment', `${r.f[2]} · ${val(r, 4)}`);
  toast(on ? 'Marked as Loaded for Payment' : 'Removed from Loaded Queue');
  render();
}

function bulkMarkLoaded() {
  const idxs = [...SEL];
  if (!idxs.length) return;
  const tot = idxs.reduce((s, i) => s + (+val(S.inv[i], 5) || 0), 0);
  modal(`
    <h3>⏳ Mark ${idxs.length} Invoices as Loaded for Bank</h3>
    <p class="note" style="margin-bottom:12px">Total Selected Value: <b>${inr(tot)}</b></p>
    <div class="fg">
      <label>Loaded Date<input id="bldDt" type="date" value="${TODAY}"></label>
      <label>Batch Name<input id="bldBatch" type="text" value="Bank Batch ${fd(TODAY)}" placeholder="e.g. HDFC CMS 16-Dec"></label>
      <label style="grid-column:1/-1">Note (Optional)<input id="bldNote" type="text" placeholder="e.g. Uploaded on bank portal, awaiting approval"></label>
    </div>
    <div class="row" style="justify-content:flex-end;margin:0">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn pri" onclick="commitBulkLoaded()">${IC.check} Confirm Loaded</button>
    </div>
  `, false);
}

function commitBulkLoaded() {
  const dt = $('#bldDt').value || TODAY, batch = $('#bldBatch').value.trim() || ('Batch ' + fd(TODAY)), note = $('#bldNote').value.trim();
  const by = (CUR_USER && CUR_USER.email) ? CUR_USER.email : 'system';
  const prevSnap = [];
  let cnt = 0;
  [...SEL].forEach(i => {
    const r = S.inv[i];
    if (r) {
      prevSnap.push({ r, prev: r.ld ? Object.assign({}, r.ld) : null });
      r.ld = { on: true, dt, amt: +val(r, 5) || 0, batch, note, by, approvedBy: '', approvedAt: '' };
      cnt++;
    }
  });
  SEL.clear(); sv(); closeModal();
  addLog('Bulk Loaded for Bank', `${cnt} invoices · ${batch}`);
  addAudit('Bulk Loaded', `${cnt} invoices`, 'Outstanding', batch);
  if (typeof pushUndo === 'function' && prevSnap.length) {
    pushUndo(`Bulk loaded ${cnt} invoice(s)`, () => {
      prevSnap.forEach(({ r, prev }) => { if (prev) r.ld = prev; else delete r.ld; });
      sv(); render(); toast('Undid Bulk Load');
    });
  } else {
    toast(`${cnt} invoices added to Loaded Queue`);
  }
  render();
}

function settleLoadedWithUtr(idx) {
  const r = S.inv[idx]; if (!r) return;
  const amt = (r.ld && r.ld.amt) ? r.ld.amt : (+val(r, 5) || 0);
  modal(`
    <h3>✓ Complete Payment &amp; Record UTR</h3>
    <p class="note" style="margin-bottom:12px"><b>${esc(r.f[2])}</b> · Inv: <b>${esc(val(r, 4))}</b></p>
    <div class="fg">
      <label>Paid Date<input id="spDt" type="date" value="${TODAY}"></label>
      <label>Paid Amount (₹)<input id="spAmt" type="number" step="any" value="${amt}"></label>
      <label>Mode<select id="spMode"><option>NEFT</option><option>IFT</option><option>RTGS</option><option>IMPS</option></select></label>
      <label>UTR Number (Optional)<input id="spUtr" type="text" placeholder="e.g. CMS3352655499947"></label>
    </div>
    <div class="row" style="justify-content:flex-end;margin:0">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn pri" onclick="commitSettleLoaded(${idx})">${IC.check} Mark Paid &amp; Save UTR</button>
    </div>
  `, false);
}

function commitSettleLoaded(idx) {
  const r = S.inv[idx]; if (!r) return;
  const dt = $('#spDt').value || TODAY, amt = +$('#spAmt').value || (+val(r, 5) || 0), mode = $('#spMode').value, utr = $('#spUtr').value.trim().toUpperCase();
  const prevLd = r.ld ? Object.assign({}, r.ld) : null;
  delete r.ld;
  const entry = makePaidEntry(r, 'Manual', amt, dt, utr);
  if (utr) entry.utrs = [{ utr, dt, amt, mode }];
  S.paid.unshift(entry);
  S.inv.splice(idx, 1);
  if (utr) {
    S.utr.unshift({ id: utr + '|' + Math.round(amt) + '|' + dt, dt, mode, utr, desc: `${mode}-${r.f[2]}-${utr}`, amt, v: r.f[2], ref: val(r, 4), sheet: 'Manual' });
    LS.s('utr', S.utr);
  }
  SEL.clear(); sv(); closeModal();
  addLog('Settled Loaded Payment', `${r.f[2]} · ${inr(amt)}${utr ? ' · ' + utr : ''}`);
  addAudit('Mark Paid (Loaded)', `${r.f[2]} · ${val(r, 4)}`, 'Loaded (' + inr(+val(r, 5) || 0) + ')', 'Paid ' + inr(amt) + (utr ? ' · UTR ' + utr : ''));
  if (typeof pushUndo === 'function') {
    pushUndo(`Settled ${r.f[2]} · ${val(r, 4)}`, () => {
      const pi = S.paid.indexOf(entry);
      if (pi >= 0) S.paid.splice(pi, 1);
      if (prevLd) r.ld = prevLd;
      S.inv.splice(Math.min(idx, S.inv.length), 0, r);
      sv(); render(); toast('Undid payment settlement');
    });
  } else {
    toast('Payment completed' + (utr ? ' & UTR saved!' : '!'));
  }
  render();
}

function approveLoaded(idx) {
  const r = S.inv[idx]; if (!r || !r.ld) return;
  const me = (CUR_USER && CUR_USER.email) ? CUR_USER.email : '';
  const isAdm = CUR_USER && CUR_USER.role === 'admin';
  if (!isAdm && !(SEC.perms && SEC.perms.checkerApprove)) { toast('Only Admin or authorized Checker can approve'); return; }
  if (r.ld.by && me && r.ld.by.toLowerCase() === me.toLowerCase() && !isAdm) {
    toast('Maker-Checker rule: A different user must approve this payment');
    return;
  }
  r.ld.approvedBy = me || 'admin';
  r.ld.approvedAt = TODAY;
  sv();
  addLog('Approved Loaded Payment', `${r.f[2]} · ${val(r, 4)} by ${r.ld.approvedBy}`);
  addAudit('Checker Approved', `${r.f[2]} · ${val(r, 4)}`, 'Maker: ' + (r.ld.by || '—'), 'Approved by ' + r.ld.approvedBy);
  toast('Approved for bank release');
  render();
}

// 8. Render 'Loaded for Payment' Tab
function rLoad() {
  const el = $('#t-load');
  const R = enr().filter(e => e.r.ld && e.r.ld.on);
  const canEdit = (CUR_USER && CUR_USER.role === 'admin') || SEC.perms.staffEdit;
  if (!R.length) {
    el.innerHTML = `<div class="empty"><div class="empty-ic">${IC.clock}</div><h2>No Payments Currently Loaded in Bank Queue</h2><p>Go to <b>Plan</b> tab, check any invoices and click <b>Mark Loaded for Bank</b> (or click <b>Load</b> on any row) to track uploaded/in-process payments here.</p><button class="btn pri" style="margin-top:12px" onclick="go('plan')">Go to Payment Plan →</button></div>`;
    return;
  }
  const batches = [...new Set(R.map(e => e.r.ld.batch || 'Default'))];
  const filtered = LQ_BATCH ? R.filter(e => (e.r.ld.batch || 'Default') === LQ_BATCH) : R;
  const totLd = filtered.reduce((s, e) => s + (+e.r.ld.amt || e.amt), 0);
  const vCnt = new Set(filtered.map(e => e.v)).size;

  el.innerHTML = `
  <div class="kpis">
    ${k('Loaded in Bank Queue', inr(totLd), filtered.length + ' invoices awaiting debit', 'amb', IC.clock)}
    ${k('Vendors in Queue', vCnt, batches.length + ' active batch(es)', '', IC.wallet)}
    ${k('Balance Still Pending', inr(Math.max(0, sum(enr().filter(e => e.od >= 0)) - totLd)), 'Overdue after loaded batch clears', 'pri', IC.done)}
  </div>
  <div class="card">
    <div class="row-between">
      <h3>⏳ Uploaded / Loaded for Payment Queue</h3>
      <div class="row" style="margin:0">
        <select style="width:auto;min-width:170px" onchange="LQ_BATCH=this.value;rLoad()">
          <option value="">All Batches (${R.length})</option>
          ${batches.map(b => `<option value="${esc(b)}" ${LQ_BATCH === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
        </select>
        <button class="btn sm pri" onclick="expLoaded()">${IC.dl} Export Bank Queue (.xlsx)</button>
      </div>
    </div>
    <div class="tw" style="max-height:64vh">
      <table>
        <thead><tr><th>Loaded Date</th><th>Batch</th><th>Vendor Name</th><th>Site</th><th>Invoice No.</th><th>Invoice Date</th><th>Approval</th><th>Note</th><th class="num">Invoice Amt</th><th class="num">Loaded Amt</th>${canEdit ? '<th>Actions</th>' : ''}</tr></thead>
        <tbody>
          ${filtered.map(e => {
            const appr = e.r.ld.approvedBy;
            const me = (CUR_USER && CUR_USER.email) || '';
            const isAdm = CUR_USER && CUR_USER.role === 'admin';
            const canApprove = !appr && (isAdm || (SEC.perms && SEC.perms.checkerApprove && (!e.r.ld.by || e.r.ld.by.toLowerCase() !== me.toLowerCase())));
            return `<tr class="is-loaded">
            <td><b>${fd(e.r.ld.dt)}</b></td>
            <td><span class="pill ld">${esc(e.r.ld.batch || 'Loaded')}</span></td>
            <td><a class="v-link" data-v="${esc(e.v)}" onclick="openVendor360(this.dataset.v)">${esc(e.v)}</a></td>
            <td><span class="pill site">${esc(e.site)}</span></td>
            <td><b>${esc(val(e.r, 4))}</b></td>
            <td style="white-space:nowrap">${esc(fd(val(e.r, 6)) || '—')}</td>
            <td>${appr ? `<span class="pill ok" title="Approved on ${esc(fd(e.r.ld.approvedAt))}">✓ ${esc(appr.split('@')[0])}</span>` : `<span class="pill amb" title="Loaded by ${esc(e.r.ld.by || 'user')}">Pending</span>`}</td>
            <td style="color:var(--mut);font-size:12px">${esc(e.r.ld.note || '-')}</td>
            <td class="num">${inr(e.amt)}</td>
            <td class="num"><b>${inr(+e.r.ld.amt || e.amt)}</b></td>
            ${canEdit ? `<td><div class="act">${canApprove ? `<button class="btn xs inf" onclick="approveLoaded(${e.i})" title="Checker Approve">✓ Approve</button>` : ''}<button class="btn xs" onclick="editLoadedModal(${e.i})" title="Edit Loaded Details">${IC.edit} Edit</button><button class="btn xs ok" onclick="settleLoadedWithUtr(${e.i})" title="Mark Paid + UTR">${IC.check} Paid + UTR</button></div></td>` : ''}
          </tr>`;
          }).join('')}
          <tr class="tot"><td colspan="8">Total Loaded for Payment</td><td class="num">${inr(sum(filtered))}</td><td class="num">${inr(totLd)}</td>${canEdit ? '<td></td>' : ''}</tr>
        </tbody>
      </table>
    </div>
  </div>`;
}

function expLoaded() {
  const R = enr().filter(e => e.r.ld && e.r.ld.on);
  if (!R.length) { toast('No loaded invoices'); return; }
  const hdr = ['Loaded Date', 'Batch', 'Vendor Name', 'Site', 'Invoice No.', 'Invoice Date', 'Overdue Days', 'Invoice Amt', 'Loaded Amt', 'Approved By', 'Note'];
  const rows = [hdr];
  const overdueRows = [];
  R.forEach((e, idx) => {
    if (e.od > 0) overdueRows.push(idx + 1);
    rows.push([
      fd(e.r.ld.dt),
      e.r.ld.batch || '',
      e.v,
      e.site,
      val(e.r, 4),
      fd(val(e.r, 6)),
      e.od > -9000 ? e.od : '',
      Math.round(e.amt),
      Math.round(+e.r.ld.amt || e.amt),
      e.r.ld.approvedBy || 'Pending',
      e.r.ld.note || ''
    ]);
  });
  wbkStyled([['Loaded Payment Queue', rows, {
    amtCols: [7, 8],
    dateCols: [0, 5],
    siteCol: 3,
    overdueRows
  }]], `Loaded_Bank_Queue_${TODAY}.xlsx`);
}

// 9. Render 'UTR Register' Tab + Manual Add/Edit UTR
function rUtr() {
  const el = $('#t-utr');
  const isAdm = CUR_USER && CUR_USER.role === 'admin';
  const totAmt = S.utr.reduce((s, u) => s + (+u.amt || 0), 0);
  const neftAmt = S.utr.filter(u => /NEFT/i.test(u.mode)).reduce((s, u) => s + (+u.amt || 0), 0);
  const iftAmt = S.utr.filter(u => /IFT/i.test(u.mode)).reduce((s, u) => s + (+u.amt || 0), 0);
  const unlinked = S.utr.filter(u => !u.ref).length;

  el.innerHTML = `
  <div class="kpis">
    ${k('Total Bank UTR Paid', inr(totAmt), S.utr.length + ' processed transactions', 'pri', IC.done)}
    ${k('NEFT Transfers', inr(neftAmt), pct(neftAmt, totAmt) + ' of bank payout', '', IC.wallet)}
    ${k('IFT Transfers', inr(iftAmt), pct(iftAmt, totAmt) + ' of bank payout', 'pur', IC.trend)}
    ${k('Pending Invoice Ref', unlinked, 'UTR entries without invoice ref', 'amb', IC.alert)}
  </div>
  <div class="card">
    <div class="row-between">
      <div>
        <h3>🏦 Processed Payment UTR Register</h3>
        <p class="note" style="margin:0">Upload your bank <b>Processed Payment UTR</b> Excel (auto-parses NEFT/IFT, UTR No., Vendor &amp; all date sheets). Linked automatically to Vendor 360°.</p>
      </div>
      <div class="row" style="margin:0">
        ${isAdm ? `<label class="btn sm pri">${IC.upload} Upload UTR Sheet<input type="file" accept=".xlsx,.xls,.csv" hidden onchange="upUtr(event)"></label>` : ''}
        ${isAdm ? `<button class="btn sm" onclick="editUtrModal(-1)">${IC.plus} Add UTR</button>` : ''}
        <button class="btn sm inf" onclick="expUtr()">${IC.dl} Export UTR Excel</button>
      </div>
    </div>
    <div class="row" style="margin-top:12px">
      <div class="search-wrap" style="min-width:260px;flex:1;max-width:440px">${IC.search}<input type="search" placeholder="Search vendor, UTR no., invoice ref, description..." value="${esc(UQ)}" oninput="UQ=this.value;utrTab()"></div>
    </div>
    <div id="utrTbl"></div>
  </div>`;
  utrTab();
}

function utrList() {
  const q = nk(UQ);
  return S.utr.map((u, i) => ({ u, i })).filter(({ u }) => !q || nk(`${u.dt} ${u.mode} ${u.utr} ${u.v} ${u.desc} ${u.ref} ${u.amt}`).includes(q));
}

function utrTab() {
  const el = $('#utrTbl'); if (!el) return;
  const L = utrList(), isAdm = CUR_USER && CUR_USER.role === 'admin';
  const tot = L.reduce((s, x) => s + (+x.u.amt || 0), 0);
  el.innerHTML = L.length ? `<div class="tw" style="max-height:64vh"><table>
    <thead><tr><th>Date</th><th>Mode</th><th>UTR Reference</th><th>Vendor Name (360°)</th><th>Bank Description</th><th>Against Ref. Invoice / Adv</th><th class="num">Amount</th>${isAdm ? '<th>Actions</th>' : ''}</tr></thead>
    <tbody>
      ${L.slice(0, 500).map(({ u, i }) => `<tr>
        <td style="white-space:nowrap"><b>${fd(u.dt)}</b></td>
        <td><span class="pill ${u.mode === 'IFT' ? 'pur' : 'ok'}">${esc(u.mode)}</span></td>
        <td><span class="utr-code">${esc(u.utr)}<button type="button" class="utr-copy" onclick="copyUtr('${esc(u.utr)}')" title="Copy UTR">Copy</button></span></td>
        <td><a class="v-link" data-v="${esc(u.v)}" onclick="openVendor360(this.dataset.v,'utr')">${esc(u.v || '-')}</a></td>
        <td style="max-width:240px;color:var(--mut);font-size:11.8px">${esc(u.desc)}</td>
        <td>${u.ref ? `<span class="pill site">${esc(u.ref)}</span>` : '<span class="note">Not tagged</span>'}</td>
        <td class="num"><b>${inr(u.amt)}</b></td>
        ${isAdm ? `<td><div class="act"><button class="btn xs" onclick="editUtrModal(${i})">${IC.edit}</button><button class="btn xs bad" onclick="delUtr(${i})">${IC.trash}</button></div></td>` : ''}
      </tr>`).join('')}
      <tr class="tot"><td colspan="6">Total (${L.length} UTRs)</td><td class="num">${inr(tot)}</td>${isAdm ? '<td></td>' : ''}</tr>
    </tbody>
  </table></div>${L.length > 500 ? `<p class="note" style="margin-top:8px">Showing first 500 of ${L.length} entries. Use search or column filters to narrow down.</p>` : ''}` : '<p class="note" style="text-align:center;padding:24px">No UTR records yet. Click <b>Upload UTR Sheet</b> to import your Processed Payment UTR file.</p>';
  if (typeof xlEnhanceTables === 'function') xlEnhanceTables();
}

function editUtrModal(idx) {
  const isNew = idx < 0;
  const u = isNew ? { dt: TODAY, mode: 'NEFT', utr: '', desc: '', amt: '', v: '', ref: '' } : S.utr[idx];
  modal(`
    <h3>${isNew ? '+ Add Manual UTR Record' : 'Edit UTR Record'}</h3>
    <div class="fg">
      <label>Payment Date<input id="uDt" type="date" value="${esc(u.dt || TODAY)}"></label>
      <label>Mode<select id="uMode"><option ${u.mode === 'NEFT' ? 'selected' : ''}>NEFT</option><option ${u.mode === 'IFT' ? 'selected' : ''}>IFT</option><option ${u.mode === 'RTGS' ? 'selected' : ''}>RTGS</option><option ${u.mode === 'IMPS' ? 'selected' : ''}>IMPS</option></select></label>
      <label>UTR Number<input id="uNo" type="text" value="${esc(u.utr)}" placeholder="CMS... / FCM-..."></label>
      <label>Amount (₹)<input id="uAmt" type="number" step="any" value="${esc(u.amt)}"></label>
      <label>Vendor Name<input id="uVend" type="text" value="${esc(u.v)}" placeholder="Exact Vendor Name"></label>
      <label>Against Ref. Invoice No / Advance<input id="uRef" type="text" value="${esc(u.ref)}" placeholder="e.g. INV-1024 or Advance"></label>
      <label style="grid-column:1/-1">Bank Description<input id="uDesc" type="text" value="${esc(u.desc)}" placeholder="NEFT-VENDOR-UTR"></label>
    </div>
    <div class="row" style="justify-content:flex-end;margin:0">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn pri" onclick="saveUtr(${idx})">${IC.check} Save UTR</button>
    </div>
  `, false);
}

function saveUtr(idx) {
  const dt = $('#uDt').value || TODAY, mode = $('#uMode').value, utr = $('#uNo').value.trim().toUpperCase(), amt = +$('#uAmt').value || 0, v = $('#uVend').value.trim(), ref = $('#uRef').value.trim(), desc = $('#uDesc').value.trim() || `${mode}-${v}-${utr}`;
  if (!utr || !amt) { toast('Enter UTR number & amount'); return; }
  const obj = { id: utr + '|' + Math.round(amt) + '|' + dt, dt, mode, utr, desc, amt, v, ref, sheet: idx < 0 ? 'Manual' : (S.utr[idx].sheet || 'Manual') };
  if (idx < 0) S.utr.unshift(obj); else S.utr[idx] = obj;
  LS.s('utr', S.utr); closeModal();
  addLog(idx < 0 ? 'Added UTR' : 'Edited UTR', `${v} · ${utr} · ${inr(amt)}`);
  toast('UTR record saved'); render();
}

async function delUtr(idx) {
  const u = S.utr[idx];
  if (await ask(`Delete UTR record?\n${u.v} · ${u.utr} · ${inr(u.amt)}`)) {
    S.utr.splice(idx, 1); LS.s('utr', S.utr);
    addLog('Deleted UTR', `${u.v} · ${u.utr}`); toast('UTR deleted'); render();
  }
}

function expUtr() {
  const L = utrList(); if (!L.length) { toast('No UTR records to download'); return; }
  wbk([['Processed Payment UTR', [['Date', 'Mode', 'UTR Reference', 'Vendor Name', 'Amount', 'Against Ref. Invoice No / Advance', 'Bank Description', 'Source Sheet'], ...L.map(({ u }) => [fd(u.dt), u.mode, u.utr, u.v, u.amt, u.ref, u.desc, u.sheet || ''])]]], `Processed_Payment_UTR_${TODAY}.xlsx`);
}

// 10. Hook into Badges, Render, Dashboard KPIs, Payment Plan, and Vendor 360°
const _finOrigBadges = updateBadges;
updateBadges = function () {
  _finOrigBadges();
  const cL = $('#cnt-load'); if (cL) cL.textContent = S.inv.filter(r => r.ld && r.ld.on).length;
  const cU = $('#cnt-utr'); if (cU) cU.textContent = S.utr.length;
};

const _finOrigRender2 = render;
render = function () {
  injectFinTabs();
  if (T === 'load') {
    destroyCharts(CH); destroyCharts(PLCH); updateBadges(); updateHeroStats(); rLoad(); applyRBAC(); xlEnhanceTables();
    return;
  }
  if (T === 'utr') {
    destroyCharts(CH); destroyCharts(PLCH); updateBadges(); updateHeroStats(); rUtr(); applyRBAC(); xlEnhanceTables();
    return;
  }
  _finOrigRender2();
  // Inject Loaded Queue & UTR KPIs on Dashboard
  if (T === 'dash') {
    const kGrid = $('#t-dash .kpis');
    if (kGrid && !$('#kpiLoadedCard')) {
      const ldList = enr().filter(e => e.r.ld && e.r.ld.on);
      const ldAmt = ldList.reduce((s, e) => s + (+e.r.ld.amt || e.amt), 0);
      const utrTot = S.utr.reduce((s, u) => s + (+u.amt || 0), 0);
      kGrid.insertAdjacentHTML('beforeend',
        `<div id="kpiLoadedCard" class="kpi amb click" onclick="go('load')" title="Click to open Loaded Bank Queue"><div class="kpi-body"><span>Loaded for Payment</span><b>${inr(ldAmt)}</b><small>${ldList.length} invoices in bank queue</small></div><div class="kpi-ic">${IC.clock}</div></div>` +
        `<div id="kpiUtrCard" class="kpi pri click" onclick="go('utr')" title="Click to open UTR Bank Register"><div class="kpi-body"><span>Bank UTR Tracked</span><b>${inr(utrTot)}</b><small>${S.utr.length} verified UTR proofs</small></div><div class="kpi-ic">${IC.done}</div></div>`
      );
    }
  }
};

// Enhance Payment Plan rows + Bulk Bar with Loaded badges & quick 'Load' button
const _finOrigPRes2 = pRes;
pRes = function () {
  _finOrigPRes2();
  const tbl = $('#t-plan table[data-xltid$="_tbl_1"]') || $$('#t-plan table')[1];
  if (!tbl) return;
  const canEdit = (CUR_USER && CUR_USER.role === 'admin') || SEC.perms.staffEdit;
  [...tbl.querySelectorAll('tbody tr')].forEach(tr => {
    const chk = tr.querySelector('.row-chk'); if (!chk) return;
    const m = chk.getAttribute('onchange')?.match(/togSel\((\d+)/); if (!m) return;
    const idx = +m[1], r = S.inv[idx]; if (!r) return;
    const isLd = r.ld && r.ld.on;
    if (isLd) {
      tr.classList.add('is-loaded');
      const vCell = tr.children[3];
      if (vCell && !vCell.querySelector('.pill.ld')) vCell.insertAdjacentHTML('beforeend', ` <span class="pill ld" title="${esc(r.ld.batch || 'Loaded')}">⏳ Loaded</span>`);
    }
    const act = tr.querySelector('.act');
    if (act && canEdit && !act.querySelector('.btn-ld')) {
      act.insertAdjacentHTML('afterbegin', `<button class="btn xs btn-ld" style="${isLd ? 'background:#fef3c7;color:#92400e;border-color:#f59e0b' : ''}" onclick="editLoadedModal(${idx})" title="${isLd ? 'Edit Loaded Status' : 'Mark Loaded for Bank'}">${isLd ? '⏳ Loaded' : '⏳ Load'}</button>`);
    }
  });
};

const _finOrigBulkBar = renderBulkBar;
renderBulkBar = function () {
  _finOrigBulkBar();
  const bar = $('#bulkSlot .bulk-bar .row');
  const canEdit = (CUR_USER && CUR_USER.role === 'admin') || SEC.perms.staffEdit;
  if (bar && canEdit && !bar.querySelector('.btn-blk-ld')) {
    bar.insertAdjacentHTML('afterbegin', `<button class="btn sm btn-blk-ld" style="background:#f59e0b;color:#10281c;border-color:#f59e0b" onclick="bulkMarkLoaded()">⏳ Mark Loaded for Bank</button>`);
  }
};

// Enhance Vendor 360° Pop-up with 4th Tab: 'UTR / Bank Proofs' + Loaded status badges
const _finOrigV360 = openVendor360;
openVendor360 = function (vName, tab = 'open') {
  _finOrigV360(vName, tab === 'utr' ? 'open' : tab);
  const utrs = findVendorUtrs(vName);
  const utrTot = utrs.reduce((s, u) => s + (+u.amt || 0), 0);
  const ptabs = $('#dc .ptabs');
  if (ptabs && !ptabs.querySelector('[data-utrtab]')) {
    const b = document.createElement('button');
    b.dataset.utrtab = '1';
    b.textContent = `UTR / Bank Proofs (${utrs.length}) · ${inrS(utrTot)}`;
    b.onclick = () => switchVendorTab('utr');
    ptabs.appendChild(b);
  }
  if (tab === 'utr') switchVendorTab('utr');
};

const _finOrigSwTab = switchVendorTab;
switchVendorTab = function (tab) {
  if (tab === 'utr') {
    CUR_POP_TAB = 'utr';
    $$('.ptabs button').forEach(b => b.classList.toggle('on', b.dataset.utrtab === '1'));
    renderVendorTabBody(CUR_POP_VENDOR, 'utr');
  } else {
    _finOrigSwTab(tab);
  }
};

const _finOrigVTabBody = renderVendorTabBody;
renderVendorTabBody = function (vName, tab) {
  if (tab === 'utr') {
    const el = $('#vpTabBody'); if (!el) return;
    const utrs = findVendorUtrs(vName);
    const tot = utrs.reduce((s, u) => s + (+u.amt || 0), 0);
    el.innerHTML = utrs.length ? `<div class="tw" style="max-height:36vh"><table>
      <thead><tr><th>Paid Date</th><th>Mode</th><th>UTR Reference</th><th>Bank Description</th><th>Ref. Invoice / Adv</th><th class="num">Amount</th></tr></thead>
      <tbody>${utrs.map(u => `<tr>
        <td><b>${fd(u.dt)}</b></td>
        <td><span class="pill ${u.mode === 'IFT' ? 'pur' : 'ok'}">${esc(u.mode)}</span></td>
        <td><span class="utr-code">${esc(u.utr)}<button type="button" class="utr-copy" onclick="copyUtr('${esc(u.utr)}')">Copy</button></span></td>
        <td style="max-width:240px;color:var(--mut);font-size:11.8px">${esc(u.desc)}</td>
        <td>${u.ref ? `<span class="pill site">${esc(u.ref)}</span>` : '<span class="note">-</span>'}</td>
        <td class="num" style="color:var(--ok)"><b>${inr(u.amt)}</b></td>
      </tr>`).join('')}
      <tr class="tot"><td colspan="5">Total Bank UTR Payouts</td><td class="num">${inr(tot)}</td></tr>
      </tbody></table></div>` : '<p class="note" style="text-align:center;padding:18px">No UTR / Bank records matched for this vendor yet. Upload your UTR sheet in the <b>UTR</b> tab.</p>';
    return;
  }
  _finOrigVTabBody(vName, tab);
  if (tab === 'open') {
    const R = enr().filter(e => nk(e.v) === nk(vName)).sort((a, b) => b.od - a.od);
    $$('#vpTabBody tbody tr').forEach((tr, idx) => {
      const e = R[idx];
      if (e && e.r.ld && e.r.ld.on && tr.children[0]) {
        tr.classList.add('is-loaded');
        tr.children[0].insertAdjacentHTML('beforeend', ` <span class="pill ld">⏳ Loaded</span>`);
      }
    });
  }
};
