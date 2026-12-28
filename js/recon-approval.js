/* =====================================================================
   V10.2: RECONCILIATION APPROVAL ENGINE (Quality Tab)
   - Strict text invoice numbers & E+ notation detection/matching
   - Categories A-F:
       A: Invoice number format error (E+ notation), vendor, date, amount match
       B: Vendor name changed or alias
       C: Amount changed (part payment or correction)
       D: Date or due date changed
       E: Multiple possible matches (manual selection)
       F: No match found
   - 1-to-1 sheet row allocation lock (one sheet row allocated at most once)
   - Bulk Approve ONLY for Category A with exactly 1 match
   - Mandatory Remarks for Categories C, E, and F
   - Never marks Paid automatically (Paid still requires UTR + Payment Date)
   - Pre-Apply Preview (Before vs After row counts & ₹ total) + Auto Backup Snapshot
   - Full Audit Trail + Firebase Sync + Undo + Colored Excel Export
   - Unresolved items live in S.reconQueue (never double-counted in S.inv)
   ===================================================================== */

const RECON_CATS = {
  A: { code: 'A', label: 'A · Format Error (E+)', cls: 'ok', desc: 'Invoice number format error (E+ notation), vendor, date & amount match' },
  B: { code: 'B', label: 'B · Vendor Changed', cls: 'inf', desc: 'Vendor name changed or alias' },
  C: { code: 'C', label: 'C · Amount Changed', cls: 'amb', desc: 'Amount changed (part payment or correction)' },
  D: { code: 'D', label: 'D · Date Changed', cls: 'inf', desc: 'Invoice date or due date changed' },
  E: { code: 'E', label: 'E · Multiple Matches', cls: 'amb', desc: 'Multiple possible sheet matches — manual selection required' },
  F: { code: 'F', label: 'F · No Match Found', cls: 'bad', desc: 'No matching sheet row found' }
};

const RECON_REASONS = [
  'Format Fix (E+ notation)',
  'Vendor Name / Alias Updated',
  'Part Payment / Amount Correction',
  'Invoice / Due Date Corrected',
  'Manual Row Allocation',
  'Duplicate / Stale Entry',
  'Keep Pending / Dispute',
  'Other'
];

const RECON_UI = { catFilter: 'all', q: '', page: 1, pageSize: 50 };

function ensureReconState() {
  if (!Array.isArray(S.reconQueue)) S.reconQueue = [];
  if (!Array.isArray(S.reconHistory)) S.reconHistory = [];
  return S.reconQueue;
}

// Check if a scientific-notation string like "2.79E+13" matches a full numeric string like "27915100272397"
function matchesSciNotation(sciStr, fullStr) {
  const a = String(sciStr || '').trim();
  const b = String(fullStr || '').trim();
  if (!a || !b) return false;
  if (!isSciNotationInvNo(a) && !isSciNotationInvNo(b)) return false;
  const sci = isSciNotationInvNo(a) ? a : b;
  const full = isSciNotationInvNo(a) ? b : a;
  if (!/^\d{6,}$/.test(full)) return false;
  const m = sci.match(/^(\d+)(?:\.(\d+))?e([+-]?\d+)$/i);
  if (!m) return false;
  const exp = parseInt(m[3], 10);
  if (full.length !== exp + 1) return false;
  const sigDigits = (m[1] + (m[2] || '')).replace(/0+$/, '');
  if (!sigDigits) return false;
  // Allow rounding on the last significant digit (e.g. 2.79E+13 matches 27915100272397 or 2789...)
  const prefixLen = sigDigits.length;
  const fullPrefix = parseInt(full.slice(0, prefixLen), 10);
  const sciPrefix = parseInt(sigDigits, 10);
  return Math.abs(fullPrefix - sciPrefix) <= 1;
}

function reconSameVendor(v1, v2) {
  const n1 = normKeyPart(v1), n2 = normKeyPart(v2);
  if (!n1 || !n2) return false;
  if (n1 === n2) return true;
  if (typeof vFuzzyKey === 'function' && vFuzzyKey(v1) === vFuzzyKey(v2)) {
    const t1 = typeof extractVendorStateTag === 'function' ? extractVendorStateTag(v1) : '';
    const t2 = typeof extractVendorStateTag === 'function' ? extractVendorStateTag(v2) : '';
    return t1 === t2;
  }
  return false;
}

function reconClassifyCandidate(oldR, candR, reasonHint = '') {
  const oV = String(oldR.f?.[2] || '').trim(), nV = String(candR.f?.[2] || '').trim();
  const oInv = invNoAsText(val(oldR, 4)), nInv = invNoAsText(val(candR, 4));
  const oDt = pd(val(oldR, 6)), nDt = pd(val(candR, 6));
  const oDue = pd(val(oldR, 8)), nDue = pd(val(candR, 8));
  const oAmt = +val(oldR, 5) || 0, nAmt = +val(candR, 5) || 0;

  const sameV = reconSameVendor(oV, nV);
  const sameInv = normKeyPart(oInv) === normKeyPart(nInv) && normKeyPart(oInv).length > 0;
  const sciMatch = matchesSciNotation(oInv, nInv);
  const sameDt = oDt && nDt && oDt === nDt;
  const sameDue = oDue && nDue && oDue === nDue;
  const sameAmt = Math.abs(oAmt - nAmt) <= 1;

  // A: E+ notation format error with matching vendor, date, amount
  if (sciMatch && sameV && sameDt && sameAmt) {
    return { cat: 'A', conf: 99, diff: `Inv No: ${oInv} → ${nInv}` };
  }
  if (sciMatch && sameV && (sameDt || sameAmt)) {
    return { cat: 'A', conf: 92, diff: `Inv No: ${oInv} → ${nInv}${!sameAmt ? ` · Amt ${inr(oAmt)}→${inr(nAmt)}` : ''}` };
  }
  // B: Vendor name changed or alias (same inv + date + amount)
  if (!sameV && (sameInv || sciMatch) && sameDt && sameAmt) {
    return { cat: 'B', conf: 94, diff: `Vendor: ${oV} → ${nV}` };
  }
  // C: Amount changed (same vendor + inv + date, different amount)
  if (sameV && (sameInv || sciMatch) && sameDt && !sameAmt) {
    const d = oAmt - nAmt;
    return { cat: 'C', conf: 92, diff: `Amount: ${inr(oAmt)} → ${inr(nAmt)} (${d > 0 ? '-' : '+'}${inr(Math.abs(d))})` };
  }
  // D: Date or due date changed (same vendor + inv + amount, different date/due)
  if (sameV && (sameInv || sciMatch) && sameAmt && (!sameDt || !sameDue)) {
    const parts = [];
    if (!sameDt) parts.push(`InvDt: ${fd(oDt) || '—'}→${fd(nDt) || '—'}`);
    if (!sameDue) parts.push(`DueDt: ${fd(oDue) || '—'}→${fd(nDue) || '—'}`);
    return { cat: 'D', conf: 90, diff: parts.join(' · ') };
  }
  // Weaker vendor+date+amount match when old InvNo was corrupted to E+ or numeric
  if (sameV && sameDt && sameAmt && (isSciNotationInvNo(oInv) || isSciNotationInvNo(nInv))) {
    return { cat: 'A', conf: 88, diff: `Inv No: ${oInv} → ${nInv} (Matched by Vendor+Date+Amt)` };
  }
  // Weak candidate: same vendor + amount (for manual review / multiple match)
  if (sameV && sameAmt && oDt && nDt && Math.abs(Date.parse(oDt) - Date.parse(nDt)) <= 10 * 864e5) {
    return { cat: 'D', conf: 72, diff: `Inv: ${oInv}→${nInv} · InvDt: ${fd(oDt)}→${fd(nDt)}` };
  }
  // Weak candidate: same inv + vendor (amount & date both differ)
  if (sameV && sameInv) {
    return { cat: 'C', conf: 78, diff: `Amt: ${inr(oAmt)}→${inr(nAmt)} · InvDt: ${fd(oDt)}→${fd(nDt)}` };
  }
  return null;
}

function reconFindMatches(oldR, sheetRows, reasonHint = '') {
  const matches = [];
  sheetRows.forEach(sr => {
    if (!sr || sr.k === oldR.k) return;
    const hit = reconClassifyCandidate(oldR, sr, reasonHint);
    if (hit) matches.push({ sheetRow: sr, sheetKey: sr.k, ...hit });
  });
  matches.sort((a, b) => b.conf - a.conf);
  return matches;
}

function buildReconEntry(oldR, sheetRows, sourceName, reasonHint = '', forcedSheetRow = null) {
  let cands = forcedSheetRow
    ? [{ sheetRow: forcedSheetRow, sheetKey: forcedSheetRow.k, ...(reconClassifyCandidate(oldR, forcedSheetRow, reasonHint) || { cat: reasonHint === 'date-changed' ? 'D' : 'C', conf: 90, diff: reasonHint }) }]
    : reconFindMatches(oldR, sheetRows, reasonHint);

  let category = 'F', confidence = 0, suggestedKey = '', suggestedRow = null, diffSummary = 'No matching row found in sheet';
  if (cands.length === 1) {
    category = cands[0].cat;
    confidence = cands[0].conf;
    suggestedKey = cands[0].sheetKey;
    suggestedRow = cands[0].sheetRow;
    diffSummary = cands[0].diff;
  } else if (cands.length > 1) {
    // If top candidate is uniquely higher by >= 15 points and is Cat A, still mark E if multiple Cat A matches exist
    const topConf = cands[0].conf;
    const closeOnes = cands.filter(c => topConf - c.conf <= 12);
    if (closeOnes.length === 1 && cands[0].cat === 'A') {
      category = 'A';
      confidence = cands[0].conf;
      suggestedKey = cands[0].sheetKey;
      suggestedRow = cands[0].sheetRow;
      diffSummary = cands[0].diff;
      cands = [cands[0]];
    } else {
      category = 'E';
      confidence = cands[0].conf;
      suggestedKey = cands[0].sheetKey;
      suggestedRow = cands[0].sheetRow;
      diffSummary = `${cands.length} possible matches (top: ${cands[0].diff})`;
    }
  }

  const defaultReason = {
    A: 'Format Fix (E+ notation)',
    B: 'Vendor Name / Alias Updated',
    C: 'Part Payment / Amount Correction',
    D: 'Invoice / Due Date Corrected',
    E: 'Manual Row Allocation',
    F: 'Keep Pending / Dispute'
  }[category] || 'Other';

  return {
    id: 'rq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    createdAt: new Date().toISOString(),
    sourceName: sourceName || 'Sync',
    oldKey: oldR.k || getInvStableKey(oldR),
    oldRow: JSON.parse(JSON.stringify(oldR)),
    category,
    confidence,
    candidateCount: cands.length,
    candidates: cands.slice(0, 8).map(c => ({
      sheetKey: c.sheetKey,
      cat: c.cat,
      conf: c.conf,
      diff: c.diff,
      vendor: c.sheetRow.f?.[2] || '',
      invNo: invNoAsText(val(c.sheetRow, 4)),
      invDate: pd(val(c.sheetRow, 6)),
      dueDate: pd(val(c.sheetRow, 8)),
      amt: +val(c.sheetRow, 5) || 0
    })),
    selectedSheetKey: suggestedKey,
    selectedSheetRow: suggestedRow ? JSON.parse(JSON.stringify(suggestedRow)) : null,
    diffSummary,
    reason: defaultReason,
    remarks: '',
    decision: '', // '' | 'approve' | 'reject'
    status: 'pending' // 'pending' | 'applied' | 'rejected'
  };
}

function enqueueSingleReconItem(item, newRows, oldMap, sourceName) {
  const q = ensureReconState();
  const oldKey = item.r.k || getInvStableKey(item.r);
  if (q.some(x => x.status === 'pending' && x.oldKey === oldKey)) return 0;
  // Candidate pool = New rows from sheet (not in oldMap), plus item.newR if Changed
  const newPool = newRows.filter(nr => !oldMap.has(nr.k));
  const entry = buildReconEntry(item.r, newPool.length ? newPool : newRows, sourceName, item.reason, item.newR || null);
  q.unshift(entry);
  LS.s('recon', q);
  return 1;
}

function buildReconQueueFromDiff(addList, newRows, oldMap, sourceName) {
  let added = 0;
  addList.forEach(item => {
    added += enqueueSingleReconItem(item, newRows, oldMap, sourceName);
  });
  return added;
}

// 1-Click Scanner on existing S.inv for legacy E+ rows sitting alongside full-number rows
function scanActiveInvForSciNotation() {
  const q = ensureReconState();
  const sciRows = S.inv.filter(r => isSciNotationInvNo(val(r, 4)));
  if (!sciRows.length) {
    toast('No E+ scientific-notation invoice numbers found in Active Outstanding!');
    return;
  }
  const normalRows = S.inv.filter(r => !isSciNotationInvNo(val(r, 4)));
  let added = 0;
  sciRows.forEach(sr => {
    const oldKey = sr.k || getInvStableKey(sr);
    if (q.some(x => x.status === 'pending' && x.oldKey === oldKey)) return;
    const entry = buildReconEntry(sr, normalRows, 'Active Data Scan (E+)', 'missing', null);
    q.unshift(entry);
    added++;
  });
  if (added) {
    // Remove queued E+ rows from S.inv so they are NOT double-counted while pending approval (Req 9)
    const queuedKeys = new Set(q.filter(x => x.status === 'pending').map(x => x.oldKey));
    S.inv = S.inv.filter(r => !(isSciNotationInvNo(val(r, 4)) && queuedKeys.has(r.k || getInvStableKey(r))));
    sv();
    LS.s('recon', q);
    toast(`Found ${added} E+ invoice(s) — moved to Reconciliation Approval (not double-counted)`);
    render();
  } else {
    toast('All E+ rows are already in Reconciliation Approval queue');
  }
}

// Track 1-to-1 allocated sheet keys across currently-staged Approve decisions
function getAllocatedSheetKeyMap(excludeId = '') {
  const map = new Map(); // sheetKey -> reconItemId
  ensureReconState().forEach(it => {
    if (it.status === 'pending' && it.decision === 'approve' && it.selectedSheetKey && it.id !== excludeId) {
      map.set(it.selectedSheetKey, it.id);
    }
  });
  return map;
}

function reconSetDecision(id, dec) {
  const q = ensureReconState();
  const it = q.find(x => x.id === id);
  if (!it) return;
  const needsRemark = ['C', 'E', 'F'].includes(it.category);
  if (dec && needsRemark && !String(it.remarks || '').trim()) {
    toast(`Remarks are mandatory for Category ${it.category} before ${dec === 'approve' ? 'Approve' : 'Reject'}`);
    return;
  }
  if (dec === 'approve') {
    if (!it.selectedSheetKey) {
      toast('Choose a target sheet row first before approving');
      return;
    }
    const alloc = getAllocatedSheetKeyMap(it.id);
    if (alloc.has(it.selectedSheetKey)) {
      toast('This sheet row is already allocated to another entry (1-to-1 lock). Choose another row.');
      return;
    }
  }
  it.decision = (it.decision === dec) ? '' : dec;
  LS.s('recon', q);
  render();
}

function reconBulkApproveCatA() {
  const q = ensureReconState();
  const alloc = getAllocatedSheetKeyMap();
  let count = 0;
  q.forEach(it => {
    if (it.status !== 'pending') return;
    // Req 5: Bulk approve ONLY for Category A with exactly 1 match
    if (it.category === 'A' && it.candidateCount === 1 && it.selectedSheetKey && !alloc.has(it.selectedSheetKey)) {
      it.decision = 'approve';
      it.reason = it.reason || 'Format Fix (E+ notation)';
      alloc.set(it.selectedSheetKey, it.id);
      count++;
    }
  });
  if (!count) {
    toast('No eligible Category A single-match items available for bulk approve');
    return;
  }
  LS.s('recon', q);
  toast(`Staged ${count} Category A single-match item(s) as Approved — click Preview & Apply`);
  render();
}

function reconChooseAnotherRowModal(id) {
  const q = ensureReconState();
  const it = q.find(x => x.id === id);
  if (!it) return;
  const alloc = getAllocatedSheetKeyMap(it.id);
  const oldV = it.oldRow.f?.[2] || '', oldInv = invNoAsText(val(it.oldRow, 4)), oldAmt = +val(it.oldRow, 5) || 0;

  // Build searchable pool of current S.inv rows (excluding already allocated rows)
  const renderList = (term = '') => {
    const t = nk(term);
    const list = S.inv.filter(r => {
      if (alloc.has(r.k)) return false;
      if (!t) return true;
      return nk(`${r.f[2]} ${val(r, 4)} ${val(r, 5)} ${fd(val(r, 6))}`).includes(t);
    }).slice(0, 60);
    const box = $('#reconPickList');
    if (!box) return;
    box.innerHTML = list.length ? `<div class="tw" style="max-height:42vh"><table>
      <thead><tr><th>Vendor</th><th>Invoice No.</th><th>Inv Date</th><th class="num">Amount</th><th>Action</th></tr></thead>
      <tbody>${list.map(r => `<tr>
        <td><b>${esc(r.f[2])}</b></td>
        <td><b>${esc(invNoAsText(val(r, 4)))}</b></td>
        <td>${esc(fd(val(r, 6)) || '—')}</td>
        <td class="num">${inr(+val(r, 5) || 0)}</td>
        <td><button type="button" class="btn xs pri" onclick="reconAssignSheetRow('${esc(id)}','${esc(r.k).replace(/'/g, "\\'")}')">Select</button></td>
      </tr>`).join('')}</tbody>
    </table></div>` : '<p class="note" style="text-align:center;padding:16px">No unallocated sheet rows match.</p>';
  };

  modal(`
    <div class="pop-head">
      <div>
        <div class="pop-title">🎯 Choose Sheet Row for Allocation</div>
        <p class="note" style="margin:2px 0 0">Old Entry: <b>${esc(oldV)}</b> · Inv <b>${esc(oldInv)}</b> · ${inr(oldAmt)} (already-allocated sheet rows are hidden)</p>
      </div>
      <button type="button" class="btn sm ghost" onclick="closeModal()">${IC.close}</button>
    </div>
    <div class="search-wrap" style="margin-bottom:10px">${IC.search}<input id="reconPickQ" type="search" value="${esc(oldV.slice(0, 14))}" placeholder="Search vendor, invoice no., amount..." oninput="window._reconPickFilter(this.value)"></div>
    <div id="reconPickList"></div>
  `, true);
  window._reconPickFilter = renderList;
  renderList(oldV.slice(0, 14));
}

function reconAssignSheetRow(id, sheetKey) {
  const q = ensureReconState();
  const it = q.find(x => x.id === id);
  const target = S.inv.find(r => r.k === sheetKey);
  if (!it || !target) return;
  const alloc = getAllocatedSheetKeyMap(id);
  if (alloc.has(sheetKey)) {
    toast('Sheet row already allocated to another entry');
    return;
  }
  it.selectedSheetKey = sheetKey;
  it.selectedSheetRow = JSON.parse(JSON.stringify(target));
  const hit = reconClassifyCandidate(it.oldRow, target);
  it.diffSummary = hit ? hit.diff : `Manual: ${invNoAsText(val(it.oldRow, 4))} → ${invNoAsText(val(target, 4))}`;
  it.confidence = hit ? hit.conf : 100;
  it.reason = 'Manual Row Allocation';
  LS.s('recon', q);
  closeModal();
  toast('Allocated sheet row selected');
  render();
}

// Req 8 & 4 & 7: Preview Before/After + Auto Backup Snapshot + Apply + Undo
function reconOpenApplyPreview() {
  const q = ensureReconState();
  const staged = q.filter(x => x.status === 'pending' && (x.decision === 'approve' || x.decision === 'reject'));
  if (!staged.length) {
    toast('Mark at least one row Approve or Reject first');
    return;
  }
  // Re-validate mandatory remarks for C, E, F
  const badRemark = staged.find(x => ['C', 'E', 'F'].includes(x.category) && !String(x.remarks || '').trim());
  if (badRemark) {
    toast(`Remarks required for Category ${badRemark.category} (${badRemark.oldRow.f?.[2]} · ${val(badRemark.oldRow, 4)})`);
    return;
  }
  // Re-validate 1-to-1 uniqueness
  const seenKeys = new Set();
  for (const x of staged) {
    if (x.decision === 'approve') {
      if (!x.selectedSheetKey) { toast('Approved item missing target sheet row'); return; }
      if (seenKeys.has(x.selectedSheetKey)) { toast('Duplicate allocation detected — one sheet row can only be allocated once'); return; }
      seenKeys.add(x.selectedSheetKey);
    }
  }

  const appCnt = staged.filter(x => x.decision === 'approve').length;
  const rejCnt = staged.filter(x => x.decision === 'reject').length;
  const beforeRows = S.inv.length;
  const beforeAmt = S.inv.reduce((s, r) => s + (+val(r, 5) || 0), 0);

  // Calculate after counts/totals (removing any legacy duplicate of oldKey if present in S.inv)
  let dupRemoved = 0, dupRemovedAmt = 0;
  staged.forEach(x => {
    if (x.decision === 'approve') {
      const dup = S.inv.find(r => r.k === x.oldKey && r.k !== x.selectedSheetKey);
      if (dup) { dupRemoved++; dupRemovedAmt += (+val(dup, 5) || 0); }
    }
  });
  const afterRows = beforeRows - dupRemoved;
  const afterAmt = beforeAmt - dupRemovedAmt;

  modal(`
    <h3>✅ Preview Reconciliation Approval Changes</h3>
    <p class="note" style="margin-bottom:12px">A JSON backup snapshot will download automatically and a versioned rollback point will be saved to Firebase before applying. Nothing will be marked Paid.</p>
    <div class="kpis" style="margin-bottom:14px">
      ${k('Before Apply', `${beforeRows} rows`, inr(beforeAmt), '', IC.wallet)}
      ${k('After Apply', `${afterRows} rows`, inr(afterAmt) + (dupRemoved ? ` (−${dupRemoved} dup)` : ''), 'pri', IC.done)}
      ${k('Approved Allocations', `${appCnt}`, 'Metadata (Edits/TDS/GST/UTR/Loaded) preserved', 'ok', IC.check)}
      ${k('Rejected / Dismissed', `${rejCnt}`, 'No Paid status changed', 'amb', IC.alert)}
    </div>
    <div class="row" style="justify-content:flex-end;margin:0">
      <button type="button" class="btn" onclick="closeModal()">Cancel</button>
      <button type="button" class="btn pri" id="reconCommitBtn">${IC.check} Backup &amp; Apply (${staged.length})</button>
    </div>
  `, false);

  $('#reconCommitBtn').onclick = () => {
    reconCommitStaged(staged);
  };
}

function reconCommitStaged(staged) {
  // 1. Auto backup download + versioned snapshot for Undo (Req 7 & 8)
  exportBackup();
  const snap = {
    inv: JSON.parse(JSON.stringify(S.inv)),
    reconQueue: JSON.parse(JSON.stringify(S.reconQueue))
  };
  const nowIso = new Date().toISOString();
  const user = (CUR_USER && CUR_USER.email) || 'system';
  let applied = 0, rejected = 0;

  staged.forEach(it => {
    const oldR = it.oldRow;
    const oldDesc = `${oldR.f?.[2] || ''} · ${invNoAsText(val(oldR, 4))} · ${inr(+val(oldR, 5) || 0)}`;
    if (it.decision === 'approve') {
      const targetIdx = S.inv.findIndex(r => r.k === it.selectedSheetKey);
      if (targetIdx >= 0) {
        const target = S.inv[targetIdx];
        // Req 4: Preserve edits (except overwritten format-error invNo), TDS, GST, UTR, Loaded status, use full text invoice no.
        const mergedEd = Object.assign({}, oldR.ed || {}, target.ed || {});
        delete mergedEd[4]; // Always use full text invoice no. from sheet
        target.f[4] = invNoAsText(target.f[4]);
        target.refNo = target.f[4];
        target.ed = mergedEd;
        if (oldR.gst != null && target.gst == null) target.gst = oldR.gst;
        if (oldR.tdsRate != null && target.tdsRate == null) target.tdsRate = oldR.tdsRate;
        if (oldR.tdsAmt != null && target.tdsAmt == null) target.tdsAmt = oldR.tdsAmt;
        if (oldR.netPayable != null && target.netPayable == null) target.netPayable = oldR.netPayable;
        if (Array.isArray(oldR.utrs) && oldR.utrs.length) {
          const existingUtrs = new Set((target.utrs || []).map(u => u.utr));
          target.utrs = (target.utrs || []).concat(oldR.utrs.filter(u => !existingUtrs.has(u.utr)));
        }
        if (oldR.utr && !target.utr) target.utr = oldR.utr;
        if (oldR.ld && oldR.ld.on && (!target.ld || !target.ld.on)) {
          target.ld = Object.assign({}, oldR.ld);
          const curAmt = +val(target, 5) || 0;
          if (curAmt > 0 && (+target.ld.amt || 0) > curAmt) target.ld.amt = curAmt;
        }
        target.vStatus = 'Verified';
        target.updatedBy = user;
        target.updatedAt = nowIso;

        // Remove duplicate old row from S.inv if it still exists
        const dupIdx = S.inv.findIndex((r, idx) => idx !== targetIdx && r.k === it.oldKey);
        if (dupIdx >= 0) S.inv.splice(dupIdx, 1);

        const newDesc = `${target.f?.[2] || ''} · ${target.f[4]} · ${inr(+val(target, 5) || 0)} | Cat ${it.category} | Reason: ${it.reason}${it.remarks ? ' | Remarks: ' + it.remarks : ''}`;
        addAudit('Reconciliation Approved', `${target.f?.[2] || ''} · ${target.f[4]}`, oldDesc, newDesc);
        it.status = 'applied';
        it.decidedBy = user;
        it.decidedAt = nowIso;
        applied++;
      }
    } else if (it.decision === 'reject') {
      addAudit('Reconciliation Rejected', `${oldR.f?.[2] || ''} · ${invNoAsText(val(oldR, 4))}`, oldDesc, `Rejected | Cat ${it.category} | Reason: ${it.reason}${it.remarks ? ' | Remarks: ' + it.remarks : ''}`);
      it.status = 'rejected';
      it.decidedBy = user;
      it.decidedAt = nowIso;
      rejected++;
    }
  });

  assignStableKeys(S.inv);
  S.reconHistory.unshift({
    id: 'rh_' + Date.now(),
    at: nowIso,
    atStr: new Date().toLocaleString('en-IN'),
    user,
    applied,
    rejected,
    snapshot: snap
  });
  if (S.reconHistory.length > 10) S.reconHistory.length = 10;

  sv();
  LS.s('recon', S.reconQueue);
  addLog('Reconciliation Applied', `Approved ${applied}, Rejected ${rejected}`);
  closeModal();
  toast(`Reconciliation applied: ${applied} approved · ${rejected} rejected`);
  render();
}

async function reconUndoLastApply() {
  ensureReconState();
  if (!S.reconHistory.length) { toast('No reconciliation apply to undo'); return; }
  const last = S.reconHistory[0];
  if (!await ask(`Undo last Reconciliation Approval?\n• Time: ${last.atStr}\n• User: ${last.user}\n• Approved: ${last.applied} · Rejected: ${last.rejected}\n\nThis restores Outstanding and the Reconciliation Approval queue to before this batch.`)) return;
  S.inv = JSON.parse(JSON.stringify(last.snapshot.inv || []));
  S.reconQueue = JSON.parse(JSON.stringify(last.snapshot.reconQueue || []));
  assignStableKeys(S.inv);
  S.reconHistory.shift();
  sv();
  LS.s('recon', S.reconQueue);
  addAudit('Reconciliation Undo', `Batch ${last.id}`, `${last.applied} approved / ${last.rejected} rejected`, 'Restored pre-apply snapshot');
  toast('Undid last Reconciliation Approval batch');
  render();
}

function reconExportReviewExcel() {
  const q = ensureReconState();
  if (!q.length) { toast('No reconciliation review rows to export'); return; }
  const hdr = ['Status', 'Category', 'Confidence %', 'Old Vendor', 'Old Invoice No.', 'Old Inv Date', 'Old Amount', 'Suggested Vendor', 'Suggested Invoice No.', 'Suggested Inv Date', 'Suggested Amount', 'Difference', 'Decision', 'Reason', 'Remarks', 'Decided By', 'Decided At'];
  const rows = [hdr];
  const badRows = [];
  q.forEach((it, idx) => {
    if (it.category === 'F' || it.category === 'E') badRows.push(idx + 1);
    const o = it.oldRow || { f: [], ed: {} };
    const s = it.selectedSheetRow || null;
    rows.push([
      it.status,
      it.category,
      it.confidence || 0,
      o.f?.[2] || '',
      invNoAsText(val(o, 4)),
      fd(pd(val(o, 6))),
      Math.round(+val(o, 5) || 0),
      s ? (s.f?.[2] || '') : '',
      s ? invNoAsText(val(s, 4)) : '',
      s ? fd(pd(val(s, 6))) : '',
      s ? Math.round(+val(s, 5) || 0) : '',
      it.diffSummary || '',
      it.decision || 'pending',
      it.reason || '',
      it.remarks || '',
      it.decidedBy || '',
      it.decidedAt || ''
    ]);
  });
  wbkStyled([['Reconciliation Approval', rows, { amtCols: [6, 10], dateCols: [5, 9], overdueRows: badRows }]], `Reconciliation_Approval_${TODAY}.xlsx`);
}

// Render Reconciliation Approval panel at top of Quality tab
function renderReconApprovalSection() {
  const q = ensureReconState();
  const pending = q.filter(x => x.status === 'pending');
  const stagedCnt = pending.filter(x => x.decision === 'approve' || x.decision === 'reject').length;
  const catASingle = pending.filter(x => x.category === 'A' && x.candidateCount === 1 && x.decision !== 'approve').length;
  const sciInInv = S.inv.filter(r => isSciNotationInvNo(val(r, 4))).length;

  const filtered = pending.filter(it => {
    if (RECON_UI.catFilter !== 'all' && it.category !== RECON_UI.catFilter) return false;
    if (RECON_UI.q) {
      const term = nk(RECON_UI.q);
      const hay = nk(`${it.oldRow?.f?.[2]} ${val(it.oldRow, 4)} ${it.selectedSheetRow?.f?.[2] || ''} ${it.selectedSheetRow ? val(it.selectedSheetRow, 4) : ''} ${it.diffSummary} ${it.remarks}`);
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / RECON_UI.pageSize));
  if (RECON_UI.page > totalPages) RECON_UI.page = totalPages;
  const pageItems = filtered.slice((RECON_UI.page - 1) * RECON_UI.pageSize, RECON_UI.page * RECON_UI.pageSize);
  const alloc = getAllocatedSheetKeyMap();

  return `<div class="card" style="border-left:4px solid var(--pri);margin-bottom:16px">
    <div class="row-between">
      <div>
        <h3>🛡 Reconciliation Approval ${pending.length ? `<span class="pill amb">${pending.length} pending</span>` : '<span class="pill ok">All reconciled</span>'}</h3>
        <p class="note" style="margin:0">Review Missing / Changed rows &amp; E+ format errors. Unresolved items stay pending here and are <b>not</b> double-counted in Outstanding totals. Nothing is marked Paid automatically.</p>
      </div>
      <div class="row" style="margin:0;gap:6px">
        ${sciInInv ? `<button class="btn sm amb" onclick="scanActiveInvForSciNotation()">🔎 Scan ${sciInInv} E+ Row(s)</button>` : `<button class="btn xs" onclick="scanActiveInvForSciNotation()">🔎 Scan E+</button>`}
        ${catASingle ? `<button class="btn sm ok" onclick="reconBulkApproveCatA()">⚡ Bulk Approve Cat A (${catASingle})</button>` : ''}
        ${stagedCnt ? `<button class="btn sm pri" onclick="reconOpenApplyPreview()">${IC.check} Preview &amp; Apply (${stagedCnt})</button>` : ''}
        ${S.reconHistory.length ? `<button class="btn xs bad" onclick="reconUndoLastApply()">${IC.undo} Undo Last Apply</button>` : ''}
        <button class="btn xs" onclick="reconExportReviewExcel()">${IC.dl} Export Review Excel</button>
      </div>
    </div>

    ${pending.length ? `
    <div class="row-between" style="margin:10px 0 8px">
      <div class="chips" style="margin:0">
        <button class="chip ${RECON_UI.catFilter === 'all' ? 'on' : ''}" onclick="RECON_UI.catFilter='all';RECON_UI.page=1;render()">All (${pending.length})</button>
        ${['A', 'B', 'C', 'D', 'E', 'F'].map(c => {
          const cnt = pending.filter(x => x.category === c).length;
          return cnt ? `<button class="chip ${RECON_UI.catFilter === c ? 'on' : ''}" onclick="RECON_UI.catFilter='${c}';RECON_UI.page=1;render()">${esc(RECON_CATS[c].label)} (${cnt})</button>` : '';
        }).join('')}
      </div>
      <div class="search-wrap" style="min-width:210px;max-width:300px">${IC.search}<input type="search" placeholder="Search vendor, inv no..." value="${esc(RECON_UI.q)}" oninput="RECON_UI.q=this.value;RECON_UI.page=1;render()"></div>
    </div>

    <div class="tw" style="max-height:56vh">
      <table>
        <thead><tr>
          <th>Old Entry</th>
          <th>Suggested Sheet Row</th>
          <th>Difference</th>
          <th>Category</th>
          <th class="num">Conf.</th>
          <th>Reason</th>
          <th>Remarks</th>
          <th>Actions</th>
        </tr></thead>
        <tbody>
          ${pageItems.map(it => {
            const o = it.oldRow, s = it.selectedSheetRow;
            const meta = RECON_CATS[it.category] || RECON_CATS.F;
            const reqRem = ['C', 'E', 'F'].includes(it.category);
            const badges = [];
            if (o.ld && o.ld.on) badges.push('<span class="pill ld">Loaded</span>');
            if (o.utr || (o.utrs && o.utrs.length)) badges.push('<span class="pill ok">UTR</span>');
            if (o.tdsAmt || o.gst) badges.push('<span class="pill pur">TDS/GST</span>');
            const isAllocConflict = it.selectedSheetKey && alloc.has(it.selectedSheetKey) && alloc.get(it.selectedSheetKey) !== it.id;
            return `<tr class="${it.decision === 'approve' ? 'v10-sel-row' : (it.decision === 'reject' ? 'stmt-diff-row' : '')}">
              <td>
                <b>${esc(o.f?.[2] || '')}</b><br>
                <span class="utr-code">${esc(invNoAsText(val(o, 4)))}</span>
                <div class="note">${esc(fd(pd(val(o, 6))) || '—')} · <b>${inr(+val(o, 5) || 0)}</b> ${badges.join(' ')}</div>
              </td>
              <td>
                ${s ? `<b>${esc(s.f?.[2] || '')}</b><br><span class="utr-code">${esc(invNoAsText(val(s, 4)))}</span><div class="note">${esc(fd(pd(val(s, 6))) || '—')} · <b>${inr(+val(s, 5) || 0)}</b>${isAllocConflict ? ' <span class="pill bad">Already Allocated</span>' : ''}</div>` : '<span class="note">No sheet row selected</span>'}
              </td>
              <td style="font-size:11.8px;max-width:200px">${esc(it.diffSummary || '—')}</td>
              <td><span class="pill ${meta.cls}" title="${esc(meta.desc)}">${esc(meta.label)}</span></td>
              <td class="num"><b>${it.confidence || 0}%</b></td>
              <td>
                <select style="padding:4px 6px;font-size:11.5px;min-width:130px" onchange="const x=S.reconQueue.find(r=>r.id==='${it.id}');if(x){x.reason=this.value;LS.s('recon',S.reconQueue);}">
                  ${RECON_REASONS.map(rn => `<option value="${esc(rn)}" ${it.reason === rn ? 'selected' : ''}>${esc(rn)}</option>`).join('')}
                </select>
              </td>
              <td>
                <input type="text" value="${esc(it.remarks || '')}" placeholder="${reqRem ? 'Remarks required *' : 'Optional remarks'}" style="padding:4px 6px;font-size:11.5px;min-width:135px;${reqRem && !it.remarks ? 'border-color:var(--amb)' : ''}" oninput="const x=S.reconQueue.find(r=>r.id==='${it.id}');if(x){x.remarks=this.value;}">
              </td>
              <td>
                <div class="act" style="flex-wrap:wrap">
                  <button type="button" class="btn xs ${it.decision === 'approve' ? 'pri' : 'ok'}" onclick="reconSetDecision('${it.id}','approve')">${it.decision === 'approve' ? '✓ Approved' : 'Approve'}</button>
                  <button type="button" class="btn xs ${it.decision === 'reject' ? 'pri' : 'bad'}" onclick="reconSetDecision('${it.id}','reject')">${it.decision === 'reject' ? '✕ Rejected' : 'Reject'}</button>
                  <button type="button" class="btn xs inf" onclick="reconChooseAnotherRowModal('${it.id}')">Choose Row</button>
                </div>
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
    ${totalPages > 1 ? `<div class="row-between" style="margin:8px 0 0"><span class="note">Page ${RECON_UI.page} / ${totalPages} (${filtered.length} rows)</span><div class="row" style="margin:0"><button class="btn xs" ${RECON_UI.page <= 1 ? 'disabled' : ''} onclick="RECON_UI.page--;render()">← Prev</button><button class="btn xs" ${RECON_UI.page >= totalPages ? 'disabled' : ''} onclick="RECON_UI.page++;render()">Next →</button></div></div>` : ''}
    ` : '<p class="note" style="margin:8px 0 0">No pending reconciliation items. When a sync or upload finds E+ format errors, vendor renames, or amount/date mismatches, they will appear here for approval.</p>'}
  </div>`;
}
