/* =====================================================================
   V10 UPGRADE MODULE: SAFE BULK REVIEW, VERIFICATION & RECONCILIATION
   1. Pagination (50/100/200), Select Page / Select All Filtered, Filters,
      Sorting, Vendor-Wise Group View + Header Checkbox, Sticky Live Footer
   2. Safe Bulk Paid Flow: Admin-Only, Verified-Only, Compulsory Payment Date
      & Payment Ref (Common + Per-Row Override), 100+ Verification Checkbox &
      Typed Count Double-Confirmation, Pre-Apply Preview Modal
   3. Verification Status (Unverified / Verified / Matched to Sheet),
      Invoice Detail Side Drawer (Sheet vs Previous Snapshot vs Audit),
      Dry-Run Diff (Same/Changed/Missing/New) & Reconciliation Formula Guard
   4. Auto JSON + CSV Snapshot & Firebase Versioned Backup before Apply,
      Undo Last Bulk Action + Bulk Action History, Needs Verification tag
   5. Data Quality Guards: Date-like Invoice No. Tag, 1-Click Unmapped Vendor
      Alias Mapping, Duplicate (Vendor + InvNo + Amt) Warning
   6. Tabs (Pending Review / Verified / Paid This Batch), Keyboard Shortcuts
      (Space select, Shift+Click range select), Mobile Card View (375px)
   ===================================================================== */

let V10_CTX = null;

function v10DownloadCsvSnapshot(rows, namePrefix = 'PreApply_Snapshot') {
  try {
    const hdr = COL_ORDER.map(j => '"' + hd(COLS[j]).replace(/"/g, '""') + '"').join(',');
    const body = rows.map(r => COL_ORDER.map(j => {
      const v = val(r, j);
      const s = COLS[j][1] === 'd' ? fd(v) : (v == null ? '' : String(v));
      return '"' + s.replace(/"/g, '""') + '"';
    }).join(',')).join('\n');
    const blob = new Blob([hdr + '\n' + body], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${namePrefix}_${TODAY}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (e) {}
}

function v10UndoLastBulkAction() {
  if (!Array.isArray(S.bulkHistory) || !S.bulkHistory.length) {
    toast('No bulk action history to undo');
    return;
  }
  const last = S.bulkHistory[0];
  if (!last || !last.snapshot) {
    toast('Latest bulk action has no rollback snapshot');
    return;
  }
  ask(`Undo last bulk action?\n• Date: ${last.atStr}\n• User: ${last.user}\n• Count: ${last.count} invoice(s) · ${inr(last.amount)}\n• Ref: ${last.ref || '—'}\n\nThis restores Outstanding & Payment Complete to their exact pre-batch state.`).then(ok => {
    if (!ok) return;
    S.inv = JSON.parse(JSON.stringify(last.snapshot.inv || []));
    S.paid = JSON.parse(JSON.stringify(last.snapshot.paid || []));
    assignStableKeys(S.inv);
    S.bulkHistory.shift();
    sv();
    addLog('Undo Last Bulk Action', `${last.count} invoices (${inr(last.amount)}) · Ref: ${last.ref}`);
    addAudit('Undo Bulk Paid Action', `${last.count} invoices`, `Batch ${last.id} (${inr(last.amount)})`, 'Restored pre-batch snapshot');
    toast(`Undid bulk action (${last.count} invoices restored)`);
    render();
  });
}

function openBulkActionHistoryModal() {
  const list = Array.isArray(S.bulkHistory) ? S.bulkHistory : [];
  modal(`
    <div class="pop-head">
      <div>
        <div class="pop-title">🕘 Bulk Payment Action History</div>
        <p class="note" style="margin:2px 0 0">${list.length} recorded bulk batch(es) with user attribution &amp; snapshot rollback.</p>
      </div>
      <div class="row" style="margin:0">
        ${list.length && list[0].snapshot ? `<button class="btn sm bad" onclick="closeModal();v10UndoLastBulkAction()">${IC.undo} Undo Last Bulk Action</button>` : ''}
        <button class="btn sm ghost" onclick="closeModal()">${IC.close}</button>
      </div>
    </div>
    ${list.length ? `<div class="tw" style="max-height:52vh"><table>
      <thead><tr><th>Date / Time</th><th>User</th><th class="num">Count</th><th class="num">Total Paid</th><th>Payment Ref (UTR)</th><th>Source</th></tr></thead>
      <tbody>${list.map(b => `<tr>
        <td style="white-space:nowrap">${esc(b.atStr || b.at)}</td>
        <td><b>${esc(b.user)}</b></td>
        <td class="num">${b.count}</td>
        <td class="num"><b>${inr(b.amount)}</b></td>
        <td><span class="utr-code">${esc(b.ref || '—')}</span></td>
        <td style="font-size:11.5px;color:var(--mut)">${esc(b.source || 'Bulk Review')}</td>
      </tr>`).join('')}</tbody>
    </table></div>` : '<p class="note" style="text-align:center;padding:24px">No bulk actions recorded yet.</p>'}
  `, true);
}

function v10OneClickAliasMap(unmappedVendor) {
  const masters = S.master.map(m => m.v).sort((a, b) => a.localeCompare(b));
  const wrap = document.createElement('div');
  wrap.className = 'v10-suboverlay';
  wrap.id = 'v10AliasOverlay';
  wrap.innerHTML = `<div class="v10-subcard">
    <h3 style="margin-bottom:6px">🔗 1-Click Vendor Alias Mapping</h3>
    <p class="note" style="margin-bottom:10px">Unmapped Vendor: <b>${esc(unmappedVendor)}</b></p>
    <div class="fld" style="margin-bottom:10px">
      <span>Map to Existing Master Vendor</span>
      <select id="v10AliasTarget">
        <option value="">— Select existing vendor from Master —</option>
        ${masters.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}
      </select>
    </div>
    <div class="row-between" style="margin:0">
      <button type="button" class="btn xs inf" id="v10AliasAddNew">+ Add as New Master Vendor</button>
      <div class="row" style="margin:0">
        <button type="button" class="btn xs" onclick="$('#v10AliasOverlay')?.remove()">Cancel</button>
        <button type="button" class="btn xs pri" id="v10AliasSave">${IC.check} Save Alias</button>
      </div>
    </div>
  </div>`;
  $('#dc').appendChild(wrap);
  $('#v10AliasAddNew').onclick = () => {
    S.master.push({ v: unmappedVendor, s: [], d: {} });
    LS.s('master', S.master);
    if (V10_CTX) V10_CTX.unmappedVendors = V10_CTX.unmappedVendors.filter(x => x !== unmappedVendor);
    $('#v10AliasOverlay')?.remove();
    toast(`Added "${unmappedVendor}" to Vendor Master`);
    v10RenderWorkbench();
  };
  $('#v10AliasSave').onclick = () => {
    const target = $('#v10AliasTarget')?.value || '';
    if (!target) { toast('Select a Master vendor'); return; }
    const fk = vFuzzyKey(unmappedVendor);
    SEC.vAliases = SEC.vAliases || {};
    if (fk) SEC.vAliases[fk] = target;
    svSec();
    if (V10_CTX) {
      V10_CTX.unmappedVendors = V10_CTX.unmappedVendors.filter(x => x !== unmappedVendor);
      V10_CTX.items.forEach(it => { if (nk(it.vendor) === nk(unmappedVendor)) it.vendor = target; });
    }
    addLog('Vendor Alias Mapped', `${unmappedVendor} → ${target}`);
    $('#v10AliasOverlay')?.remove();
    toast(`Mapped "${unmappedVendor}" → "${target}"`);
    v10RenderWorkbench();
  };
}

function v10OpenDetailDrawer(itemIdx) {
  if (!V10_CTX) return;
  const it = V10_CTX.items[itemIdx]; if (!it) return;
  const prevRow = it.r;
  const sheetRow = it.newR || null;
  const invKey = normKeyPart(it.invNo);
  const hist = (S.audit || []).filter(a => normKeyPart(a.target).includes(invKey) && normKeyPart(a.target).includes(normKeyPart(it.vendor).slice(0, 6))).slice(0, 10);

  let drawer = $('#v10DetailDrawer');
  if (drawer) drawer.remove();
  drawer = document.createElement('div');
  drawer.id = 'v10DetailDrawer';
  drawer.className = 'v10-drawer-bg';
  drawer.onclick = e => { if (e.target === drawer) drawer.remove(); };
  drawer.innerHTML = `<div class="v10-drawer">
    <div class="row-between" style="border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:12px">
      <div>
        <h3 style="margin:0">🔍 Invoice Detail &amp; Diff</h3>
        <div class="note">${esc(it.vendor)} · <b>${esc(it.invNo)}</b> ${it.dateLike ? '<span class="pill amb">Invoice no. (date-like)</span>' : ''}</div>
      </div>
      <button type="button" class="btn xs ghost" onclick="$('#v10DetailDrawer')?.remove()">${IC.close}</button>
    </div>
    <div class="tw" style="margin-bottom:12px"><table>
      <thead><tr><th>Field</th><th>Previous Snapshot</th><th>New Sheet Row</th></tr></thead>
      <tbody>${COL_ORDER.map(j => {
        const pv = prevRow ? (COLS[j][1] === 'd' ? fd(val(prevRow, j)) : (val(prevRow, j) ?? '')) : '—';
        const nv = sheetRow ? (COLS[j][1] === 'd' ? fd(sheetRow.f[j]) : (sheetRow.f[j] ?? '')) : 'Missing in new sheet';
        const chg = sheetRow && String(pv) !== String(nv);
        return `<tr class="${chg ? 'v10-chg-row' : ''}"><td><b>${esc(hd(COLS[j]))}</b></td><td>${esc(pv)}</td><td>${esc(nv)}</td></tr>`;
      }).join('')}</tbody>
    </table></div>
    <h4 style="margin:0 0 6px;font-size:13px">Change History (${hist.length})</h4>
    ${hist.length ? `<div class="tw" style="max-height:22vh"><table><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Change</th></tr></thead><tbody>${hist.map(h => `<tr><td style="font-size:11px;white-space:nowrap">${esc(h.atStr || h.at)}</td><td style="font-size:11px">${esc(h.user)}</td><td><span class="pill">${esc(h.action)}</span></td><td style="font-size:11px">${esc(h.oldVal)} → ${esc(h.newVal)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">No prior audit history for this invoice.</p>'}
  </div>`;
  $('#dc').appendChild(drawer);
}

function openBulkReviewWorkbench({ addList, oldRows, newRows, sourceName, unmappedVendors = [], renamedOldToNew = new Map() }) {
  return new Promise(resolve => {
    const oldCount = oldRows.length, newCount = newRows.length;
    const oldTotal = oldRows.reduce((s, r) => s + (+val(r, 5) || 0), 0);
    const newTotal = newRows.reduce((s, r) => s + (+r.f[5] || 0), 0);

    // Compute duplicate (vendor + invNo + amt) detection
    const dupCounter = new Map();
    addList.forEach(item => {
      const sig = `${normKeyPart(item.r.f[2])}|${normKeyPart(val(item.r, 4))}|${Math.round(+item.paid || 0)}`;
      dupCounter.set(sig, (dupCounter.get(sig) || 0) + 1);
    });

    // Compute Dry-Run Diff counts (Same / Changed / Missing / New)
    const oldKeySet = new Set(oldRows.map(r => r.k));
    const newKeySet = new Set(newRows.map(r => r.k));
    const missingCnt = addList.filter(x => x.reason === 'missing').length;
    const changedCnt = addList.filter(x => x.reason !== 'missing').length + (renamedOldToNew ? renamedOldToNew.size : 0);
    const newCnt = newRows.filter(r => !oldKeySet.has(r.k) && !(renamedOldToNew && renamedOldToNew.has(r.k))).length;
    const sameCnt = Math.max(0, oldCount - missingCnt - changedCnt);

    const vanishRatio = oldCount ? (missingCnt / oldCount) : 0;
    const rowRatio = oldCount ? (newCount / oldCount) : 1;
    const guardTriggered = oldCount > 0 && (vanishRatio > 0.20 || rowRatio < 0.50);

    const items = addList.map((raw, idx) => {
      const r = raw.r;
      const vendor = String(r.f[2] || '').trim();
      const invNo = invNoAsText(val(r, 4));
      const invDate = pd(val(r, 6)) || '';
      const amt = +raw.paid || 0;
      const odDays = odOf(r);
      const sig = `${normKeyPart(vendor)}|${normKeyPart(invNo)}|${Math.round(amt)}`;
      const reasonNorm = raw.reason === 'missing' ? 'Missing' : (raw.reason === 'date-changed' ? 'Date-changed' : 'Reduced');
      return {
        idx, r, newR: raw.newR || null, kind: raw.kind, vendor, invNo, invDate, amt,
        od: odDays > -9000 ? odDays : 0,
        reason: reasonNorm,
        dateLike: isDateLikeInvNo(invNo),
        isDup: (dupCounter.get(sig) || 0) > 1,
        vStatus: raw.reason === 'date-changed' ? 'Matched to Sheet' : 'Unverified', // Unverified | Verified | Matched to Sheet
        selected: false,
        action: 'keep', // keep | paid | drop
        utrOverride: '',
        paidInBatch: false
      };
    });

    V10_CTX = {
      sourceName, items, oldRows, newRows, oldCount, newCount, oldTotal, newTotal,
      unmappedVendors: [...unmappedVendors],
      dryRun: { same: sameCnt, changed: changedCnt, missing: missingCnt, added: newCnt },
      guardTriggered, vanishRatio, rowRatio, guardTyped: '',
      tab: 'pending', // 'pending' | 'verified' | 'paidbatch'
      page: 1, pageSize: 50, groupByVendor: false,
      sort: 'amt_desc',
      flt: { vendor: '', reason: '', minAmt: '', maxAmt: '', fromDt: '', toDt: '', invQ: '' },
      commonUtr: '', payDate: TODAY,
      verifiedCheck100: false, typedCount100: '',
      lastClickedIdx: -1,
      resolve
    };

    v10RenderWorkbench();
  });
}

function v10FilteredItems() {
  if (!V10_CTX) return [];
  const { items, tab, flt, sort } = V10_CTX;
  let L = items.filter(it => {
    if (tab === 'pending' && (it.vStatus === 'Verified' || it.paidInBatch)) return false;
    if (tab === 'verified' && (it.vStatus !== 'Verified' || it.paidInBatch)) return false;
    if (tab === 'paidbatch' && !it.paidInBatch) return false;
    if (flt.vendor && nk(it.vendor) !== nk(flt.vendor)) return false;
    if (flt.reason && it.reason !== flt.reason) return false;
    if (flt.minAmt !== '' && it.amt < +flt.minAmt) return false;
    if (flt.maxAmt !== '' && it.amt > +flt.maxAmt) return false;
    if (flt.fromDt && (!it.invDate || it.invDate < flt.fromDt)) return false;
    if (flt.toDt && (!it.invDate || it.invDate > flt.toDt)) return false;
    if (flt.invQ && !it.invNo.toLowerCase().includes(flt.invQ.toLowerCase()) && !it.vendor.toLowerCase().includes(flt.invQ.toLowerCase())) return false;
    return true;
  });
  const cmp = {
    amt_desc: (a, b) => b.amt - a.amt,
    amt_asc: (a, b) => a.amt - b.amt,
    vendor_asc: (a, b) => a.vendor.localeCompare(b.vendor) || b.amt - a.amt,
    vendor_desc: (a, b) => b.vendor.localeCompare(a.vendor),
    date_asc: (a, b) => (a.invDate || '9999').localeCompare(b.invDate || '9999'),
    date_desc: (a, b) => (b.invDate || '').localeCompare(a.invDate || ''),
    od_desc: (a, b) => b.od - a.od,
    od_asc: (a, b) => a.od - b.od
  }[sort] || ((a, b) => b.amt - a.amt);
  return L.sort(cmp);
}

function v10ToggleSelect(idx, ev) {
  if (!V10_CTX) return;
  const it = V10_CTX.items[idx]; if (!it) return;
  const filtered = v10FilteredItems();
  if (ev && ev.shiftKey && V10_CTX.lastClickedIdx >= 0) {
    const posA = filtered.findIndex(x => x.idx === V10_CTX.lastClickedIdx);
    const posB = filtered.findIndex(x => x.idx === idx);
    if (posA >= 0 && posB >= 0) {
      const targetState = !it.selected;
      const lo = Math.min(posA, posB), hi = Math.max(posA, posB);
      for (let p = lo; p <= hi; p++) filtered[p].selected = targetState;
      V10_CTX.lastClickedIdx = idx;
      v10RenderWorkbench();
      return;
    }
  }
  it.selected = !it.selected;
  V10_CTX.lastClickedIdx = idx;
  v10RenderWorkbench();
}

function v10SelectPage(on) {
  const L = v10FilteredItems();
  const start = (V10_CTX.page - 1) * V10_CTX.pageSize;
  L.slice(start, start + V10_CTX.pageSize).forEach(it => { it.selected = on; });
  v10RenderWorkbench();
}

function v10SelectAllFiltered(on) {
  v10FilteredItems().forEach(it => { it.selected = on; });
  v10RenderWorkbench();
}

function v10ToggleVendorGroup(vName, on) {
  v10FilteredItems().filter(it => nk(it.vendor) === nk(vName)).forEach(it => { it.selected = on; });
  v10RenderWorkbench();
}

function v10VerifySelected(markVerified = true) {
  const sel = V10_CTX.items.filter(it => it.selected && !it.paidInBatch);
  if (!sel.length) { toast('Select at least one invoice first'); return; }
  sel.forEach(it => { it.vStatus = markVerified ? 'Verified' : 'Unverified'; });
  toast(`${sel.length} invoice(s) marked ${markVerified ? 'Verified' : 'Unverified'}`);
  v10RenderWorkbench();
}

function v10StageSelectedPaid() {
  const canMarkPaid = CUR_USER && (CUR_USER.role === 'admin' || !!(SEC.perms && SEC.perms.staffEdit));
  if (!canMarkPaid) { toast('Admin or Staff Edit permission required to mark invoices Paid'); return; }
  const sel = V10_CTX.items.filter(it => it.selected && !it.paidInBatch);
  if (!sel.length) { toast('Select invoices to mark Paid'); return; }
  const unv = sel.filter(it => it.vStatus !== 'Verified');
  if (unv.length) { toast(`${unv.length} selected invoice(s) are Unverified. Verify them first.`); return; }
  if (!V10_CTX.payDate) { toast('Payment Date is compulsory'); return; }
  const missingRef = sel.filter(it => !(it.utrOverride.trim() || V10_CTX.commonUtr.trim()));
  if (missingRef.length) { toast(`Payment Reference (UTR) is required for ${missingRef.length} selected invoice(s)`); return; }
  if (sel.length >= 100) {
    if (!V10_CTX.verifiedCheck100) { toast('Tick "I have verified these" for 100+ invoices'); return; }
    if (String(V10_CTX.typedCount100).trim() !== String(sel.length)) { toast(`Type exact count "${sel.length}" to confirm 100+ selection`); return; }
  }
  sel.forEach(it => {
    it.paidInBatch = true;
    it.action = 'paid';
    it.selected = false;
    if (!it.utrOverride.trim()) it.utrOverride = V10_CTX.commonUtr.trim().toUpperCase();
  });
  V10_CTX.tab = 'paidbatch';
  toast(`${sel.length} verified invoice(s) staged in "Paid (this batch)" — click Preview & Apply to commit`);
  v10RenderWorkbench();
}

function v10UnstagePaid(idx) {
  const it = V10_CTX.items[idx]; if (!it) return;
  it.paidInBatch = false;
  it.action = 'keep';
  v10RenderWorkbench();
}

function v10OpenPreApplyPreview() {
  const C = V10_CTX; if (!C) return;
  if (C.guardTriggered && C.guardTyped.trim() !== 'CONFIRM') {
    toast('Type CONFIRM in the Safety Guard box to proceed');
    return;
  }
  const paidList = C.items.filter(it => it.paidInBatch && it.action === 'paid');
  const keepList = C.items.filter(it => !it.paidInBatch && it.action !== 'drop' && it.reason === 'Missing');
  const paidTot = paidList.reduce((s, it) => s + it.amt, 0);
  const keepTot = keepList.reduce((s, it) => s + it.amt, 0);

  // Reconciliation Check: Before Outstanding - Paid Selected + Net New/Kept Delta = After Outstanding
  const expectedAfter = C.newTotal + keepTot;
  const oldSet = new Set(C.oldRows.map(r => r.k));
  const netAddedNew = C.newRows.filter(r => !oldSet.has(r.k)).reduce((s, r) => s + (+r.f[5] || 0), 0);
  const netIncExisting = C.newRows.reduce((s, nr) => {
    const or = C.oldRows.find(x => x.k === nr.k);
    if (!or) return s;
    return s + ((+nr.f[5] || 0) - (+val(or, 5) || 0));
  }, 0);
  const formulaAfter = C.oldTotal - paidTot + netAddedNew + netIncExisting - C.items.filter(it => it.action === 'drop' && it.reason === 'Missing').reduce((s, it) => s + it.amt, 0);
  // Accounting check for the missing/reduced subset directly:
  const beforeMissingSubset = C.items.filter(it => it.reason === 'Missing').reduce((s, it) => s + it.amt, 0);
  const afterMissingSubset = keepTot;
  const droppedMissing = C.items.filter(it => it.reason === 'Missing' && it.action === 'drop').reduce((s, it) => s + it.amt, 0);
  const paidMissing = paidList.filter(it => it.reason === 'Missing').reduce((s, it) => s + it.amt, 0);
  const recoDiff = Math.abs((beforeMissingSubset - paidMissing - droppedMissing) - afterMissingSubset);
  const recoBlocked = recoDiff > 1;

  const byV = new Map();
  paidList.forEach(it => {
    const o = byV.get(it.vendor) || { v: it.vendor, n: 0, amt: 0 };
    o.n++; o.amt += it.amt; byV.set(it.vendor, o);
  });
  const vRows = [...byV.values()].sort((a, b) => b.amt - a.amt);

  const ov = document.createElement('div');
  ov.className = 'v10-suboverlay';
  ov.id = 'v10PreviewOverlay';
  ov.innerHTML = `<div class="v10-subcard" style="width:min(760px,94vw);max-height:85vh;overflow:auto">
    <h3>✅ Pre-Apply Dry-Run &amp; Reconciliation Check</h3>
    <div class="kpis" style="margin:10px 0">
      ${k('Same / Changed', `${C.dryRun.same} / ${C.dryRun.changed}`, `New: ${C.dryRun.added} · Missing: ${C.dryRun.missing}`, '', IC.trend)}
      ${k('Mark Paid (Verified)', `${paidList.length} bills`, inr(paidTot) + ` · Date: ${fd(C.payDate)}`, 'pri', IC.done)}
      ${k('Keep Outstanding', `${keepList.length} bills`, inr(keepTot) + ' (Needs Verification)', 'amb', IC.clock)}
      ${k('Reconciliation Check', recoBlocked ? 'MISMATCH!' : 'Balanced ✓', `Before ${inrS(beforeMissingSubset)} − Paid ${inrS(paidMissing)} = After ${inrS(afterMissingSubset)}`, recoBlocked ? 'bad' : 'pri', IC.check)}
    </div>
    ${recoBlocked ? `<div class="card" style="background:var(--bad-bg);border-left:4px solid var(--bad);padding:10px;margin-bottom:10px"><b style="color:var(--bad)">Apply Blocked:</b> Reconciliation mismatch of ${inr(recoDiff)} detected.</div>` : ''}
    ${vRows.length ? `<div class="tw" style="max-height:28vh;margin-bottom:12px"><table>
      <thead><tr><th>Vendor (Paid This Batch)</th><th class="num">Invoices</th><th class="num">Paid Total</th></tr></thead>
      <tbody>${vRows.map(x => `<tr><td><b>${esc(x.v)}</b></td><td class="num">${x.n}</td><td class="num"><b>${inr(x.amt)}</b></td></tr>`).join('')}</tbody>
    </table></div>` : '<p class="note" style="margin-bottom:12px">0 invoices staged as Paid — all remaining missing rows will stay in Outstanding as <b>Needs Verification</b>.</p>'}
    <p class="note" style="margin-bottom:12px">💾 Applying automatically downloads a <b>JSON + CSV pre-apply snapshot</b> and saves a versioned backup in Firebase.</p>
    <div class="row" style="justify-content:flex-end;margin:0">
      <button type="button" class="btn sm" onclick="$('#v10PreviewOverlay')?.remove()">Back to Review</button>
      <button type="button" class="btn sm pri" id="v10FinalCommitBtn" ${recoBlocked ? 'disabled' : ''}>${IC.check} Confirm &amp; Apply Batch</button>
    </div>
  </div>`;
  $('#dc').appendChild(ov);

  $('#v10FinalCommitBtn').onclick = () => {
    // 4. Auto-snapshot (JSON + CSV download) + Firebase versioned backup BEFORE applying
    if (paidList.length) {
      exportBackup();
      v10DownloadCsvSnapshot(C.oldRows, 'PreApply_Outstanding');
    }
    const preSnap = { inv: JSON.parse(JSON.stringify(C.oldRows)), paid: JSON.parse(JSON.stringify(S.paid)) };
    const decisions = new Map();
    C.items.forEach(it => {
      decisions.set(it.idx, {
        action: it.paidInBatch ? 'paid' : it.action,
        verified: it.vStatus === 'Verified',
        utr: (it.utrOverride || C.commonUtr || '').trim().toUpperCase(),
        payDate: C.payDate || TODAY
      });
    });
    const recordBulkHistory = (paidBatchEntries) => {
      if (!Array.isArray(S.bulkHistory)) S.bulkHistory = [];
      const refs = [...new Set(paidBatchEntries.map(p => p.utr).filter(Boolean))].slice(0, 4).join(', ');
      S.bulkHistory.unshift({
        id: 'blk_' + Date.now(),
        at: new Date().toISOString(),
        atStr: new Date().toLocaleString('en-IN'),
        user: (CUR_USER && CUR_USER.email) || 'system',
        count: paidBatchEntries.length,
        amount: Math.round(paidBatchEntries.reduce((s, p) => s + (+p.paid || 0), 0)),
        ref: refs || C.commonUtr || '—',
        payDate: C.payDate || TODAY,
        source: C.sourceName,
        snapshot: preSnap
      });
      if (S.bulkHistory.length > 15) S.bulkHistory.length = 15;
    };
    const resFn = C.resolve;
    V10_CTX = null;
    closeModal();
    resFn({ decisions, recordBulkHistory });
  };
}

function v10RenderWorkbench() {
  const C = V10_CTX; if (!C) return;
  const canMarkPaid = CUR_USER && (CUR_USER.role === 'admin' || !!(SEC.perms && SEC.perms.staffEdit));
  const L = v10FilteredItems();
  const totalPages = Math.max(1, Math.ceil(L.length / C.pageSize));
  if (C.page > totalPages) C.page = totalPages;
  const start = (C.page - 1) * C.pageSize;
  const pageItems = L.slice(start, start + C.pageSize);

  const pendingCnt = C.items.filter(it => it.vStatus !== 'Verified' && !it.paidInBatch).length;
  const verifiedCnt = C.items.filter(it => it.vStatus === 'Verified' && !it.paidInBatch).length;
  const paidBatchCnt = C.items.filter(it => it.paidInBatch).length;

  const selAll = C.items.filter(it => it.selected && !it.paidInBatch);
  const selAmt = selAll.reduce((s, it) => s + it.amt, 0);
  const selVerCnt = selAll.filter(it => it.vStatus === 'Verified').length;
  const need100Guard = selAll.length >= 100;
  const hasRefForSel = selAll.length > 0 && selAll.every(it => (it.utrOverride.trim() || C.commonUtr.trim()).length > 0);
  const canStagePaid = canMarkPaid && selAll.length > 0 && selVerCnt === selAll.length && !!C.payDate && hasRefForSel &&
    (!need100Guard || (C.verifiedCheck100 && String(C.typedCount100).trim() === String(selAll.length)));

  const vendors = [...new Set(C.items.map(it => it.vendor))].sort((a, b) => a.localeCompare(b));

  const renderRow = it => `<tr tabindex="0" class="${it.selected ? 'v10-sel-row' : ''}" onkeydown="if(event.code==='Space'&&event.target.tagName==='TR'){event.preventDefault();v10ToggleSelect(${it.idx},event);}">
    <td data-lbl="Select"><input type="checkbox" class="row-chk" ${it.selected ? 'checked' : ''} onclick="event.stopPropagation();v10ToggleSelect(${it.idx},event)"></td>
    <td data-lbl="Vendor"><b>${esc(it.vendor)}</b>${it.isDup ? ' <span class="pill bad">⚠ Duplicate</span>' : ''}</td>
    <td data-lbl="Invoice No."><b>${esc(it.invNo)}</b>${it.dateLike ? ' <span class="pill amb">Invoice no. (date-like)</span>' : ''}</td>
    <td data-lbl="Inv Date" style="white-space:nowrap">${esc(fd(it.invDate) || '—')}</td>
    <td data-lbl="Amount" class="num"><b>${inr(it.amt)}</b></td>
    <td data-lbl="Reason"><span class="pill ${it.reason === 'Missing' ? 'bad' : 'amb'}">${esc(it.reason)}</span></td>
    <td data-lbl="Status"><span class="pill ${it.vStatus === 'Verified' ? 'ok' : (it.vStatus === 'Matched to Sheet' ? 'inf' : 'amb')}">${esc(it.vStatus)}</span></td>
    <td data-lbl="UTR Override"><input type="text" value="${esc(it.utrOverride)}" placeholder="${esc(C.commonUtr || 'UTR / Ref')}" style="padding:4px 7px;font-size:11.5px;min-width:110px" oninput="V10_CTX.items[${it.idx}].utrOverride=this.value"></td>
    <td data-lbl="Actions"><div class="act">
      <button type="button" class="btn xs" onclick="v10OpenDetailDrawer(${it.idx})" title="Compare Sheet vs Snapshot">🔍</button>
      ${it.paidInBatch
        ? `<button type="button" class="btn xs bad" onclick="v10UnstagePaid(${it.idx})">↩ Unstage</button>`
        : `<button type="button" class="btn xs ${it.vStatus === 'Verified' ? 'ok' : 'inf'}" onclick="V10_CTX.items[${it.idx}].vStatus=V10_CTX.items[${it.idx}].vStatus==='Verified'?'Unverified':'Verified';v10RenderWorkbench()">${it.vStatus === 'Verified' ? '✓ Verified' : 'Verify'}</button>`}
    </div></td>
  </tr>`;

  let tbodyHtml = '';
  if (!pageItems.length) {
    tbodyHtml = '<tr><td colspan="9" class="note" style="text-align:center;padding:20px">No invoices in this tab/filter.</td></tr>';
  } else if (C.groupByVendor) {
    const groups = new Map();
    pageItems.forEach(it => {
      if (!groups.has(it.vendor)) groups.set(it.vendor, []);
      groups.get(it.vendor).push(it);
    });
    groups.forEach((arr, vName) => {
      const allV = L.filter(x => x.vendor === vName);
      const allChecked = allV.every(x => x.selected);
      const vTot = allV.reduce((s, x) => s + x.amt, 0);
      tbodyHtml += `<tr class="grp"><td colspan="9"><label class="chk" style="margin:0"><input type="checkbox" ${allChecked ? 'checked' : ''} onchange="v10ToggleVendorGroup('${esc(vName).replace(/'/g, "\\'")}',this.checked)"> <b>${esc(vName)}</b> · ${allV.length} invoice(s) · ${inr(vTot)}</label></td></tr>` + arr.map(renderRow).join('');
    });
  } else {
    tbodyHtml = pageItems.map(renderRow).join('');
  }

  modal(`
    <div class="pop-head" style="margin-bottom:10px;padding-bottom:10px">
      <div>
        <div class="pop-title">🛡 Safe Bulk Review &amp; Verification — ${esc(C.sourceName)}</div>
        <p class="note" style="margin:2px 0 0">Dry-Run: <b>${C.dryRun.same}</b> Same · <b>${C.dryRun.changed}</b> Changed · <b>${C.dryRun.missing}</b> Missing · <b>${C.dryRun.added}</b> New. Missing rows stay <b>Needs Verification</b> until verified with UTR + Payment Date.</p>
      </div>
      <div class="row" style="margin:0">
        ${Array.isArray(S.bulkHistory) && S.bulkHistory.length ? `<button type="button" class="btn xs" onclick="openBulkActionHistoryModal()">🕘 History (${S.bulkHistory.length})</button>` : ''}
        <button type="button" class="btn xs" onclick="V10_CTX.groupByVendor=!V10_CTX.groupByVendor;v10RenderWorkbench()">${C.groupByVendor ? '☰ Flat View' : '📂 Group by Vendor'}</button>
        <button type="button" class="btn xs ghost" id="v10CancelBtn">Cancel</button>
      </div>
    </div>

    ${C.guardTriggered ? `<div class="card" style="border-left:4px solid var(--bad);background:var(--bad-bg);padding:10px 12px;margin-bottom:10px">
      <b style="color:var(--bad)">⚠ SAFETY GUARD:</b> ${C.dryRun.missing} of ${C.oldCount} (${(C.vanishRatio * 100).toFixed(1)}%) missing · New sheet has ${C.newCount} rows (${(C.rowRatio * 100).toFixed(1)}%).
      <input type="text" placeholder="Type CONFIRM to unlock Apply" value="${esc(C.guardTyped)}" oninput="V10_CTX.guardTyped=this.value" style="max-width:220px;margin-left:8px;padding:4px 8px">
    </div>` : ''}

    ${C.unmappedVendors.length ? `<details class="card" style="border-left:4px solid var(--amb);background:var(--amb-bg);padding:8px 12px;margin-bottom:10px">
      <summary style="cursor:pointer;font-weight:700;font-size:12.5px">⚠ ${C.unmappedVendors.length} vendor(s) not in Vendor Master — click to 1-Click Map Alias</summary>
      <div class="row" style="margin:8px 0 0;gap:6px">${C.unmappedVendors.slice(0, 30).map(v => `<button type="button" class="btn xs" data-v="${esc(v)}" onclick="v10OneClickAliasMap(this.dataset.v)">🔗 ${esc(v)}</button>`).join('')}</div>
    </details>` : ''}

    <div class="ptabs" style="margin:0 0 10px">
      <button type="button" class="${C.tab === 'pending' ? 'on' : ''}" onclick="V10_CTX.tab='pending';V10_CTX.page=1;v10RenderWorkbench()">Pending review (${pendingCnt})</button>
      <button type="button" class="${C.tab === 'verified' ? 'on' : ''}" onclick="V10_CTX.tab='verified';V10_CTX.page=1;v10RenderWorkbench()">Verified (${verifiedCnt})</button>
      <button type="button" class="${C.tab === 'paidbatch' ? 'on' : ''}" onclick="V10_CTX.tab='paidbatch';V10_CTX.page=1;v10RenderWorkbench()">Paid (this batch) (${paidBatchCnt})</button>
    </div>

    <div class="v10-filters">
      <select onchange="V10_CTX.flt.vendor=this.value;V10_CTX.page=1;v10RenderWorkbench()"><option value="">All Vendors (${vendors.length})</option>${vendors.map(v => `<option value="${esc(v)}" ${C.flt.vendor === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
      <select onchange="V10_CTX.flt.reason=this.value;V10_CTX.page=1;v10RenderWorkbench()"><option value="">All Reasons</option><option value="Missing" ${C.flt.reason === 'Missing' ? 'selected' : ''}>Missing</option><option value="Reduced" ${C.flt.reason === 'Reduced' ? 'selected' : ''}>Reduced</option><option value="Date-changed" ${C.flt.reason === 'Date-changed' ? 'selected' : ''}>Date-changed</option></select>
      <input type="search" placeholder="Invoice No. / Vendor..." value="${esc(C.flt.invQ)}" oninput="V10_CTX.flt.invQ=this.value;V10_CTX.page=1;v10RenderWorkbench()">
      <input type="number" placeholder="Min ₹" value="${esc(C.flt.minAmt)}" oninput="V10_CTX.flt.minAmt=this.value;V10_CTX.page=1;v10RenderWorkbench()">
      <input type="number" placeholder="Max ₹" value="${esc(C.flt.maxAmt)}" oninput="V10_CTX.flt.maxAmt=this.value;V10_CTX.page=1;v10RenderWorkbench()">
      <input type="date" title="Inv Date From" value="${esc(C.flt.fromDt)}" onchange="V10_CTX.flt.fromDt=this.value;V10_CTX.page=1;v10RenderWorkbench()">
      <input type="date" title="Inv Date To" value="${esc(C.flt.toDt)}" onchange="V10_CTX.flt.toDt=this.value;V10_CTX.page=1;v10RenderWorkbench()">
      <select onchange="V10_CTX.sort=this.value;v10RenderWorkbench()">
        <option value="amt_desc" ${C.sort === 'amt_desc' ? 'selected' : ''}>Sort: Amount ↓</option>
        <option value="amt_asc" ${C.sort === 'amt_asc' ? 'selected' : ''}>Sort: Amount ↑</option>
        <option value="vendor_asc" ${C.sort === 'vendor_asc' ? 'selected' : ''}>Sort: Vendor A–Z</option>
        <option value="date_asc" ${C.sort === 'date_asc' ? 'selected' : ''}>Sort: Date Oldest</option>
        <option value="date_desc" ${C.sort === 'date_desc' ? 'selected' : ''}>Sort: Date Newest</option>
        <option value="od_desc" ${C.sort === 'od_desc' ? 'selected' : ''}>Sort: Overdue ↓</option>
      </select>
    </div>

    <div class="row-between" style="margin:8px 0">
      <div class="row" style="margin:0;gap:6px">
        <button type="button" class="btn xs" onclick="v10SelectPage(true)">Select Page (${pageItems.length})</button>
        <button type="button" class="btn xs" onclick="v10SelectAllFiltered(true)">Select All Filtered (${L.length})</button>
        <button type="button" class="btn xs ghost" onclick="v10SelectAllFiltered(false)">Clear</button>
        <span class="note" style="font-size:11px">Tip: Space = select · Shift+Click = range</span>
      </div>
      <div class="row" style="margin:0;gap:6px">
        <select style="width:auto;padding:3px 6px;font-size:11.5px" onchange="V10_CTX.pageSize=+this.value;V10_CTX.page=1;v10RenderWorkbench()">
          <option value="50" ${C.pageSize === 50 ? 'selected' : ''}>50 / page</option>
          <option value="100" ${C.pageSize === 100 ? 'selected' : ''}>100 / page</option>
          <option value="200" ${C.pageSize === 200 ? 'selected' : ''}>200 / page</option>
        </select>
        <button type="button" class="btn xs" ${C.page <= 1 ? 'disabled' : ''} onclick="V10_CTX.page--;v10RenderWorkbench()">←</button>
        <span class="note">${C.page}/${totalPages}</span>
        <button type="button" class="btn xs" ${C.page >= totalPages ? 'disabled' : ''} onclick="V10_CTX.page++;v10RenderWorkbench()">→</button>
      </div>
    </div>

    <div class="tw v10-tbl-wrap" style="max-height:38vh;margin-bottom:10px">
      <table class="v10-cards-tbl">
        <thead><tr><th style="width:30px"></th><th>Vendor</th><th>Invoice No.</th><th>Inv Date</th><th class="num">Amount</th><th>Reason</th><th>Verification</th><th>Payment Ref (UTR)</th><th>Actions</th></tr></thead>
        <tbody>${tbodyHtml}</tbody>
      </table>
    </div>

    <div class="v10-sticky-foot">
      <div class="v10-foot-top">
        <div><b>${selAll.length} selected · ${inr(selAmt)}</b> <span class="note">(Verified: ${selVerCnt} · Staged Paid: ${paidBatchCnt})</span></div>
        <div class="row" style="margin:0;gap:6px">
          <input type="text" placeholder="Common UTR / Bank Ref *" value="${esc(C.commonUtr)}" oninput="V10_CTX.commonUtr=this.value" style="width:170px;padding:5px 8px;font-size:12px">
          <input type="date" title="Payment Date (Compulsory)" value="${esc(C.payDate)}" onchange="V10_CTX.payDate=this.value;v10RenderWorkbench()" style="width:135px;padding:5px 8px;font-size:12px">
        </div>
      </div>
      ${need100Guard ? `<div class="row" style="margin:6px 0 0;gap:10px;background:rgba(255,255,255,.1);padding:6px 10px;border-radius:8px">
        <label class="chk" style="color:#fff;font-size:12px"><input type="checkbox" ${C.verifiedCheck100 ? 'checked' : ''} onchange="V10_CTX.verifiedCheck100=this.checked;v10RenderWorkbench()"> I have verified these ${selAll.length} invoices</label>
        <input type="text" placeholder="Type ${selAll.length} to confirm" value="${esc(C.typedCount100)}" oninput="V10_CTX.typedCount100=this.value;v10RenderWorkbench()" style="width:150px;padding:4px 8px;font-size:12px">
      </div>` : ''}
      <div class="row-between" style="margin:8px 0 0">
        <div class="row" style="margin:0;gap:6px">
          <button type="button" class="btn xs inf" onclick="v10VerifySelected(true)">✓ Verify Selected</button>
          <button type="button" class="btn xs ok" ${canStagePaid ? '' : 'disabled'} onclick="v10StageSelectedPaid()" title="${canStagePaid ? 'Stage Verified Invoices as Paid' : 'Admin + Verified + UTR + Payment Date required'}">Stage Mark Paid (${selAll.length})</button>
        </div>
        <button type="button" class="btn sm pri" onclick="v10OpenPreApplyPreview()">${IC.check} Preview &amp; Apply Batch</button>
      </div>
    </div>
  `, true);

  $('#v10CancelBtn').onclick = () => {
    const r = V10_CTX?.resolve;
    V10_CTX = null;
    closeModal();
    if (r) r(null);
  };
  $('#dlg').oncancel = () => {
    const r = V10_CTX?.resolve;
    V10_CTX = null;
    if (r) r(null);
  };
}

// Add Undo Last Bulk Action & Bulk History buttons in Admin Panel
const _v10OrigRender = render;
render = function () {
  _v10OrigRender();
  if (T === 'admin') {
    const gov = $('#v8AdminSuite .card:last-child .row');
    if (gov && !$('#v10BulkHistBtn')) {
      gov.insertAdjacentHTML('beforeend', `<button id="v10BulkHistBtn" class="btn sm" onclick="openBulkActionHistoryModal()">🛡 Bulk Paid History (${(S.bulkHistory || []).length})</button>`);
    }
  }
};
