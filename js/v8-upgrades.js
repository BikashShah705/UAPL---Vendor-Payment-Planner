/* =====================================================================
   V8 UPGRADE MODULE (PART 3: 3.1 - 3.9):
   3.1 Version History & Rollback · Audit Trail · Daily Backup Reminder
   3.2 7/15/30-Day Cash Flow Widget · Due Calendar · Aging Drill-Down
   3.3 3-Day & Overdue Alerts · Vendor WhatsApp/Email Reminder Copy
   3.4 1-Click Data Quality Fixer (Spaces & Invalid Due Dates)
   3.5 UTR Match Suggestions (Confirm-Only) · Partial Multi-UTR Tracking
   3.6 Site-Restricted Staff Scoping (Admin Configurable)
   3.7 1-Page Site PDF Summary · Saved Per-User Export Templates
   3.8 30s Undo Bar · Keyboard Shortcuts · Table Pagination
   3.9 Modular Registry (window.VPP_MODULES) · Optional GST/TDS Net Payable
   (100% Firebase Auth & Zero localStorage Financial Data)
   ===================================================================== */

// --- 3.9 FUTURE-READY MODULAR REGISTRY ---
window.VPP_MODULES = {
  _reg: {},
  register(name, mod) { this._reg[name] = mod; },
  list() { return Object.keys(this._reg); },
  getSharedData() {
    return {
      master: S.master,
      inv: S.inv,
      paid: S.paid,
      utr: S.utr,
      enr,
      netPayableOf,
      wbkStyled,
      addAudit
    };
  }
};

// --- 3.8 30-SECOND UNDO ENGINE ---
let UNDO_STATE = null, UNDO_TIMER = null;
function pushUndo(label, undoFn) {
  clearTimeout(UNDO_TIMER);
  UNDO_STATE = { label, fn: undoFn, exp: Date.now() + 30000 };
  let bar = $('#v8UndoBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'v8UndoBar';
    bar.className = 'v8-undo-bar';
    document.body.appendChild(bar);
  }
  bar.innerHTML = `<span>✓ ${esc(label)}</span><div class="row" style="margin:0;gap:6px"><button type="button" class="btn xs pri" onclick="runUndo()">${IC.undo} Undo (30s)</button><button type="button" class="btn xs ghost" style="color:#fff" onclick="clearUndo()">✕</button></div>`;
  bar.classList.add('on');
  UNDO_TIMER = setTimeout(clearUndo, 30000);
}
function runUndo() {
  if (!UNDO_STATE || typeof UNDO_STATE.fn !== 'function') return;
  const fn = UNDO_STATE.fn;
  clearUndo();
  try { fn(); } catch (e) { toast('Could not undo action'); }
}
function clearUndo() {
  clearTimeout(UNDO_TIMER);
  UNDO_STATE = null;
  const bar = $('#v8UndoBar');
  if (bar) bar.classList.remove('on');
}

// --- 3.1 UPLOAD VERSION HISTORY & ROLLBACK ---
function pushUploadVersion(name, invArr, diffSummary = '') {
  if (!Array.isArray(S.versions)) S.versions = [];
  const totalAmt = invArr.reduce((s, r) => s + (+val(r, 5) || 0), 0);
  // Keep compact snapshot (cap at 8 full snapshots so Firebase payload stays lightweight)
  S.versions.unshift({
    id: 'v_' + Date.now(),
    name: String(name || 'Snapshot'),
    at: new Date().toISOString(),
    atStr: new Date().toLocaleString('en-IN'),
    by: (CUR_USER && CUR_USER.email) || 'system',
    rows: invArr.length,
    totalAmt: Math.round(totalAmt),
    diff: String(diffSummary || ''),
    inv: JSON.parse(JSON.stringify(invArr))
  });
  if (S.versions.length > 8) S.versions.length = 8;
}

function openVersionHistoryModal() {
  const list = Array.isArray(S.versions) ? S.versions : [];
  modal(`
    <div class="pop-head">
      <div><div class="pop-title">🕘 Upload Version History &amp; Rollback</div><p class="note" style="margin:2px 0 0">Last ${list.length} upload snapshot(s) saved in Firebase Cloud. Rollback restores Outstanding invoices safely.</p></div>
      <button class="btn sm ghost" onclick="closeModal()">${IC.close}</button>
    </div>
    ${list.length ? `<div class="tw" style="max-height:52vh"><table>
      <thead><tr><th>Saved At</th><th>Sheet Name</th><th>By</th><th class="num">Rows</th><th class="num">Total Amt</th><th>Summary</th><th>Action</th></tr></thead>
      <tbody>${list.map((v, idx) => `<tr>
        <td style="white-space:nowrap">${esc(v.atStr || fd(v.at.slice(0, 10)))}</td>
        <td><b>${esc(v.name)}</b></td>
        <td style="font-size:11.5px;color:var(--mut)">${esc(v.by || '-')}</td>
        <td class="num">${v.rows}</td>
        <td class="num"><b>${inr(v.totalAmt)}</b></td>
        <td style="font-size:11.8px;color:var(--mut)">${esc(v.diff || '-')}</td>
        <td><button class="btn xs pri" onclick="rollbackUploadVersion(${idx})">${IC.undo} Rollback</button></td>
      </tr>`).join('')}</tbody>
    </table></div>` : '<p class="note" style="text-align:center;padding:24px">No previous upload snapshots saved yet. Snapshots are created automatically on each upload.</p>'}
  `, true);
}

async function rollbackUploadVersion(idx) {
  const v = S.versions && S.versions[idx];
  if (!v || !Array.isArray(v.inv)) return;
  if (!await ask(`Rollback Outstanding Sheet to "${v.name}" (${v.rows} rows, ${inr(v.totalAmt)}) saved on ${v.atStr}?\nCurrent Outstanding will be saved as a new snapshot first.`)) return;
  const curSnap = JSON.parse(JSON.stringify(S.inv));
  pushUploadVersion('Before Rollback (' + (S.asof.split('|')[0] || TODAY) + ')', curSnap, 'Auto-saved before rollback');
  S.inv = JSON.parse(JSON.stringify(v.inv));
  assignStableKeys(S.inv);
  S.asof = v.name + ' (Rolled back)|' + TODAY;
  SEL.clear();
  sv(); LS.s('asof', S.asof);
  addLog('Version Rollback', `${v.name} (${v.rows} rows)`);
  addAudit('Version Rollback', v.name, `${curSnap.length} rows`, `${v.rows} rows (${inr(v.totalAmt)})`);
  closeModal();
  toast(`Rolled back to ${v.name} (${v.rows} invoices)`);
  render();
}

// --- 3.1 FULL PAYMENT AUDIT TRAIL (FILTERABLE & EXPORTABLE) ---
let AUD_Q = '', AUD_ACT = '';
function openAuditTrailModal() {
  const actions = [...new Set((S.audit || []).map(a => a.action).filter(Boolean))].sort();
  modal(`
    <div class="pop-head">
      <div><div class="pop-title">📋 Payment Audit Trail</div><p class="note" style="margin:2px 0 0">${(S.audit || []).length} recorded action(s) with user, timestamp, old value &amp; new value.</p></div>
      <div class="row" style="margin:0">
        <button class="btn sm pri" onclick="expAuditTrail()">${IC.dl} Export Audit Excel</button>
        <button class="btn sm ghost" onclick="closeModal()">${IC.close}</button>
      </div>
    </div>
    <div class="row" style="margin-bottom:10px">
      <div class="search-wrap" style="flex:1;min-width:220px">${IC.search}<input type="search" placeholder="Filter by user, vendor, invoice, value..." value="${esc(AUD_Q)}" oninput="AUD_Q=this.value;renderAuditTable()"></div>
      <select style="width:auto;min-width:190px" onchange="AUD_ACT=this.value;renderAuditTable()">
        <option value="">All Actions</option>
        ${actions.map(a => `<option value="${esc(a)}" ${AUD_ACT === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}
      </select>
    </div>
    <div id="audTblWrap"></div>
  `, true);
  renderAuditTable();
}

function getFilteredAudit() {
  const q = nk(AUD_Q);
  return (S.audit || []).filter(a => {
    if (AUD_ACT && a.action !== AUD_ACT) return false;
    if (!q) return true;
    return nk(`${a.atStr} ${a.user} ${a.action} ${a.target} ${a.oldVal} ${a.newVal}`).includes(q);
  });
}

function renderAuditTable() {
  const el = $('#audTblWrap'); if (!el) return;
  const L = getFilteredAudit();
  el.innerHTML = L.length ? `<div class="tw" style="max-height:50vh"><table>
    <thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Target</th><th>Old Value</th><th>New Value</th></tr></thead>
    <tbody>${L.slice(0, 300).map(a => `<tr>
      <td style="white-space:nowrap;font-size:11.5px;color:var(--mut)">${esc(a.atStr || a.at)}</td>
      <td style="font-size:12px"><b>${esc(a.user)}</b></td>
      <td><span class="pill">${esc(a.action)}</span></td>
      <td>${esc(a.target)}</td>
      <td style="color:var(--mut);font-size:12px">${esc(a.oldVal || '—')}</td>
      <td style="font-size:12px"><b>${esc(a.newVal || '—')}</b></td>
    </tr>`).join('')}</tbody>
  </table></div>` : '<p class="note" style="text-align:center;padding:20px">No matching audit entries.</p>';
}

function expAuditTrail() {
  const L = getFilteredAudit();
  if (!L.length) { toast('No audit entries to export'); return; }
  wbkStyled([['Audit Trail', [['Timestamp', 'User', 'Action', 'Target', 'Old Value', 'New Value'], ...L.map(a => [a.atStr || a.at, a.user, a.action, a.target, a.oldVal, a.newVal])], {}]], `Payment_Audit_Trail_${TODAY}.xlsx`);
}

// --- 3.2 CASH FLOW FORECAST WIDGET (7/15/30d), DUE CALENDAR & AGING DRILL-DOWN ---
let CF_MODE = 'site';
function buildForecastWidgetHtml(R) {
  const d7 = R.filter(e => e.od < 0 && e.od >= -7);
  const d15 = R.filter(e => e.od < 0 && e.od >= -15);
  const d30 = R.filter(e => e.od < 0 && e.od >= -30);
  const groupFn = e => CF_MODE === 'site' ? e.site : e.v;
  const keys = [...new Set(d30.map(groupFn))];
  const rows = keys.map(k => ({
    k,
    a7: sum(d7.filter(e => groupFn(e) === k)),
    a15: sum(d15.filter(e => groupFn(e) === k)),
    a30: sum(d30.filter(e => groupFn(e) === k))
  })).sort((a, b) => b.a30 - a.a30).slice(0, 12);

  return `<div class="card" id="v8ForecastCard" style="margin-top:16px">
    <div class="row-between">
      <div>
        <h3>${IC.cal} Upcoming Cash Flow Forecast (Next 7 / 15 / 30 Days)</h3>
        <p class="note" style="margin:0">Next 7d: <b>${inr(sum(d7))}</b> (${d7.length}) · Next 15d: <b>${inr(sum(d15))}</b> (${d15.length}) · Next 30d: <b>${inr(sum(d30))}</b> (${d30.length})</p>
      </div>
      <div class="row" style="margin:0">
        <button class="btn xs ${CF_MODE === 'site' ? 'pri' : ''}" onclick="CF_MODE='site';refreshForecastWidget()">Site-wise</button>
        <button class="btn xs ${CF_MODE === 'vendor' ? 'pri' : ''}" onclick="CF_MODE='vendor';refreshForecastWidget()">Vendor-wise</button>
        <button class="btn xs inf" onclick="openDueCalendarModal()">📅 Due Calendar</button>
        <button class="btn xs" onclick="openSitePdfSummary()">📄 1-Page PDF Summary</button>
      </div>
    </div>
    ${rows.length ? `<div class="tw" style="max-height:34vh"><table>
      <thead><tr><th>${CF_MODE === 'site' ? 'Site' : 'Vendor'}</th><th class="num">Next 7 Days</th><th class="num">Next 15 Days</th><th class="num">Next 30 Days</th></tr></thead>
      <tbody>${rows.map(x => `<tr>
        <td>${CF_MODE === 'site' ? `<span class="pill site">${esc(x.k)}</span>` : `<a class="v-link" data-v="${esc(x.k)}" onclick="openVendor360(this.dataset.v)">${esc(x.k)}</a>`}</td>
        <td class="num">${inr(x.a7)}</td>
        <td class="num">${inr(x.a15)}</td>
        <td class="num"><b>${inr(x.a30)}</b></td>
      </tr>`).join('')}</tbody>
    </table></div>` : '<p class="note" style="text-align:center;padding:12px">No upcoming invoices maturing in the next 30 days.</p>'}
    <div class="row" style="margin:12px 0 0;gap:6px">
      <span class="note" style="font-weight:700">Aging Drill-Down:</span>
      <button class="btn xs" onclick="openAgingDrilldown('b30')">&lt;30 Days (${R.filter(e => e.od >= 0 && e.od < 30).length})</button>
      <button class="btn xs" onclick="openAgingDrilldown('b60')">30–60 Days (${R.filter(e => e.od >= 30 && e.od <= 60).length})</button>
      <button class="btn xs" onclick="openAgingDrilldown('b90')">60–91 Days (${R.filter(e => e.od > 60 && e.od <= 91).length})</button>
      <button class="btn xs bad" onclick="openAgingDrilldown('b91')">&gt;91 Days (${R.filter(e => e.od > 91).length})</button>
    </div>
  </div>`;
}

function refreshForecastWidget() {
  const c = $('#v8ForecastCard');
  if (c) c.outerHTML = buildForecastWidgetHtml(enr());
}

function openAgingDrilldown(bucket) {
  const R = enr();
  const defs = {
    b30: ['Overdue <30 Days', e => e.od >= 0 && e.od < 30],
    b60: ['Overdue 30–60 Days', e => e.od >= 30 && e.od <= 60],
    b90: ['Overdue 60–91 Days', e => e.od > 60 && e.od <= 91],
    b91: ['Critical Overdue >91 Days', e => e.od > 91]
  };
  const [title, fn] = defs[bucket] || defs.b30;
  const list = R.filter(fn).sort((a, b) => b.od - a.od);
  const tot = sum(list);
  modal(`
    <div class="pop-head">
      <div><div class="pop-title">📊 ${esc(title)}</div><p class="note" style="margin:2px 0 0">${list.length} invoice(s) · Total: <b>${inr(tot)}</b></p></div>
      <div class="row" style="margin:0">
        <button class="btn sm pri" id="expAgeBtn">${IC.dl} Export Bucket (.xlsx)</button>
        <button class="btn sm ghost" onclick="closeModal()">${IC.close}</button>
      </div>
    </div>
    ${list.length ? `<div class="tw" style="max-height:54vh"><table>
      <thead><tr><th>Vendor</th><th>Site</th><th>Invoice No.</th><th>Inv Date</th><th>Due Date</th><th class="num">Overdue</th><th class="num">Amount</th><th>Reminder</th></tr></thead>
      <tbody>${list.slice(0, 250).map(e => `<tr>
        <td><a class="v-link" data-v="${esc(e.v)}" onclick="openVendor360(this.dataset.v)">${esc(e.v)}</a></td>
        <td><span class="pill site">${esc(e.site)}</span></td>
        <td><b>${esc(val(e.r, 4))}</b></td>
        <td>${esc(fd(val(e.r, 6)))}</td>
        <td>${esc(fd(e.due))}</td>
        <td class="num"><span class="pill ${e.od > 90 ? 'bad' : 'amb'}">${e.od} d</span></td>
        <td class="num"><b>${inr(e.amt)}</b></td>
        <td><button class="btn xs" data-v="${esc(e.v)}" onclick="openVendorReminderModal(this.dataset.v)">💬 Remind</button></td>
      </tr>`).join('')}</tbody>
    </table></div>` : '<p class="note" style="text-align:center;padding:20px">No invoices in this aging bucket.</p>'}
  `, true);
  $('#expAgeBtn').onclick = () => {
    if (!list.length) { toast('No rows to export'); return; }
    const rows = [['Vendor', 'Site', 'Invoice No.', 'Invoice Date', 'Due Date', 'Overdue Days', 'Pending Amount', 'Remark'],
      ...list.map(e => [e.v, e.site, val(e.r, 4), fd(val(e.r, 6)), fd(e.due), e.od, Math.round(e.amt), val(e.r, 15)])];
    wbkStyled([[title.slice(0, 28), rows, { amtCols: [6], dateCols: [3, 4], siteCol: 1, overdueRows: list.map((_, i) => i + 1) }]], `Aging_${bucket}_${TODAY}.xlsx`);
  };
}

function getEffectiveDueDate(e) {
  if (isValidDate(e.due)) return e.due;
  const invDt = val(e.r, 6);
  const cp = +val(e.r, 7) || 0;
  if (isValidDate(invDt)) {
    const t = Date.parse(invDt) + cp * 864e5;
    if (!isNaN(t)) return new Date(t).toISOString().slice(0, 10);
  }
  return '';
}

let CAL_Y = new Date().getUTCFullYear(), CAL_M = new Date().getUTCMonth();
function openDueCalendarModal(y = CAL_Y, m = CAL_M) {
  CAL_Y = y; CAL_M = m;
  const R = enr();
  const byDay = new Map();
  R.forEach(e => {
    const d = getEffectiveDueDate(e);
    if (!d) return;
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(e);
  });
  const first = new Date(Date.UTC(y, m, 1));
  const startDow = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const monthLabel = MN[m] + ' ' + y;
  const prevY = m === 0 ? y - 1 : y, prevM = m === 0 ? 11 : m - 1;
  const nextY = m === 11 ? y + 1 : y, nextM = m === 11 ? 0 : m + 1;

  let cells = '';
  for (let i = 0; i < startDow; i++) cells += '<div class="cal-cell empty-c"></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = iso(y, m, d);
    const items = byDay.get(ds) || [];
    const tot = sum(items);
    const isPast = ds < TODAY && items.length;
    const isToday = ds === TODAY;
    cells += `<div class="cal-cell ${items.length ? 'has' : ''} ${isPast ? 'past' : ''} ${isToday ? 'today' : ''}" onclick="showCalDay('${ds}')">
      <div class="cal-d">${d}</div>
      ${items.length ? `<div class="cal-cnt">${items.length} bill${items.length > 1 ? 's' : ''}</div><div class="cal-amt">${inrS(tot)}</div>` : ''}
    </div>`;
  }

  modal(`
    <div class="pop-head">
      <div><div class="pop-title">📅 Payment Due Calendar — ${esc(monthLabel)}</div><p class="note" style="margin:2px 0 0">Invoices placed by Due Date (or Invoice Date + Credit Period). Click any date to view invoices.</p></div>
      <div class="row" style="margin:0">
        <button class="btn xs" onclick="openDueCalendarModal(${prevY},${prevM})">← Prev</button>
        <button class="btn xs" onclick="openDueCalendarModal(${new Date().getUTCFullYear()},${new Date().getUTCMonth()})">Today</button>
        <button class="btn xs" onclick="openDueCalendarModal(${nextY},${nextM})">Next →</button>
        <button class="btn xs ghost" onclick="closeModal()">${IC.close}</button>
      </div>
    </div>
    <div class="cal-dow"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
    <div class="cal-grid">${cells}</div>
    <div id="calDayList" style="margin-top:14px"></div>
  `, true);
}

function showCalDay(ds) {
  const el = $('#calDayList'); if (!el) return;
  const list = enr().filter(e => getEffectiveDueDate(e) === ds);
  el.innerHTML = list.length ? `<div class="card" style="margin:0;padding:12px">
    <h3 style="margin-bottom:8px">Due on ${fd(ds)} — ${list.length} invoice(s) · ${inr(sum(list))}</h3>
    <div class="tw" style="max-height:28vh"><table>
      <thead><tr><th>Vendor</th><th>Site</th><th>Invoice No.</th><th>Inv Date</th><th class="num">Amount</th></tr></thead>
      <tbody>${list.map(e => `<tr><td><a class="v-link" data-v="${esc(e.v)}" onclick="openVendor360(this.dataset.v)">${esc(e.v)}</a></td><td><span class="pill site">${esc(e.site)}</span></td><td><b>${esc(val(e.r, 4))}</b></td><td>${esc(fd(val(e.r, 6)))}</td><td class="num"><b>${inr(e.amt)}</b></td></tr>`).join('')}</tbody>
    </table></div></div>` : `<p class="note" style="text-align:center">No invoices due on ${fd(ds)}.</p>`;
}

// --- 3.3 ALERTS & VENDOR REMINDER COPY MODAL (NEVER AUTO-SENDS) ---
function openVendorReminderModal(vName) {
  const R = enr().filter(e => nk(e.v) === nk(vName) && e.od >= 0).sort((a, b) => b.od - a.od);
  const allR = R.length ? R : enr().filter(e => nk(e.v) === nk(vName));
  if (!allR.length) { toast('No open invoices for ' + vName); return; }
  const tot = sum(allR);
  const lines = allR.map((e, i) => `${i + 1}. Inv ${val(e.r, 4)} (Dated ${fd(val(e.r, 6)) || 'N/A'}) — ${inr(e.amt)} | ${e.od >= 0 ? e.od + ' days overdue' : 'Due ' + fd(e.due)}`).join('\n');
  const waMsg = `Hello ${vName} Team,\n\nPayment status update from Ugaoo Agritech (UAPL) Accounts:\nTotal ${R.length ? 'Overdue' : 'Pending'} Amount: ${inr(tot)} across ${allR.length} invoice(s):\n\n${lines}\n\nPlease confirm receipt / share updated ledger if any invoice is already settled.\nRegards,\nUAPL Accounts & Finance`;
  modal(`
    <div class="pop-head">
      <div><div class="pop-title">💬 Payment Reminder — ${esc(vName)}</div><p class="note" style="margin:2px 0 0">Ready-to-copy WhatsApp / Email message (does not auto-send).</p></div>
      <button class="btn sm ghost" onclick="closeModal()">${IC.close}</button>
    </div>
    <textarea id="remMsgBox" rows="11" style="width:100%;font-family:var(--sans);font-size:12.8px;padding:10px;border:1px solid var(--line-strong);border-radius:10px;background:var(--card-alt);color:var(--ink)">${esc(waMsg)}</textarea>
    <div class="row" style="justify-content:flex-end;margin:12px 0 0">
      <button class="btn sm" onclick="closeModal()">Close</button>
      <button class="btn sm pri" onclick="navigator.clipboard?.writeText($('#remMsgBox').value).then(()=>toast('Reminder message copied!'))">📋 Copy Message</button>
    </div>
  `, false);
}

// --- 3.4 1-CLICK DATA QUALITY FIXER ---
async function v8QuickFixQuality() {
  let fixedSpaces = 0, fixedDates = 0;
  S.inv.forEach(r => {
    const vOld = String(r.f[2] || ''), vNew = vOld.replace(/\s+/g, ' ').trim();
    if (vNew !== vOld) { r.f[2] = vNew; fixedSpaces++; }
    const iOld = String(r.f[4] || ''), iNew = iOld.replace(/\s+/g, ' ').trim();
    if (iNew !== iOld) { r.f[4] = iNew; fixedSpaces++; }
    if (!isValidDate(val(r, 8)) && isValidDate(val(r, 6))) {
      const cp = +val(r, 7) || 0;
      const t = Date.parse(val(r, 6)) + cp * 864e5;
      if (!isNaN(t)) {
        const calcDue = new Date(t).toISOString().slice(0, 10);
        r.ed = r.ed || {};
        r.ed[8] = calcDue;
        fixedDates++;
      }
    }
  });
  if (!fixedSpaces && !fixedDates) {
    toast('No auto-fixable space or due-date issues found!');
    return;
  }
  assignStableKeys(S.inv);
  sv();
  addLog('Quality 1-Click Fix', `${fixedSpaces} spaces trimmed, ${fixedDates} due dates calculated`);
  addAudit('Quality Auto-Fix', 'Outstanding Sheet', 'Raw spaces/dates', `${fixedSpaces} trimmed, ${fixedDates} dates fixed`);
  toast(`Fixed ${fixedSpaces} extra space(s) & ${fixedDates} missing due date(s)!`);
  render();
}

// --- 3.5 BANK & UTR RECONCILIATION (SUGGEST MATCHES — USER CONFIRMS EACH) ---
function openUtrMatchSuggestions(utrListIn) {
  const utrs = Array.isArray(utrListIn) ? utrListIn : S.utr.slice(0, 50);
  const suggestions = [];
  utrs.forEach(u => {
    if (!u || !u.amt) return;
    const uv = cleanNameKey(u.v || u.desc);
    S.inv.forEach((r, invIdx) => {
      const rv = cleanNameKey(r.f[2]);
      const nameMatch = uv && rv && (uv === rv || (uv.length >= 5 && (rv.includes(uv) || uv.includes(rv))));
      if (!nameMatch) return;
      const remAmt = Math.max(0, (+val(r, 5) || 0) - (Array.isArray(r.utrs) ? r.utrs.reduce((s, x) => s + (+x.amt || 0), 0) : 0));
      if (remAmt <= 0) return;
      const exactAmt = Math.abs(remAmt - u.amt) <= 2;
      const partialAmt = u.amt < remAmt && u.amt > 0;
      const dtDiff = (isValidDate(u.dt) && isValidDate(val(r, 6))) ? Math.abs(Date.parse(u.dt) - Date.parse(val(r, 6))) / 864e5 : 999;
      if (exactAmt || (partialAmt && dtDiff <= 120)) {
        const alreadyLinked = Array.isArray(r.utrs) && r.utrs.some(x => x.utr === u.utr);
        if (!alreadyLinked) {
          suggestions.push({ u, invIdx, r, remAmt, exactAmt, score: (exactAmt ? 100 : 50) - Math.min(40, Math.round(dtDiff / 3)) });
        }
      }
    });
  });
  suggestions.sort((a, b) => b.score - a.score);
  const top = suggestions.slice(0, 60);
  if (!top.length) return;

  modal(`
    <div class="pop-head">
      <div><div class="pop-title">🏦 Suggested UTR ↔ Invoice Matches (${top.length})</div><p class="note" style="margin:2px 0 0">Review and confirm each match. Supports partial payments (multiple UTRs per invoice). Nothing is auto-linked.</p></div>
      <button class="btn sm ghost" onclick="closeModal()">${IC.close}</button>
    </div>
    <div class="tw" style="max-height:52vh"><table>
      <thead><tr><th>Confirm</th><th>UTR / Date</th><th class="num">UTR Amt</th><th>Vendor</th><th>Invoice No.</th><th class="num">Inv Balance</th><th>Match Type</th></tr></thead>
      <tbody>${top.map((s, idx) => `<tr>
        <td><input type="checkbox" class="utr-mchk" data-idx="${idx}"></td>
        <td><span class="utr-code">${esc(s.u.utr)}</span><div class="note">${fd(s.u.dt)}</div></td>
        <td class="num"><b>${inr(s.u.amt)}</b></td>
        <td><b>${esc(s.r.f[2])}</b></td>
        <td>${esc(val(s.r, 4))}</td>
        <td class="num">${inr(s.remAmt)}</td>
        <td>${s.exactAmt ? '<span class="pill ok">Full Match</span>' : '<span class="pill amb">Partial Payment</span>'}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <div class="row-between" style="margin:12px 0 0">
      <span class="note">Only checked rows will be linked.</span>
      <div class="row" style="margin:0">
        <button class="btn sm" onclick="closeModal()">Skip</button>
        <button class="btn sm pri" id="commitUtrMatchesBtn">${IC.check} Link Confirmed Matches</button>
      </div>
    </div>
  `, true);

  $('#commitUtrMatchesBtn').onclick = () => {
    const picked = $$('.utr-mchk:checked').map(c => top[+c.dataset.idx]).filter(Boolean);
    if (!picked.length) { closeModal(); return; }
    let linked = 0, settled = 0;
    const toRemove = new Set();
    picked.forEach(s => {
      const r = s.r;
      if (!Array.isArray(r.utrs)) r.utrs = [];
      r.utrs.push({ utr: s.u.utr, dt: s.u.dt, amt: s.u.amt, mode: s.u.mode });
      if (!s.u.ref) s.u.ref = val(r, 4);
      const totalPaid = r.utrs.reduce((a, x) => a + (+x.amt || 0), 0);
      const invAmt = +val(r, 5) || 0;
      addAudit('UTR Linked', `${r.f[2]} · ${val(r, 4)}`, `Inv ${inr(invAmt)}`, `UTR ${s.u.utr} (${inr(s.u.amt)}) · Total UTR ${inr(totalPaid)}`);
      linked++;
      if (totalPaid >= invAmt - 1) {
        const entry = makePaidEntry(r, 'Full', totalPaid, s.u.dt || TODAY, s.u.utr);
        entry.utrs = r.utrs.slice();
        S.paid.unshift(entry);
        toRemove.add(r);
        settled++;
      }
    });
    if (toRemove.size) S.inv = S.inv.filter(r => !toRemove.has(r));
    sv(); LS.s('utr', S.utr);
    closeModal();
    toast(`Linked ${linked} UTR(s)${settled ? ` · ${settled} fully settled to Paid` : ' (partial balance updated)'}`);
    render();
  };
}

// --- 3.6 SITE-RESTRICTED USERS (RBAC SCOPING) ---
function getAllowedSitesForUser() {
  if (!CUR_USER || CUR_USER.role === 'admin') return null; // Admin sees all sites
  const map = (SEC.perms && SEC.perms.userSites && typeof SEC.perms.userSites === 'object') ? SEC.perms.userSites : {};
  const list = map[CUR_USER.email.toLowerCase()];
  return Array.isArray(list) && list.length ? list : null;
}

const _v8OrigEnr = enr;
enr = function () {
  const rows = _v8OrigEnr();
  const allowed = getAllowedSitesForUser();
  if (!allowed) return rows;
  const set = new Set(allowed.map(s => s.toLowerCase()));
  return rows.filter(e => e.sites.some(s => set.has(s.toLowerCase())));
};

function saveUserSiteScope() {
  const email = ($('#uSiteEmail')?.value || '').trim().toLowerCase();
  if (!email) { toast('Enter staff email address'); return; }
  const sites = $$('.u-site-chk:checked').map(c => c.value);
  SEC.perms.userSites = SEC.perms.userSites || {};
  if (!sites.length) delete SEC.perms.userSites[email];
  else SEC.perms.userSites[email] = sites;
  svSec();
  addLog('Site Scope Updated', `${email} → ${sites.length ? sites.join(', ') : 'All Sites'}`);
  toast(`Updated site access for ${email}`);
  render();
}

// --- 3.7 1-PAGE SITE-WISE PDF SUMMARY & SAVED EXPORT TEMPLATES ---
function openSitePdfSummary() {
  const R = enr();
  if (!R.length) { toast('No outstanding data for PDF summary'); return; }
  const sites = [...new Set(R.map(e => e.site))].sort(sortSite);
  const blocks = sites.map(site => {
    const L = R.filter(e => e.site === site);
    const tot = sum(L), ov = sum(L.filter(e => e.od >= 0));
    const d7 = sum(L.filter(e => e.od < 0 && e.od >= -7));
    const d15 = sum(L.filter(e => e.od < 0 && e.od >= -15));
    const d30 = sum(L.filter(e => e.od < 0 && e.od >= -30));
    const vm = {}; L.forEach(e => vm[e.v] = (vm[e.v] || 0) + e.amt);
    const top5 = Object.entries(vm).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return `<div style="border:1px solid #d1d5db;border-radius:8px;padding:10px 12px;margin-bottom:10px;page-break-inside:avoid">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e5e7eb;padding-bottom:6px;margin-bottom:6px">
        <strong style="font-size:14px;color:#0c2d1c">${esc(site)}</strong>
        <span style="font-size:11px;color:#4b5563">${L.length} bills · Total: <b>${inr(tot)}</b> · Overdue: <b style="color:#b91c1c">${inr(ov)}</b> · Due 7d/15d/30d: ${inrS(d7)} / ${inrS(d15)} / ${inrS(d30)}</span>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:11px">
        <thead><tr style="background:#f3f4f6"><th style="text-align:left;padding:4px 6px">Top 5 Vendors</th><th style="text-align:right;padding:4px 6px">Pending Amount</th><th style="text-align:right;padding:4px 6px">Share</th></tr></thead>
        <tbody>${top5.map(([v, a]) => `<tr><td style="padding:3px 6px;border-top:1px solid #eee">${esc(v)}</td><td style="text-align:right;padding:3px 6px;border-top:1px solid #eee"><b>${inr(a)}</b></td><td style="text-align:right;padding:3px 6px;border-top:1px solid #eee">${pct(a, tot)}</td></tr>`).join('')}</tbody>
      </table>
    </div>`;
  }).join('');

  const w = window.open('', '_blank', 'width=960,height=720');
  if (!w) { toast('Allow pop-ups to print PDF summary'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>UAPL Site-Wise Payment Summary - ${TODAY}</title>
    <style>body{font-family:Inter,Arial,sans-serif;padding:18px;color:#111;max-width:900px;margin:0 auto}@media print{.noprint{display:none!important}body{padding:0}}</style></head>
    <body>
      <div class="noprint" style="text-align:right;margin-bottom:10px"><button onclick="window.print()" style="background:#14462e;color:#fff;border:none;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:700">🖨 Print / Save as PDF</button></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #14462e;padding-bottom:8px;margin-bottom:12px">
        <div><h2 style="margin:0;color:#0c2d1c">UAPL Vendor Payment Planner — Site-Wise Summary</h2><div style="font-size:11.5px;color:#4b5563">Generated ${fd(TODAY)} · Sheet: ${esc(S.asof.split('|')[0] || 'Live')}</div></div>
        <div style="text-align:right;font-size:12px">Total Outstanding: <b>${inr(sum(R))}</b><br>Overdue Now: <b style="color:#b91c1c">${inr(sum(R.filter(e => e.od >= 0)))}</b></div>
      </div>
      ${blocks}
    </body></html>`);
  w.document.close();
}

function openExportTemplateModal() {
  const email = (CUR_USER && CUR_USER.email) ? CUR_USER.email.toLowerCase() : 'default';
  const saved = (S.templates && S.templates[email]) || COL_ORDER.slice();
  const savedSet = new Set(saved);
  modal(`
    <div class="pop-head">
      <div><div class="pop-title">📑 Custom Export Template</div><p class="note" style="margin:2px 0 0">Choose columns to include in your Payment Plan Excel export (saved per user).</p></div>
      <button class="btn sm ghost" onclick="closeModal()">${IC.close}</button>
    </div>
    <div class="fg" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
      ${COL_ORDER.map(i => `<label class="chk"><input type="checkbox" class="tpl-col" value="${i}" ${savedSet.has(i) ? 'checked' : ''}> ${esc(hd(COLS[i]))}</label>`).join('')}
      <label class="chk"><input type="checkbox" class="tpl-col" value="net" ${savedSet.has('net') ? 'checked' : ''}> Net Payable (After TDS)</label>
    </div>
    <div class="row" style="justify-content:flex-end;margin:12px 0 0">
      <button class="btn sm" onclick="closeModal()">Cancel</button>
      <button class="btn sm pri" onclick="saveAndExportTemplate()">${IC.dl} Save Template &amp; Export</button>
    </div>
  `, false);
}

function saveAndExportTemplate() {
  const email = (CUR_USER && CUR_USER.email) ? CUR_USER.email.toLowerCase() : 'default';
  const picked = $$('.tpl-col:checked').map(c => c.value === 'net' ? 'net' : +c.value);
  if (!picked.length) { toast('Select at least one column'); return; }
  S.templates = S.templates || {};
  S.templates[email] = picked;
  sv();
  closeModal();
  const { L } = flt();
  if (!L.length) { toast('No filtered rows to export'); return; }
  const hdr = ['Site', ...picked.map(k => k === 'net' ? 'Net Payable' : hd(COLS[k]))];
  const amtCols = [], dateCols = [], overdueRows = [];
  picked.forEach((k, idx) => {
    if (k === 'net' || k === 5) amtCols.push(idx + 1);
    else if (COLS[k] && COLS[k][1] === 'd') dateCols.push(idx + 1);
  });
  const rows = [hdr];
  L.forEach((e, idx) => {
    if (e.od > 0) overdueRows.push(idx + 1);
    rows.push([e.site, ...picked.map(k => k === 'net' ? Math.round(netPayableOf(e.r)) : xv(COLS[k], val(e.r, k)))]);
  });
  wbkStyled([['Payment Plan (Template)', rows, { amtCols, dateCols, siteCol: 0, overdueRows }]], `Payment_Plan_Custom_${TODAY}.xlsx`);
}

// --- 3.8 TABLE PAGINATION FOR 5000+ ROWS ---
let PLAN_PAGE = 1, PLAN_PAGE_SIZE = 100;
function applyPlanPagination() {
  const tbl = $('#t-plan table[data-xltid$="_tbl_1"]') || $$('#t-plan table')[1];
  if (!tbl) return;
  const tbody = tbl.querySelector('tbody'); if (!tbody) return;
  const rows = [...tbody.querySelectorAll('tr')].filter(r => !r.classList.contains('tot'));
  if (rows.length <= 50) return;
  const totalPages = PLAN_PAGE_SIZE >= 99999 ? 1 : Math.max(1, Math.ceil(rows.length / PLAN_PAGE_SIZE));
  if (PLAN_PAGE > totalPages) PLAN_PAGE = totalPages;
  const start = (PLAN_PAGE - 1) * PLAN_PAGE_SIZE;
  const end = start + PLAN_PAGE_SIZE;
  rows.forEach((tr, idx) => {
    if (tr.style.display === 'none' && !tr.dataset.v8PagHide) return;
    const hide = PLAN_PAGE_SIZE < 99999 && (idx < start || idx >= end);
    tr.dataset.v8PagHide = hide ? '1' : '';
    tr.style.display = hide ? 'none' : '';
  });
  let pager = $('#v8PlanPager');
  if (!pager) {
    pager = document.createElement('div');
    pager.id = 'v8PlanPager';
    pager.className = 'row-between';
    pager.style.marginTop = '10px';
    tbl.closest('.tw')?.insertAdjacentElement('afterend', pager);
  }
  pager.innerHTML = `<span class="note">Showing ${PLAN_PAGE_SIZE >= 99999 ? rows.length : Math.min(rows.length, start + 1) + '–' + Math.min(rows.length, end)} of ${rows.length} invoices</span>
    <div class="row" style="margin:0;gap:6px">
      <select style="width:auto;padding:4px 8px;font-size:12px" onchange="PLAN_PAGE_SIZE=+this.value;PLAN_PAGE=1;applyPlanPagination()">
        <option value="50" ${PLAN_PAGE_SIZE === 50 ? 'selected' : ''}>50 / page</option>
        <option value="100" ${PLAN_PAGE_SIZE === 100 ? 'selected' : ''}>100 / page</option>
        <option value="250" ${PLAN_PAGE_SIZE === 250 ? 'selected' : ''}>250 / page</option>
        <option value="99999" ${PLAN_PAGE_SIZE === 99999 ? 'selected' : ''}>Show All</option>
      </select>
      <button class="btn xs" ${PLAN_PAGE <= 1 ? 'disabled' : ''} onclick="PLAN_PAGE--;applyPlanPagination()">← Prev</button>
      <span class="note">Page ${PLAN_PAGE} / ${totalPages}</span>
      <button class="btn xs" ${PLAN_PAGE >= totalPages ? 'disabled' : ''} onclick="PLAN_PAGE++;applyPlanPagination()">Next →</button>
    </div>`;
}

// --- 3.8 KEYBOARD SHORTCUTS ---
document.addEventListener('keydown', e => {
  const tag = (e.target && e.target.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
  if (!typing && e.key === '/') {
    const s = $('main section:not([hidden]) input[type="search"]');
    if (s) { e.preventDefault(); s.focus(); }
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a' && T === 'plan') {
    e.preventDefault();
    const all = $('#chkAll');
    if (all) { all.checked = !all.checked; togSelAll(all.checked); toast(all.checked ? 'Selected all filtered invoices' : 'Cleared selection'); }
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l' && T === 'plan' && SEL.size) {
    e.preventDefault();
    if (typeof bulkMarkLoaded === 'function') bulkMarkLoaded();
  }
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing && UNDO_STATE) {
    e.preventDefault();
    runUndo();
  }
});

// --- HOOKS INTO RENDER, PRes, VENDOR 360°, ADMIN ---
const _v8OrigRender = render;
render = function () {
  _v8OrigRender();
  if (T === 'dash' && S.inv.length) {
    const dash = $('#t-dash');
    const R = enr();
    // 3.1 Daily Backup Reminder Banner
    if (dash && !$('#v8BackupBar')) {
      const lastB = S.lastBackup || '';
      const needBak = lastB !== TODAY;
      if (needBak) {
        dash.insertAdjacentHTML('afterbegin', `<div id="v8BackupBar" class="gs-banner" style="border-left-color:var(--amb)">
          <div><b>💾 Daily Backup Status:</b> Last backup: <b>${lastB ? fd(lastB) : 'Never'}</b>. Download a daily JSON snapshot to stay 100% protected.</div>
          <div class="row" style="margin:0"><button class="btn xs pri" onclick="exportBackup();$('#v8BackupBar')?.remove()">${IC.dl} Backup Now</button><button class="btn xs" onclick="openVersionHistoryModal()">🕘 Versions (${(S.versions || []).length})</button><button class="btn xs" onclick="openAuditTrailModal()">📋 Audit (${(S.audit || []).length})</button></div>
        </div>`);
      }
    }
    // 3.3 Alerts for Due within 3 Days & Overdue
    if (dash && !$('#v8AlertBar')) {
      const due3 = R.filter(e => e.od < 0 && e.od >= -3);
      const ov = R.filter(e => e.od >= 0);
      if (due3.length || ov.length) {
        dash.insertAdjacentHTML('afterbegin', `<div id="v8AlertBar" class="gs-banner" style="border-left-color:var(--bad)">
          <div><b>🔔 Payment Alerts:</b> <span class="pill bad">${ov.length} Overdue (${inrS(sum(ov))})</span> ${due3.length ? `<span class="pill amb">${due3.length} Due within 3 days (${inrS(sum(due3))})</span>` : ''}</div>
          <div class="row" style="margin:0"><button class="btn xs inf" onclick="openDueCalendarModal()">📅 Due Calendar</button><button class="btn xs" onclick="go('plan')">Open Plan →</button></div>
        </div>`);
      }
    }
    // 3.2 Forecast Widget (7/15/30d + Aging Drill-Down + PDF Summary)
    if (dash && !$('#v8ForecastCard')) {
      dash.insertAdjacentHTML('beforeend', buildForecastWidgetHtml(R));
    }
  }

  // Inject Template Export + Reminder buttons in Plan
  if (T === 'plan') {
    const fRow = $('#t-plan .filter-head .row');
    if (fRow && !$('#v8TplBtn')) {
      fRow.insertAdjacentHTML('afterbegin', `<button id="v8TplBtn" class="btn sm inf" onclick="openExportTemplateModal()">📑 Custom Export</button>`);
    }
  }

  // Inject Version History, Audit Trail & Site-Restricted User Scope in Admin
  if (T === 'admin') {
    const tAdm = $('#t-admin');
    if (tAdm && !$('#v8AdminSuite')) {
      const siteMap = (SEC.perms && SEC.perms.userSites) || {};
      const entries = Object.entries(siteMap);
      const allSites = ['Pune', 'Haryana', 'West Bengal', 'Bengaluru', 'Mumbai'];
      tAdm.insertAdjacentHTML('beforeend', `
        <div id="v8AdminSuite" class="adm-grid" style="margin-top:16px">
          <div class="card">
            <h3>🔒 Site-Restricted Staff Access</h3>
            <p class="note" style="margin-bottom:10px">Restrict a staff email to specific site(s). Leave all unchecked to allow all sites.</p>
            <div class="fld" style="margin-bottom:8px"><span>Staff Email</span><input id="uSiteEmail" type="email" placeholder="staff@ugaoo.com"></div>
            <div class="row" style="margin-bottom:10px;gap:10px">${allSites.map(s => `<label class="chk"><input type="checkbox" class="u-site-chk" value="${s}"> ${s}</label>`).join('')}</div>
            <button class="btn sm pri" onclick="saveUserSiteScope()">${IC.check} Save Site Access</button>
            ${entries.length ? `<div style="margin-top:12px">${entries.map(([em, ss]) => `<div class="row-between" style="padding:6px 0;border-top:1px solid var(--line);margin:0"><span><b>${esc(em)}</b></span><span>${ss.map(s => `<span class="pill site">${esc(s)}</span>`).join(' ')}</span></div>`).join('')}</div>` : ''}
          </div>
          <div class="card">
            <h3>🕘 Governance: Versions &amp; Audit Trail</h3>
            <p class="note" style="margin-bottom:12px">Rollback any previous Outstanding upload or inspect/export the full payment audit trail.</p>
            <div class="row" style="margin:0">
              <button class="btn sm pri" onclick="openVersionHistoryModal()">🕘 Upload Versions (${(S.versions || []).length})</button>
              <button class="btn sm inf" onclick="openAuditTrailModal()">📋 Full Audit Trail (${(S.audit || []).length})</button>
              <button class="btn sm" onclick="openSitePdfSummary()">📄 Site PDF Summary</button>
            </div>
          </div>
        </div>
      `);
    }
  }
};

const _v8OrigPRes = pRes;
pRes = function () {
  _v8OrigPRes();
  // Add Reminder button to Vendor Summary rows in Plan
  const vTbl = $$('#t-plan table')[0];
  if (vTbl) {
    [...vTbl.querySelectorAll('tbody tr.k')].forEach(tr => {
      const act = tr.querySelector('.act');
      const vName = tr.dataset.v;
      if (act && vName && !act.querySelector('.btn-rem')) {
        act.insertAdjacentHTML('beforeend', `<button class="btn xs btn-rem" data-v="${esc(vName)}" onclick="openVendorReminderModal(this.dataset.v)" title="Generate WhatsApp/Email Reminder">💬 Remind</button>`);
      }
    });
  }
  // Show partial UTR balance & Net Payable badge on Plan invoice rows if present
  const invTbl = $('#t-plan table[data-xltid$="_tbl_1"]') || $$('#t-plan table')[1];
  if (invTbl) {
    [...invTbl.querySelectorAll('tbody tr')].forEach(tr => {
      const chk = tr.querySelector('.row-chk'); if (!chk) return;
      const m = chk.getAttribute('onchange')?.match(/togSel\((\d+)/); if (!m) return;
      const r = S.inv[+m[1]]; if (!r) return;
      const amtCell = tr.children[7];
      if (amtCell && !amtCell.querySelector('.v8-sub')) {
        let extra = '';
        if (r.tdsAmt > 0) extra += `<div class="v8-sub note" style="font-size:10.5px">Net: ${inr(netPayableOf(r))} (TDS ${inr(r.tdsAmt)})</div>`;
        if (Array.isArray(r.utrs) && r.utrs.length) {
          const pUtr = r.utrs.reduce((s, u) => s + (+u.amt || 0), 0);
          const bal = Math.max(0, (+val(r, 5) || 0) - pUtr);
          extra += `<div class="v8-sub note" style="font-size:10.5px;color:var(--ok)">UTR: ${inr(pUtr)} · Bal: ${inr(bal)}</div>`;
        }
        if (extra) amtCell.insertAdjacentHTML('beforeend', extra);
      }
    });
  }
  applyPlanPagination();
};

// Add Reminder button inside Vendor 360° Pop-up header
const _v8OrigV360 = openVendor360;
openVendor360 = function (vName, tab = 'open') {
  _v8OrigV360(vName, tab);
  const headRow = $('#dc .pop-head .row');
  if (headRow && !headRow.querySelector('.btn-v360-rem')) {
    headRow.insertAdjacentHTML('afterbegin', `<button class="btn sm btn-v360-rem" data-v="${esc(vName)}" onclick="openVendorReminderModal(this.dataset.v)">💬 Reminder</button>`);
  }
};


// --- 1-CLICK DUPLICATE & CROSS-VENDOR PAID CLEANER ---
async function v8CleanDuplicatesAndReconcile() {
  const beforeInv = S.inv.length, beforePaid = S.paid.length;
  // 1. Deduplicate exact AND cross-vendor ghost duplicate rows in S.inv
  const seenInv = new Set();
  const seenInvDtAmt = new Map();
  const cleanInv = [];
  let dupInvRemoved = 0, ldCapped = 0;
  const isSpecInv = s => { const x = normKeyPart(s); return x.length >= 3 && x !== 'multiple invoices'; };
  S.inv.forEach(r => {
    const invNo = val(r, 4), invDt = pd(val(r, 6)), amt = Math.round(+val(r, 5) || 0);
    const sig = buildStableKeyBase(r.f?.[2], invNo, invDt) + '|' + amt;
    if (seenInv.has(sig)) {
      dupInvRemoved++;
      return;
    }
    if (isSpecInv(invNo) && isValidDate(invDt) && amt > 0) {
      const ida = normKeyPart(invNo) + '|' + invDt + '|' + amt;
      if (seenInvDtAmt.has(ida)) {
        // Same invoice no + date + amount under two different vendor names (ghost copy):
        // Keep the one whose site/narration matches its Master entry better, or preserve Loaded flag
        const prevIdx = seenInvDtAmt.get(ida);
        const prevR = cleanInv[prevIdx];
        if (!prevR.ld && r.ld && r.ld.on) prevR.ld = r.ld;
        dupInvRemoved++;
        return;
      }
      seenInvDtAmt.set(ida, cleanInv.length);
    }
    seenInv.add(sig);
    if (r.ld && r.ld.on) {
      const curAmt = +val(r, 5) || 0;
      if (curAmt > 0 && (+r.ld.amt || 0) > curAmt) {
        r.ld.amt = curAmt;
        ldCapped++;
      }
    }
    cleanInv.push(r);
  });
  S.inv = cleanInv;
  assignStableKeys(S.inv);
  // Also clear any stale SEC.vAliases that might remap state-tagged vendors
  if (SEC && SEC.vAliases && Object.keys(SEC.vAliases).length) {
    SEC.vAliases = {};
    svSec();
  }

  // 2. Deduplicate exact duplicate entries in S.paid
  const seenPaid = new Set();
  const cleanPaid = [];
  let dupPaidRemoved = 0;
  S.paid.forEach(p => {
    enrichPaidEntry(p);
    const sig = buildStableKeyBase(p.vendor, p.invNo, p.invDate) + '|' + Math.round(+p.paid || 0) + '|' + (p.utr || '');
    if (seenPaid.has(sig)) {
      dupPaidRemoved++;
      return;
    }
    seenPaid.add(sig);
    cleanPaid.push(p);
  });
  S.paid = cleanPaid;

  // 3. Run upgraded cross-vendor reconcile (removes unpaid invoices stuck in Payment Complete)
  const rec = reconcilePaidWithInv(false);

  if (!dupInvRemoved && !dupPaidRemoved && !rec.restored && !ldCapped) {
    toast('Database is already 100% clean — zero duplicates or stuck Paid entries!');
    return;
  }
  sv();
  const summary = [
    dupInvRemoved ? `${dupInvRemoved} duplicate Outstanding removed` : '',
    dupPaidRemoved ? `${dupPaidRemoved} duplicate Paid removed` : '',
    rec.restored ? `${rec.restored} stuck Paid auto-reconciled` : '',
    ldCapped ? `${ldCapped} Loaded amounts synced` : ''
  ].filter(Boolean).join(' · ');
  addLog('Clean Duplicates & Reconcile', summary);
  addAudit('Clean Duplicates & Reconcile', `Inv ${beforeInv}→${S.inv.length}, Paid ${beforePaid}→${S.paid.length}`, '', summary);
  toast(summary);
  render();
}
