/* =====================================================================
   V6 UPGRADE MODULE:
   1. GOOGLE SHEET LIVE AUTO-SYNC (Outstanding Sheet Link System)
   2. SMART FUZZY VENDOR DEDUPLICATION (MAG Transport / Transports / mag)
   3. ANY-COLUMN AUTO-LOADED TRANSFER (Google Sheet + Manual Excel)
   (100% Firebase Auth & Admin-UID Secured · Zero localStorage Caching)
   ===================================================================== */
const GS_DEF = { url: '', autoSync: true, intervalMin: 5, lastSync: '', lastHash: '', autoPayMove: false };
SEC.gsheet = Object.assign({}, GS_DEF, SEC.gsheet || {});
SEC.vAliases = (SEC.vAliases && typeof SEC.vAliases === 'object') ? SEC.vAliases : {};

let GS_TIMER = null, GS_SYNCING = false, PENDING_PAID_DIFF = null;

// --- 1. SMART FUZZY VENDOR NAME DEDUPLICATION ENGINE ---
function vFuzzyKey(name) {
  let s = String(name || '').toLowerCase().trim();
  if (!s) return '';
  s = s.replace(/&/g, ' and ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(m\s*s|ms)\s+/i, '');
  const stop = new Set(['pvt', 'private', 'ltd', 'limited', 'llp', 'inc', 'co', 'company', 'india']);
  const toks = s.split(' ').filter(t => t && !stop.has(t)).map(t => {
    if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us') && !t.endsWith('is')) {
      return t.slice(0, -1);
    }
    return t;
  });
  return toks.join('') || s.replace(/\s+/g, '');
}

function vEditDist(a, b) {
  if (a === b) return 0;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 2) return 99;
  const dp = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= lb; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[lb];
}

function vDisplayScore(name) {
  const s = String(name || '').trim();
  let sc = 0;
  if (/[A-Z]/.test(s) && /[a-z]/.test(s)) sc += 20; // Mixed case preferred over all-lower or all-upper
  if (/^[A-Z]/.test(s)) sc += 5;
  sc += Math.min(s.length, 40) * 0.1;
  return sc;
}

function extractVendorStateTag(name) {
  const s = String(name || '').toLowerCase();
  const tags = [
    ['mh', /(\(\s*mh\s*\)|[-–]\s*mh\b|\bmaharashtra\b|\bmah\b|\bmum\b|\bmumbai\b|\bpune\b)/i],
    ['tn', /(\(\s*tn\s*\)|[-–]\s*tn\b|\btamil\s*nadu\b|\bchennai\b)/i],
    ['hr', /(\(\s*hr\s*\)|[-–]\s*hr\b|\bharyana\b|\bgurgaon\b|\bgurugram\b)/i],
    ['up', /(\(\s*up\s*\)|[-–]\s*up\b|\buttar\s*pradesh\b)/i],
    ['ka', /(\(\s*ka\s*\)|[-–]\s*ka\b|\bkarnataka\b|\bkarantaka\b|\bbangalore\b|\bbengaluru\b|\bblr\b)/i],
    ['dl', /(\(\s*dl\s*\)|[-–]\s*dl\b|\bdelhi\b)/i],
    ['wb', /(\(\s*wb\s*\)|[-–]\s*wb\b|\bwest\s*bengal\b|\bkolkata\b)/i],
    ['gj', /(\(\s*gj\s*\)|[-–]\s*gj\b|\bgujarat\b|\bahmedabad\b)/i],
    ['hyd', /(\(\s*hyd\s*\)|[-–]\s*hyd\b|\bhyderabad\b|\btelangana\b)/i],
    ['gw', /(\(\s*gw\s*\)|[-–]\s*gw\b|\bguwahati\b)/i]
  ];
  for (const [code, rx] of tags) {
    if (rx.test(s)) return code;
  }
  return '';
}

function buildVendorCanonMap(extraNames = []) {
  const fMap = new Map(); // fuzzyKey -> canonicalName
  const tagMap = new Map(); // fuzzyKey -> stateTag
  const masterFks = new Set();

  // Pass 1: Register ALL Vendor Master entries first without cross-merging distinct Master vendors
  S.master.forEach(m => {
    const clean = String(m.v || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const fk = vFuzzyKey(clean);
    if (!fk) return;
    masterFks.add(fk);
    const target = (SEC.vAliases && SEC.vAliases[fk]) ? SEC.vAliases[fk] : clean;
    fMap.set(fk, target);
    tagMap.set(fk, extractVendorStateTag(target));
  });

  const findSafeTypoMatch = (fk, stTag) => {
    // Only allow single-character typo merge (maxD = 1) for long keys (>=10 chars), same first 4 chars, and IDENTICAL state/branch tag
    if (fk.length < 10) return null;
    for (const [ek, ev] of fMap.entries()) {
      if (ek.length >= 10 && ek.slice(0, 4) === fk.slice(0, 4)) {
        const eTag = tagMap.get(ek) || '';
        if (stTag !== eTag) continue; // NEVER merge (TN) into (MH) or (UP) into (HR)!
        if (vEditDist(fk, ek) <= 1) return ev;
      }
    }
    return null;
  };

  const register = (raw) => {
    const clean = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!clean) return clean;
    const fk = vFuzzyKey(clean);
    if (!fk) return clean;
    const stTag = extractVendorStateTag(clean);
    if (SEC.vAliases && SEC.vAliases[fk]) {
      fMap.set(fk, SEC.vAliases[fk]);
      tagMap.set(fk, extractVendorStateTag(SEC.vAliases[fk]));
      return SEC.vAliases[fk];
    }
    if (fMap.has(fk)) {
      if (!masterFks.has(fk) && vDisplayScore(clean) > vDisplayScore(fMap.get(fk))) {
        fMap.set(fk, clean);
        tagMap.set(fk, stTag);
      }
      return fMap.get(fk);
    }
    const typoMatch = findSafeTypoMatch(fk, stTag);
    if (typoMatch) {
      fMap.set(fk, typoMatch);
      tagMap.set(fk, extractVendorStateTag(typoMatch));
      return typoMatch;
    }
    fMap.set(fk, clean);
    tagMap.set(fk, stTag);
    return clean;
  };

  S.inv.forEach(r => register(r.f[2]));
  S.paid.forEach(p => register(p.r?.f?.[2]));
  extraNames.forEach(n => register(n));

  return {
    resolve(raw) {
      const clean = String(raw || '').replace(/\s+/g, ' ').trim();
      if (!clean) return '';
      const fk = vFuzzyKey(clean);
      if (SEC.vAliases && SEC.vAliases[fk]) return SEC.vAliases[fk];
      if (fMap.has(fk)) return fMap.get(fk);
      const stTag = extractVendorStateTag(clean);
      const typoMatch = findSafeTypoMatch(fk, stTag);
      if (typoMatch) {
        fMap.set(fk, typoMatch);
        tagMap.set(fk, extractVendorStateTag(typoMatch));
        return typoMatch;
      }
      fMap.set(fk, clean);
      tagMap.set(fk, stTag);
      return clean;
    }
  };
}

// Upgrade Master lookup in enr() to also match via fuzzy key
const _v6OrigEnr = enr;
enr = function () {
  MM = new Map();
  S.master.forEach(m => {
    MM.set(nk(m.v), m);
    const fk = vFuzzyKey(m.v);
    if (fk && !MM.has('fk:' + fk)) MM.set('fk:' + fk, m);
  });
  return S.inv.map((r, i) => {
    const m = MM.get(nk(r.f[2])) || MM.get('fk:' + vFuzzyKey(r.f[2]));
    const bs = parseBookingSite(val(r, 16));
    const n = nsite(val(r, 3)), ms = m && m.s.length ? m.s : null;
    const sites = bs ? [bs] : (ms ? (ms.length === 1 ? ms : n && ms.includes(n) ? [n] : ms) : (n ? [n] : ['Unassigned']));
    return {
      r, i, v: r.f[2], cat: r.cat || 'Uncategorized', sites,
      site: sites.length > 1 ? 'Multiple sites' : sites[0],
      bookingSite: bs || String(val(r, 16) || '').trim(),
      types: m && m.d.Type ? m.d.Type.split(' / ') : [],
      amt: +val(r, 5) || 0, od: odOf(r), cp: +val(r, 7) || 0, due: val(r, 8)
    };
  });
};

// Upgrade Vendor Master parsing & manual add to prevent fuzzy duplicates
const _v6OrigParseMas = parseMas;
parseMas = function (wb) {
  const raw = _v6OrigParseMas(wb);
  const canon = buildVendorCanonMap(raw.map(x => x.v));
  const mp = new Map();
  raw.forEach(m => {
    const cv = canon.resolve(m.v);
    const fk = vFuzzyKey(cv) || nk(cv);
    let e = mp.get(fk);
    if (!e) { e = { v: cv, s: [], d: {} }; mp.set(fk, e); }
    m.s.forEach(s => { if (s && !e.s.includes(s)) e.s.push(s); });
    Object.entries(m.d || {}).forEach(([k, v]) => {
      if (!v) return;
      const a = e.d[k] ? e.d[k].split(' / ') : [];
      v.split(' / ').forEach(x => { if (x && !a.includes(x)) a.push(x); });
      e.d[k] = a.join(' / ');
    });
  });
  return [...mp.values()];
};

// addM with Vendor ID duplicate check, merge & rename is handled in js/render.js

// 1-Click Duplicate Vendor Scanner & Merger (cleans existing Firebase data too)
async function scanAndMergeDuplicateVendors() {
  const groups = new Map();
  const collect = (raw) => {
    const c = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!c) return;
    const fk = vFuzzyKey(c);
    if (!fk) return;
    if (!groups.has(fk)) groups.set(fk, new Set());
    groups.get(fk).add(c);
  };
  S.master.forEach(m => collect(m.v));
  S.inv.forEach(r => collect(r.f[2]));
  S.paid.forEach(p => collect(p.r?.f?.[2]));
  S.utr.forEach(u => collect(u.v));

  const dups = [...groups.entries()].filter(([, set]) => set.size > 1);
  if (!dups.length) {
    toast('Zero duplicate vendor names found! Directory is clean.');
    return;
  }
  const canon = buildVendorCanonMap();
  const preview = dups.slice(0, 12).map(([, set]) => {
    const arr = [...set];
    const target = canon.resolve(arr[0]);
    const others = arr.filter(x => x !== target);
    return `• ${others.join(', ')}  →  ${target}`;
  }).join('\n') + (dups.length > 12 ? `\n...and ${dups.length - 12} more groups` : '');

  if (!await ask(`Found ${dups.length} duplicate vendor name group(s):\n\n${preview}\n\nMerge all duplicates into their canonical vendor names now?`)) return;

  let mergedInv = 0, mergedPaid = 0, mergedUtr = 0;
  S.inv.forEach(r => {
    const c = canon.resolve(r.f[2]);
    if (c && c !== r.f[2]) { r.f[2] = c; mergedInv++; }
  });
  assignStableKeys(S.inv);
  S.paid.forEach(p => {
    if (p.r && p.r.f && p.r.f[2]) {
      const c = canon.resolve(p.r.f[2]);
      if (c && c !== p.r.f[2]) { p.r.f[2] = c; mergedPaid++; }
    }
  });
  S.utr.forEach(u => {
    if (u.v) {
      const c = canon.resolve(u.v);
      if (c && c !== u.v) { u.v = c; mergedUtr++; }
    }
  });
  // Deduplicate S.master
  const mMap = new Map();
  S.master.forEach(m => {
    const cv = canon.resolve(m.v);
    const fk = vFuzzyKey(cv) || nk(cv);
    let e = mMap.get(fk);
    if (!e) { e = { v: cv, s: [], d: {} }; mMap.set(fk, e); }
    m.s.forEach(s => { if (s && !e.s.includes(s)) e.s.push(s); });
    Object.entries(m.d || {}).forEach(([k, v]) => { if (v && !e.d[k]) e.d[k] = v; });
  });
  S.master = [...mMap.values()];
  sv(); LS.s('master', S.master); LS.s('utr', S.utr);
  addLog('Merged Duplicate Vendors', `${dups.length} groups (${mergedInv} inv, ${mergedPaid} paid, ${mergedUtr} UTR)`);
  toast(`Merged ${dups.length} duplicate vendor group(s) successfully!`);
  render();
}

// --- 2. ANY-COLUMN AUTO-LOADED DETECTOR + FUZZY VENDOR IN parseOut ---
const LOADED_PAT = /(payment\s*loaded|uploaded\s*in\s*bulk|\buploaded\b|\bloaded\b|in\s*bank\s*queue|cms\s*uploaded|payment\s*uploaded|bank\s*loaded|loaded\s*for\s*payment)/i;

function extractDateFromNote(txt) {
  const s = String(txt || '');
  let m = s.match(/(\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4})/);
  if (m) { const d = pdUtr(m[1]); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d; }
  m = s.match(/(\d{1,2}[-\/ ][A-Za-z]{3}[a-z]*[-\/ ,]*\d{2,4})/);
  if (m) { const d = pd(m[1]); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d; }
  m = s.match(/(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  return TODAY;
}

function detectLoadedInRawRow(rawRow, skipIdxs) {
  for (let c = 0; c < rawRow.length; c++) {
    if (skipIdxs.has(c)) continue;
    const cell = String(rawRow[c] == null ? '' : rawRow[c]).trim();
    if (!cell || cell.length > 160) continue;
    if (LOADED_PAT.test(cell)) {
      const dt = extractDateFromNote(cell);
      const batch = /bulk/i.test(cell) ? ('Bulk Uploaded ' + fd(dt)) : ('Sheet Loaded ' + fd(dt));
      return { on: true, dt, batch, note: cell };
    }
  }
  return null;
}

parseOut = function (wb) {
  const out = [];
  const rawNames = [];
  for (const sn of wb.SheetNames) {
    const R = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
    let h = -1;
    for (let i = 0; i < Math.min(R.length, 40); i++) {
      const j = R[i].map(x => String(x).toLowerCase()).join('|');
      if (j.includes('vendor name') && (j.includes('invoice no') || j.includes('invoice number'))) { h = i; break; }
    }
    if (h < 0) continue;
    const H = R[h].map(x => String(x).toLowerCase().replace(/\s+/g, ' ').trim());
    const ix = COLS.map((c, idx) => {
      if (idx === 4) return H.findIndex(x => x.includes('invoice no') || x.includes('invoice number'));
      if (idx === 16) return H.findIndex(x => x.includes('booking site') || x.includes('invoice booking') || x.includes('invoice site') || x === 'site');
      return H.findIndex(x => x.includes(c[2]));
    });
    const skipIdxs = new Set([ix[2], ix[4], ix[16]].filter(x => x >= 0)); // Skip Vendor Name, Invoice No & Booking Site when scanning for loaded text
    let cat = '';
    const ws = wb.Sheets[sn];
    for (let i = h + 1; i < R.length; i++) {
      const r = R[i];
      const f = COLS.map((c, j) => {
        const v = ix[j] < 0 ? '' : r[ix[j]];
        if (j === 4) {
          const cell = (ix[j] >= 0 && ws) ? ws[XLSX.utils.encode_cell({ r: i, c: ix[j] })] : null;
          return invNoAsText(v, cell);
        }
        if (c[1] === 'd') return pd(v);
        if (c[1] === 'n') { const x = parseFloat(String(v).replace(/,/g, '')); return v === '' || isNaN(x) ? '' : x; }
        return String(v).trim();
      });
      if (f[2] && !f[4] && f[5] === '') cat = f[2];
      if (!f[2] || !f[4] || f[5] === '' || /^(grand\s*)?(sub-?\s*)?total\b/i.test(f[2].trim())) continue;
      rawNames.push(f[2]);
      const autoLd = detectLoadedInRawRow(r, skipIdxs);
      if (autoLd) autoLd.amt = +f[5] || 0;
      out.push({ f, cat, ed: {}, _autoLd: autoLd });
    }
  }
  // Canonicalize vendor names to prevent duplicates (MAG Transport / MAG Transports / mag transport)
  const canon = buildVendorCanonMap(rawNames);
  let dedupCount = 0;
  out.forEach(r => {
    const resolved = canon.resolve(r.f[2]);
    if (resolved && resolved !== r.f[2]) {
      r.f[2] = resolved;
      dedupCount++;
    }
  });
  assignStableKeys(out);
  out._dedupCount = dedupCount;
  return out;
};

function computeRowsHash(rows) {
  const str = rows.map(r => r.k + '|' + (r.f[5] || 0) + '|' + (r.f[15] || '') + '|' + (r.f[16] || '') + '|' + (r._autoLd ? r._autoLd.note : '')).sort().join('\n');
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
  return (h >>> 0).toString(36) + '_' + rows.length;
}

function openDiffPreviewModal(addList, oldCount, newCount, sourceName, unmappedVendors = []) {
  return new Promise(resolve => {
    const missingCnt = addList.filter(x => x.reason === 'missing').length;
    const vanishRatio = oldCount ? (missingCnt / oldCount) : 0;
    const rowRatio = oldCount ? (newCount / oldCount) : 1;
    const guardTriggered = oldCount > 0 && (vanishRatio > 0.20 || rowRatio < 0.50);
    const totalDiffAmt = addList.reduce((s, x) => s + (+x.paid || 0), 0);

    const warnHtml = guardTriggered ? `
      <div class="card" style="border-left:4px solid var(--bad);background:var(--bad-bg);padding:12px 14px;margin-bottom:12px">
        <b style="color:var(--bad)">⚠ SAFETY GUARD TRIGGERED — LARGE DATA DROP DETECTED</b>
        <p class="note" style="color:var(--ink);margin:4px 0 8px">
          ${missingCnt} of ${oldCount} previous invoices (${(vanishRatio * 100).toFixed(1)}%) disappeared, and new sheet has ${newCount} rows (${(rowRatio * 100).toFixed(1)}% of previous).
          Make sure you uploaded the COMPLETE Outstanding Sheet. Type <b>CONFIRM</b> below to unlock.
        </p>
        <input id="diffGuardIn" type="text" placeholder="Type CONFIRM to proceed" autocomplete="off" style="max-width:260px">
      </div>` : '';

    const unmappedHtml = unmappedVendors.length ? `
      <div class="card" style="border-left:4px solid var(--amb);padding:10px 12px;margin-bottom:12px;background:var(--amb-bg)">
        <b>${unmappedVendors.length} vendor(s) not found in Vendor Master:</b>
        <div class="note" style="color:var(--ink);margin-top:4px">${unmappedVendors.slice(0, 12).map(esc).join(', ')}${unmappedVendors.length > 12 ? ` (+${unmappedVendors.length - 12} more)` : ''}</div>
      </div>` : '';

    const rowsHtml = addList.map((item, idx) => {
      const r = item.r;
      const v = r.f[2] || '';
      const invNo = val(r, 4) || '';
      const invDt = fd(val(r, 6)) || '—';
      const reasonBadge = item.reason === 'missing'
        ? '<span class="pill bad">Missing</span>'
        : '<span class="pill amb">Amount Reduced</span>';
      return `<tr>
        <td><input type="checkbox" class="diff-chk" data-idx="${idx}"></td>
        <td><b>${esc(v)}</b></td>
        <td>${esc(invNo)}</td>
        <td style="white-space:nowrap">${esc(invDt)}</td>
        <td class="num"><b>${inr(item.paid)}</b></td>
        <td>${reasonBadge}</td>
        <td>
          <select class="diff-choice" data-idx="${idx}" style="padding:4px 8px;font-size:12px">
            <option value="keep" selected>Keep Outstanding</option>
            <option value="paid">Mark Paid</option>
            <option value="drop">Remove (Not Paid)</option>
          </select>
        </td>
      </tr>`;
    }).join('');

    modal(`
      <div class="pop-head">
        <div>
          <div class="pop-title">Review Invoices Missing / Reduced — ${esc(sourceName)}</div>
          <p class="note" style="margin:2px 0 0">${addList.length} invoice(s) worth <b>${inr(totalDiffAmt)}</b>. Default is <b>Keep Outstanding</b> — nothing moves to Paid until you explicitly choose <b>Mark Paid</b>.</p>
        </div>
        <div class="row" style="margin:0">
          <button type="button" class="btn xs pri" id="diffSelAll">Select All as Paid</button>
          <button type="button" class="btn xs" id="diffSelNone">Select None (Keep All)</button>
        </div>
      </div>
      ${warnHtml}
      ${unmappedHtml}
      <div class="tw" style="max-height:46vh;margin-bottom:14px">
        <table>
          <thead><tr><th style="width:32px">Paid?</th><th>Vendor</th><th>Invoice No.</th><th>Invoice Date</th><th class="num">Amount</th><th>Reason</th><th>Decision</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="row-between" style="margin:0">
        <span class="note" id="diffSelSummary">0 selected to Mark Paid · ${addList.length} kept Outstanding</span>
        <div class="row" style="margin:0">
          <button type="button" class="btn" id="diffCancel">Cancel Upload</button>
          <button type="button" class="btn pri" id="diffConfirm" ${guardTriggered ? 'disabled' : ''}>${IC.check} Apply Choices</button>
        </div>
      </div>
    `, true);

    const syncRow = (idx, mode) => {
      const chk = $(`.diff-chk[data-idx="${idx}"]`);
      const sel = $(`.diff-choice[data-idx="${idx}"]`);
      if (chk) chk.checked = (mode === 'paid');
      if (sel) sel.value = mode;
      updateSummary();
    };
    const updateSummary = () => {
      let paidCnt = 0, dropCnt = 0;
      $$('.diff-choice').forEach(s => { if (s.value === 'paid') paidCnt++; else if (s.value === 'drop') dropCnt++; });
      const keepCnt = addList.length - paidCnt - dropCnt;
      const sumEl = $('#diffSelSummary');
      if (sumEl) sumEl.textContent = `${paidCnt} Mark Paid · ${keepCnt} Keep Outstanding${dropCnt ? ` · ${dropCnt} Remove` : ''}`;
    };
    $$('.diff-chk').forEach(c => { c.onchange = () => syncRow(c.dataset.idx, c.checked ? 'paid' : 'keep'); });
    $$('.diff-choice').forEach(s => { s.onchange = () => syncRow(s.dataset.idx, s.value); });
    $('#diffSelAll').onclick = () => addList.forEach((_, idx) => syncRow(idx, 'paid'));
    $('#diffSelNone').onclick = () => addList.forEach((_, idx) => syncRow(idx, 'keep'));
    if (guardTriggered) {
      const gin = $('#diffGuardIn'), btn = $('#diffConfirm');
      gin.oninput = () => { btn.disabled = gin.value.trim() !== 'CONFIRM'; };
    }
    $('#diffCancel').onclick = () => { closeModal(); resolve(null); };
    $('#dlg').oncancel = () => resolve(null);
    $('#diffConfirm').onclick = () => {
      const decisions = new Map();
      $$('.diff-choice').forEach(s => decisions.set(+s.dataset.idx, s.value));
      closeModal();
      resolve(decisions);
    };
  });
}

// Unified ingestion for BOTH Manual Upload AND Google Sheet Auto-Sync (Zero Silent Paid Moves)
async function ingestOutRows(rows, sourceName, opts = {}) {
  const { isAuto = false, hash = '' } = opts;
  if (!rows.length) {
    if (!isAuto) toast('No invoice rows found. Sheet needs Vendor Name & Invoice No.');
    return false;
  }
  assignStableKeys(S.inv);
  assignStableKeys(rows);

  const prevLoaded = new Map(S.inv.filter(r => r.ld && r.ld.on).map(r => [r.k, r.ld]));
  const old = new Map(S.inv.map(r => [r.k, r]));
  const nw = new Map(rows.map(r => [r.k, r]));

  // Secondary index on incoming rows by (invNo + invDate + amt) so vendor-name corrections
  // (e.g. D.M.Source Exim (MH) -> (TN), or Alliance Biotech (CR) -> Alliance Biotech) are updated seamlessly instead of flagged Missing!
  const isSpecificInv = s => { const x = normKeyPart(s); return x.length >= 2 && x !== 'multiple invoices'; };
  const nwByInvDtAmt = new Map();
  const nwByInvDt = new Map();
  rows.forEach(r => {
    const invN = normKeyPart(r.f[4]);
    const invDt = pd(r.f[6]);
    const amt = Math.round(+r.f[5] || 0);
    if (isSpecificInv(invN) && isValidDate(invDt)) {
      const sig = invN + '|' + invDt + '|' + amt;
      if (!nwByInvDtAmt.has(sig)) nwByInvDtAmt.set(sig, []);
      nwByInvDtAmt.get(sig).push(r);
      const sig2 = invN + '|' + invDt;
      if (!nwByInvDt.has(sig2)) nwByInvDt.set(sig2, []);
      nwByInvDt.get(sig2).push(r);
    }
  });

  const renamedOldToNew = new Map(); // newRow.k -> oldRow (to carry over edits & Loaded state)
  const claimedNew = new Set();
  const add = [];
  let renamedCnt = 0;

  old.forEach((o, k) => {
    let n = nw.get(k);
    if (!n) {
      const oInv = normKeyPart(val(o, 4));
      const oDt = pd(val(o, 6));
      const oAmt = Math.round(+val(o, 5) || 0);
      if (isSpecificInv(oInv) && isValidDate(oDt)) {
        // First try unclaimed new rows with same invNo + invDate + amt (vendor renamed)
        const allAmtMatches = nwByInvDtAmt.get(oInv + '|' + oDt + '|' + oAmt) || [];
        const freshCands = allAmtMatches.filter(r => !old.has(r.k) && !claimedNew.has(r.k));
        if (freshCands.length >= 1) {
          n = freshCands[0];
          claimedNew.add(n.k);
          renamedOldToNew.set(n.k, o);
          renamedCnt++;
        } else if (allAmtMatches.length >= 1) {
          // The incoming sheet ALREADY has this exact invoice (invNo + invDate + amt) under the corrected vendor name
          // (which was already in S.inv as a duplicate from an earlier Keep Outstanding sync).
          // Silently drop this stale old-vendor ghost row instead of flagging it Missing!
          n = allAmtMatches[0];
          if (!renamedOldToNew.has(n.k)) renamedOldToNew.set(n.k, o);
          renamedCnt++;
        } else {
          // Check same invNo + invDate with reduced amount & similar vendor prefix
          const cands2 = (nwByInvDt.get(oInv + '|' + oDt) || []).filter(r => !claimedNew.has(r.k) && normKeyPart(r.f[2]).slice(0, 6) === normKeyPart(o.f[2]).slice(0, 6));
          if (cands2.length === 1) {
            n = cands2[0];
            claimedNew.add(n.k);
            renamedOldToNew.set(n.k, o);
            renamedCnt++;
          }
        }
      }
    }
    if (!n) {
      add.push({ r: o, at: TODAY, kind: 'Full', paid: +val(o, 5) || 0, reason: 'missing' });
    } else {
      const d = (+val(o, 5) || 0) - (+n.f[5] || 0);
      const oldDue = pd(val(o, 8)), newDue = pd(n.f[8]);
      if (d > 1) {
        add.push({ r: o, newR: n, at: TODAY, kind: 'Part', paid: d, reason: 'amount reduced' });
      } else if (oldDue && newDue && oldDue !== newDue) {
        add.push({ r: o, newR: n, at: TODAY, kind: 'DateChanged', paid: +val(o, 5) || 0, reason: 'date-changed' });
      }
    }
  });

  // Detect unmapped vendors in Master
  const masterKeys = new Set(S.master.flatMap(m => [nk(m.v), 'fk:' + vFuzzyKey(m.v)]));
  const unmappedVendors = S.master.length
    ? [...new Set(rows.filter(r => !masterKeys.has(nk(r.f[2])) && !masterKeys.has('fk:' + vFuzzyKey(r.f[2]))).map(r => r.f[2]))].sort()
    : [];

  let autoLdCnt = 0;
  rows.forEach(n => {
    const o = old.get(n.k) || renamedOldToNew.get(n.k);
    if (o) {
      n.ed = Object.assign({}, o.ed || {});
      delete n.ed[2]; // Always keep fresh Vendor Name from sheet
      if (n.f[16]) delete n.ed[16]; // Always keep fresh Booking Site from sheet when present
      if (o.gst != null) n.gst = o.gst;
      if (o.tdsRate != null) n.tdsRate = o.tdsRate;
      if (o.tdsAmt != null) n.tdsAmt = o.tdsAmt;
      if (o.netPayable != null) n.netPayable = o.netPayable;
      if (Array.isArray(o.utrs) && o.utrs.length) n.utrs = o.utrs;
    }
    const prevLd = prevLoaded.get(n.k) || (o && o.ld && o.ld.on ? o.ld : null);
    if (n._autoLd) {
      n.ld = Object.assign({ by: (CUR_USER && CUR_USER.email) || 'sheet', approvedBy: '', approvedAt: '' }, n._autoLd);
      autoLdCnt++;
    } else if (prevLd) {
      n.ld = Object.assign({}, prevLd);
      const curAmt = +n.f[5] || 0;
      if (curAmt > 0 && (+n.ld.amt || 0) > curAmt) n.ld.amt = curAmt;
    }
    delete n._autoLd;
  });

  // Save rollback snapshot BEFORE mutating S.inv / S.paid (3.1 Version History)
  if (S.inv.length && typeof pushUploadVersion === 'function') {
    pushUploadVersion(S.asof.split('|')[0] || 'Previous Snapshot', S.inv, `${S.inv.length} rows before ${sourceName}`);
  }

  let movedPaidCnt = 0, keptOutCnt = 0, droppedCnt = 0;
  const finalRows = [...rows];
  const finalKeys = new Set(finalRows.map(r => r.k));

  if (old.size && add.length) {
    if (isAuto) {
      // Requirement C: Auto-sync MUST NEVER move invoices to Paid silently
      PENDING_PAID_DIFF = { items: add, oldCount: old.size, newCount: rows.length, sourceName };
      // Store unresolved Missing/Changed rows in Reconciliation Approval queue (Quality tab)
      // WITHOUT duplicating them into active S.inv so Outstanding totals are never double-counted (Req 9)
      if (typeof buildReconQueueFromDiff === 'function') {
        const qAdded = buildReconQueueFromDiff(add, rows, old, sourceName);
        if (qAdded) keptOutCnt += qAdded;
      } else {
        add.forEach(item => {
          if (item.reason === 'missing' && !finalKeys.has(item.r.k)) {
            finalRows.push(item.r);
            finalKeys.add(item.r.k);
            keptOutCnt++;
          }
        });
      }
    } else {
      if (typeof openBulkReviewWorkbench === 'function') {
        const wbRes = await openBulkReviewWorkbench({
          addList: add,
          oldRows: S.inv,
          newRows: rows,
          sourceName,
          unmappedVendors,
          renamedOldToNew
        });
        if (!wbRes) {
          toast('Upload cancelled — nothing changed');
          return false;
        }
        // Apply decisions returned from v10 Bulk Review Workbench
        const paidRowsThisBatch = [];
        add.forEach((item, idx) => {
          const decObj = wbRes.decisions.get(idx) || { action: 'keep', utr: '', payDate: TODAY, verified: false };
          if (decObj.action === 'paid' && decObj.verified && decObj.utr && decObj.payDate) {
            const entry = makePaidEntry(item.r, item.kind, item.paid, decObj.payDate, decObj.utr);
            entry.vStatus = 'Verified';
            if (decObj.utr) entry.utrs = [{ utr: decObj.utr, dt: decObj.payDate, amt: item.paid, mode: 'BANK' }];
            S.paid.unshift(entry);
            paidRowsThisBatch.push(entry);
            addAudit('Marked Paid (Bulk Review)', `${entry.vendor} · ${entry.invNo}`, 'Outstanding (' + inr(entry.origAmt) + ')', `Payment Complete (${inr(entry.paid)}) · Ref: ${decObj.utr} · Date: ${decObj.payDate}`);
            movedPaidCnt++;
          } else if (decObj.action === 'drop') {
            addAudit('Removed Stale Row (Bulk Review)', `${item.r.f[2]} · ${val(item.r, 4)}`, 'Outstanding (' + inr(item.paid) + ')', 'Removed');
            droppedCnt++;
          } else if (item.reason === 'missing' || item.reason === 'amount reduced' || item.reason === 'date-changed') {
            // Unresolved rows go to Quality -> Reconciliation Approval queue, never double-counted in S.inv (Req 9)
            if (typeof enqueueSingleReconItem === 'function') {
              enqueueSingleReconItem(item, rows, old, sourceName);
              keptOutCnt++;
            } else if (item.reason === 'missing' && !finalKeys.has(item.r.k)) {
              item.r.vStatus = 'Needs Verification';
              finalRows.push(item.r);
              finalKeys.add(item.r.k);
              keptOutCnt++;
            }
          }
        });
        if (wbRes.recordBulkHistory && paidRowsThisBatch.length) {
          wbRes.recordBulkHistory(paidRowsThisBatch);
        }
      } else {
        const decisions = await openDiffPreviewModal(add, old.size, rows.length, sourceName, unmappedVendors);
        if (decisions === null) {
          toast('Upload cancelled — nothing changed');
          return false;
        }
        add.forEach((item, idx) => {
          const dec = decisions.get(idx) || 'keep';
          if (dec === 'paid') {
            const entry = makePaidEntry(item.r, item.kind, item.paid, TODAY, '');
            S.paid.unshift(entry);
            addAudit('Marked Paid (Upload Diff)', `${entry.vendor} · ${entry.invNo}`, 'Outstanding (' + inr(entry.origAmt) + ')', 'Payment Complete (' + inr(entry.paid) + ')');
            movedPaidCnt++;
          } else if (dec === 'drop') {
            addAudit('Removed Stale Row (Upload Diff)', `${item.r.f[2]} · ${val(item.r, 4)}`, 'Outstanding (' + inr(item.paid) + ')', 'Removed');
            droppedCnt++;
          } else if (item.reason === 'missing' && !finalKeys.has(item.r.k)) {
            item.r.vStatus = 'Needs Verification';
            finalRows.push(item.r);
            finalKeys.add(item.r.k);
            keptOutCnt++;
          }
        });
      }
    }
  } else if (!isAuto && unmappedVendors.length) {
    toast(`${unmappedVendors.length} vendor(s) not found in Vendor Master — check Quality tab`);
  }

  S.inv = finalRows;
  S.asof = sourceName + '|' + TODAY;

  // Requirement E: Auto-reconcile Payment Complete entries without UTR that reappeared
  const rec = reconcilePaidWithInv(true);

  if (hash && SEC.gsheet) {
    SEC.gsheet.lastHash = hash;
    SEC.gsheet.lastSync = new Date().toLocaleString('en-IN');
    svSec();
  }
  SEL.clear();
  sv();
  LS.s('asof', S.asof);

  const parts = [rows.length + ' invoices synced'];
  if (autoLdCnt) parts.push(autoLdCnt + ' auto-loaded');
  if (rows._dedupCount) parts.push(rows._dedupCount + ' duplicate names unified');
  if (movedPaidCnt) parts.push(movedPaidCnt + ' marked Paid');
  if (renamedCnt) parts.push(renamedCnt + ' vendor names updated');
  if (keptOutCnt) parts.push(keptOutCnt + ' kept Outstanding');
  if (droppedCnt) parts.push(droppedCnt + ' removed');
  if (rec.restored) parts.push(rec.restored + ' restored from Paid');
  if (rec.review) parts.push(rec.review + ' flagged Needs Review');
  addLog(isAuto ? 'Google Sheet Auto-Sync' : 'Outstanding Uploaded', `${sourceName} (${parts.join(' · ')})`);
  addAudit(isAuto ? 'Google Sheet Auto-Sync' : 'Outstanding Uploaded', sourceName, old.size + ' rows', parts.join(' · '));
  if (!rec.restored) toast(parts.join(' · '));
  render();
  return true;
}

// Replace upOut cleanly to use unified ingestOutRows
upOut = async function (e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const rows = parseOut(await readWB(f));
    await ingestOutRows(rows, f.name, { isAuto: false });
  } catch (err) {
    toast('Could not read this file');
  }
};

// --- 3. GOOGLE SHEET LIVE LINK & AUTO-SYNC ENGINE ---
function buildGSheetFetchUrls(rawUrl) {
  const u = String(rawUrl || '').trim();
  if (!u) return [];
  // Case 1: Google Apps Script Web App URL or Published CSV/XLSX URL
  if (/script\.google\.com\/macros/i.test(u) || /\/pub\?/i.test(u) || /output=(csv|xlsx)/i.test(u) || /format=(csv|xlsx)/i.test(u)) {
    return [{ url: u, type: /output=xlsx|format=xlsx/i.test(u) ? 'xlsx' : 'auto' }];
  }
  // Case 2: Standard Google Sheet URL (/spreadsheets/d/<ID>/...)
  const m = u.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) {
    const id = m[1];
    const gidM = u.match(/[?&#]gid=(\d+)/);
    const gidQ = gidM ? `&gid=${gidM[1]}` : '';
    return [
      { url: `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, type: 'xlsx' },
      { url: `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv${gidQ}`, type: 'csv' },
      { url: `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gidQ}`, type: 'csv' }
    ];
  }
  return [{ url: u, type: 'auto' }];
}

async function fetchGoogleSheetWorkbook(rawUrl, signal) {
  const candidates = buildGSheetFetchUrls(rawUrl);
  let lastErr = null;
  for (const c of candidates) {
    if (signal && signal.aborted) {
      const ae = new Error('Aborted'); ae.name = 'AbortError'; throw ae;
    }
    try {
      const sep = c.url.includes('?') ? '&' : '?';
      const res = await fetch(c.url + sep + '_cb=' + Date.now(), { mode: 'cors', redirect: 'follow', signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) throw new Error('Sheet is private or not published (HTML login page returned)');
      if (c.type === 'xlsx' || ct.includes('spreadsheetml') || ct.includes('octet-stream')) {
        const buf = await res.arrayBuffer();
        return XLSX.read(buf, { type: 'array' });
      }
      const txt = await res.text();
      const trimmed = txt.trim();
      if (trimmed.startsWith('<')) throw new Error('Sheet requires public link or Publish-to-Web');
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        const jData = JSON.parse(trimmed);
        if (jData && jData.error) {
          throw new Error('Apps Script: ' + jData.error + ' (check ?key= parameter in URL)');
        }
        if (jData && Array.isArray(jData.sheets) && jData.sheets.length) {
          const wb = XLSX.utils.book_new();
          const used = new Set();
          jData.sheets.forEach((sh, idx) => {
            if (!sh || !Array.isArray(sh.rows) || !sh.rows.length) return;
            let nm = String(sh.name || ('Sheet' + (idx + 1))).replace(/[:\\/?*[\]]/g, '_').slice(0, 28) || ('Sheet' + (idx + 1));
            let finalNm = nm, k = 2;
            while (used.has(finalNm)) { finalNm = nm.slice(0, 25) + '_' + k++; }
            used.add(finalNm);
            XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sh.rows), finalNm);
          });
          if (wb.SheetNames.length) return wb;
        }
        const arr = Array.isArray(jData) ? jData : (Array.isArray(jData.data) ? jData.data : Array.isArray(jData.rows) ? jData.rows : null);
        if (arr && arr.length) {
          const wb = XLSX.utils.book_new();
          const ws = Array.isArray(arr[0]) ? XLSX.utils.aoa_to_sheet(arr) : XLSX.utils.json_to_sheet(arr);
          XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
          return wb;
        }
        throw new Error('Apps Script JSON returned no readable sheet rows');
      }
      return XLSX.read(txt, { type: 'string', raw: true });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      lastErr = e;
    }
  }
  throw lastErr || new Error('Could not fetch Google Sheet');
}

async function syncGoogleSheet(manual = false) {
  const sid = SESSION_ID;
  if (!isSessionActive(sid) || CUR_USER.role !== 'admin') {
    if (manual) toast('Only Admin can sync Google Sheet');
    return;
  }
  const cfg = SEC.gsheet || GS_DEF;
  if (!cfg.url) {
    if (manual) openGSheetModal();
    return;
  }
  if (GS_SYNCING) return;
  GS_SYNCING = true;
  updateGSheetUI('sync');
  try {
    const wb = await fetchGoogleSheetWorkbook(cfg.url, SESSION_ABORT.signal);
    if (!isSessionActive(sid)) return;
    const rows = parseOut(wb);
    if (!rows.length) throw new Error('No valid invoice rows found in Google Sheet');
    const hash = computeRowsHash(rows);
    if (!manual && cfg.lastHash && hash === cfg.lastHash) {
      SEC.gsheet.lastSync = new Date().toLocaleString('en-IN');
      updateGSheetUI('ok');
      return;
    }
    await ingestOutRows(rows, 'Google Sheet (Live)', { isAuto: !manual, hash });
    if (!isSessionActive(sid)) return;
    updateGSheetUI('ok');
  } catch (err) {
    if ((err && err.name === 'AbortError') || !isSessionActive(sid)) return;
    updateGSheetUI('err', err.message);
    if (manual) {
      toast('Google Sheet Sync failed: ' + err.message);
    }
  } finally {
    if (sid === SESSION_ID) GS_SYNCING = false;
  }
}

function startGSheetAutoTimer() {
  clearInterval(GS_TIMER);
  if (!CUR_USER || CUR_USER.role !== 'admin') return;
  const cfg = SEC.gsheet || GS_DEF;
  if (cfg.url && cfg.autoSync && (+cfg.intervalMin || 0) > 0) {
    GS_TIMER = setInterval(() => {
      if (!document.hidden && CUR_USER && CUR_USER.role === 'admin') syncGoogleSheet(false);
    }, Math.max(1, +cfg.intervalMin) * 60 * 1000);
  }
}

function openGSheetModal() {
  const cfg = Object.assign({}, GS_DEF, SEC.gsheet || {});
  modal(`
    <h3>🔗 Google Sheet Live Auto-Sync (Outstanding Sheet)</h3>
    <p class="note" style="margin-bottom:12px">Link your Google Sheet so any update in the sheet automatically syncs to your Vendor Payment Planner — including <b>Fuzzy Duplicate Vendor Merge</b> and <b>Auto-Loaded Tab Transfer</b>.</p>
    <div class="fg" style="grid-template-columns:1fr">
      <label>Google Sheet URL (Published CSV / XLSX Link, Shared Sheet Link, or Apps Script URL)
        <input id="gsUrlIn" type="text" value="${esc(cfg.url)}" placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv">
      </label>
    </div>
    <div class="fg">
      <label>Auto-Sync Interval (Minutes)
        <input id="gsIntIn" type="number" min="1" max="120" value="${esc(cfg.intervalMin || 5)}">
      </label>
      <label>Auto-Sync Status
        <select id="gsAutoIn">
          <option value="1" ${cfg.autoSync ? 'selected' : ''}>Enabled (Auto-check for updates)</option>
          <option value="0" ${!cfg.autoSync ? 'selected' : ''}>Manual Only (Sync on button click)</option>
        </select>
      </label>
      <div style="grid-column:1/-1;font-size:12px;color:var(--ok);background:var(--ok-bg);padding:8px 10px;border-radius:8px">
        <b>Safe Mode Active:</b> Auto-sync never moves invoices to Payment Complete silently. Any missing/reduced invoices always appear in a Review Banner for your confirmation.
      </div>
    </div>
    <div class="card" style="padding:10px 12px;background:var(--card-alt);margin-bottom:14px;font-size:12px">
      <b>Quick Setup Tip (For .XLSX files in Google Sheets):</b><br>
      1. Open your Outstanding Sheet in Google Sheets → click <b>File → Save as Google Sheets</b> (so it converts from <code>.XLSX</code> to native Google Sheet).<br>
      2. Click <b>File → Share → Publish to web</b> → choose <b>Comma-separated values (.csv)</b> (or <b>Microsoft Excel (.xlsx)</b> for all tabs) → click <b>Publish</b> → copy that link and paste it above!
    </div>
    <div class="row-between" style="margin:0">
      <span class="note">${cfg.lastSync ? 'Last synced: ' + esc(cfg.lastSync) : 'Not synced yet'}</span>
      <div class="row" style="margin:0">
        ${cfg.url ? `<button class="btn sm bad" onclick="unlinkGSheet()">Unlink</button>` : ''}
        <button class="btn sm" onclick="closeModal()">Cancel</button>
        <button class="btn sm pri" onclick="saveGSheetCfg(true)">${IC.check} Save &amp; Sync Now</button>
      </div>
    </div>
  `, false);
}

async function saveGSheetCfg(syncNow = false) {
  const url = ($('#gsUrlIn')?.value || '').trim();
  const intervalMin = Math.max(1, +($('#gsIntIn')?.value || 5));
  const autoSync = ($('#gsAutoIn')?.value || '1') === '1';
  const autoPayMove = false;
  SEC.gsheet = Object.assign({}, GS_DEF, SEC.gsheet || {}, { url, intervalMin, autoSync, autoPayMove });
  svSec();
  closeModal();
  startGSheetAutoTimer();
  updateGSheetUI(url ? 'idle' : 'off');
  addLog('Google Sheet Config Updated', url ? 'Linked (' + intervalMin + 'm)' : 'Unlinked');
  if (syncNow && url) await syncGoogleSheet(true);
  else toast('Google Sheet settings saved');
}

function unlinkGSheet() {
  SEC.gsheet = Object.assign({}, GS_DEF);
  svSec();
  clearInterval(GS_TIMER);
  closeModal();
  updateGSheetUI('off');
  toast('Google Sheet unlinked');
}

function updateGSheetUI(state = 'idle', tip = '') {
  const hdr = $('.hdr-actions');
  if (!hdr) return;
  let btn = $('#gsSyncBtn'), cfgBtn = $('#gsCfgBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'gsSyncBtn';
    btn.className = 'btn sm adm-only';
    btn.onclick = () => (SEC.gsheet && SEC.gsheet.url) ? syncGoogleSheet(true) : openGSheetModal();
    hdr.prepend(btn);
  }
  if (!cfgBtn) {
    cfgBtn = document.createElement('button');
    cfgBtn.id = 'gsCfgBtn';
    cfgBtn.className = 'btn sm adm-only';
    cfgBtn.title = 'Configure Google Sheet Auto-Sync Link';
    cfgBtn.innerHTML = '⚙ GSheet';
    cfgBtn.onclick = openGSheetModal;
    hdr.insertBefore(cfgBtn, btn.nextSibling);
  }
  const linked = !!(SEC.gsheet && SEC.gsheet.url);
  if (!linked) {
    btn.innerHTML = '🔗 Link GSheet';
    btn.title = 'Connect your Outstanding Google Sheet for Auto-Sync';
    cfgBtn.style.display = 'none';
  } else {
    cfgBtn.style.display = '';
    if (state === 'sync') btn.innerHTML = '⟳ Syncing Sheet...';
    else if (state === 'err') btn.innerHTML = '⚠ GSheet Retry';
    else btn.innerHTML = '⟳ Sync GSheet';
    btn.title = tip || (SEC.gsheet.lastSync ? 'Last GSheet Sync: ' + SEC.gsheet.lastSync : 'Click to sync Google Sheet now');
  }
}

async function acceptPendingPaidDiff() {
  if (!PENDING_PAID_DIFF || !PENDING_PAID_DIFF.items || !PENDING_PAID_DIFF.items.length) return;
  const { items, oldCount, newCount, sourceName } = PENDING_PAID_DIFF;
  if (typeof openBulkReviewWorkbench === 'function') {
    const wbRes = await openBulkReviewWorkbench({
      addList: items,
      oldRows: S.inv,
      newRows: S.inv,
      sourceName: sourceName || 'Google Sheet Sync',
      unmappedVendors: [],
      renamedOldToNew: new Map()
    });
    if (!wbRes) return;
    let moved = 0, dropped = 0;
    const paidBatch = [];
    items.forEach((item, idx) => {
      const decObj = wbRes.decisions.get(idx) || { action: 'keep', utr: '', payDate: TODAY, verified: false };
      if (decObj.action === 'paid' && decObj.verified && decObj.utr && decObj.payDate) {
        const entry = makePaidEntry(item.r, item.kind, item.paid, decObj.payDate, decObj.utr);
        entry.vStatus = 'Verified';
        S.paid.unshift(entry);
        paidBatch.push(entry);
        const invIdx = S.inv.findIndex(r => r.k === item.r.k);
        if (invIdx >= 0 && item.reason === 'missing') S.inv.splice(invIdx, 1);
        addAudit('Marked Paid (Sync Bulk Review)', `${entry.vendor} · ${entry.invNo}`, 'Outstanding', `Paid (${inr(entry.paid)}) · Ref: ${decObj.utr}`);
        moved++;
      } else if (decObj.action === 'drop') {
        const invIdx = S.inv.findIndex(r => r.k === item.r.k);
        if (invIdx >= 0 && item.reason === 'missing') S.inv.splice(invIdx, 1);
        addAudit('Removed Stale Row (Sync Review)', `${item.r.f[2]} · ${val(item.r, 4)}`, 'Outstanding', 'Removed');
        dropped++;
      } else {
        const invIdx = S.inv.findIndex(r => r.k === item.r.k);
        if (invIdx >= 0) S.inv[invIdx].vStatus = 'Needs Verification';
      }
    });
    if (wbRes.recordBulkHistory && paidBatch.length) wbRes.recordBulkHistory(paidBatch);
    PENDING_PAID_DIFF = null;
    sv();
    toast(moved || dropped ? `${moved} moved to Paid${dropped ? ` · ${dropped} removed` : ''}` : 'Kept all invoices in Outstanding (Needs Verification)');
    render();
    return;
  }
  const decisions = await openDiffPreviewModal(items, oldCount, newCount, sourceName || 'Google Sheet Sync');
  if (decisions === null) return;
  let moved = 0, dropped = 0;
  items.forEach((item, idx) => {
    const dec = decisions.get(idx) || 'keep';
    if (dec === 'paid') {
      const entry = makePaidEntry(item.r, item.kind, item.paid, TODAY, '');
      S.paid.unshift(entry);
      const invIdx = S.inv.findIndex(r => r.k === item.r.k);
      if (invIdx >= 0 && item.reason === 'missing') S.inv.splice(invIdx, 1);
      addAudit('Marked Paid (Sync Diff)', `${entry.vendor} · ${entry.invNo}`, 'Outstanding', 'Payment Complete (' + inr(entry.paid) + ')');
      moved++;
    } else if (dec === 'drop') {
      const invIdx = S.inv.findIndex(r => r.k === item.r.k);
      if (invIdx >= 0 && item.reason === 'missing') S.inv.splice(invIdx, 1);
      addAudit('Removed Stale Row (Sync Diff)', `${item.r.f[2]} · ${val(item.r, 4)}`, 'Outstanding', 'Removed');
      dropped++;
    }
  });
  PENDING_PAID_DIFF = null;
  sv();
  toast(moved || dropped ? `${moved} moved to Paid${dropped ? ` · ${dropped} removed` : ''}` : 'Kept all invoices in Outstanding');
  render();
}

function dismissPendingPaidDiff() {
  PENDING_PAID_DIFF = null;
  const b = $('#gsPendingDiffBar');
  if (b) b.remove();
}

// Preserve SEC.gsheet & SEC.vAliases during Firebase Cloud Pull
const _v6OrigNorm = normalizeState;
normalizeState = function (d) {
  _v6OrigNorm(d);
  SEC.gsheet = Object.assign({}, GS_DEF, d?.SEC?.gsheet || {});
  SEC.vAliases = (d?.SEC?.vAliases && typeof d.SEC.vAliases === 'object') ? d.SEC.vAliases : {};
  startGSheetAutoTimer();
  updateGSheetUI(SEC.gsheet.url ? 'idle' : 'off');
};

// Inject "Merge Duplicates" button in Vendor Master + Pending Paid Diff Banner on Main
const _v6OrigRender = render;
render = function () {
  _v6OrigRender();
  updateGSheetUI(GS_SYNCING ? 'sync' : (SEC.gsheet?.url ? 'idle' : 'off'));
  // Show review banner if background auto-sync detected cleared invoices
  const main = $('main');
  let bar = $('#gsPendingDiffBar');
  if (PENDING_PAID_DIFF && PENDING_PAID_DIFF.items && PENDING_PAID_DIFF.items.length && CUR_USER?.role === 'admin') {
    const diffItems = PENDING_PAID_DIFF.items;
    const amt = diffItems.reduce((s, x) => s + x.paid, 0);
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'gsPendingDiffBar';
      bar.className = 'gs-banner';
      main.prepend(bar);
    }
    bar.innerHTML = `<div><b>Google Sheet Updated:</b> ${diffItems.length} invoice(s) worth <b>${inr(amt)}</b> were missing or reduced in the sheet. Nothing moved automatically.</div><div class="row" style="margin:0"><button class="btn sm ok" onclick="acceptPendingPaidDiff()">${IC.eye} Review &amp; Choose</button><button class="btn sm ghost" onclick="dismissPendingPaidDiff()">Keep All Outstanding</button></div>`;
  } else if (bar) {
    bar.remove();
  }
  // Add "Merge Duplicate Vendors" button in Vendors tab for Admin
  if (T === 'mast' && CUR_USER?.role === 'admin') {
    const hdr = $('#t-mast .card .row-between');
    if (hdr && !$('#btnMergeDupV')) {
      const b = document.createElement('button');
      b.id = 'btnMergeDupV';
      b.className = 'btn sm inf';
      b.innerHTML = '✨ Merge Duplicate Vendors';
      b.onclick = scanAndMergeDuplicateVendors;
      hdr.appendChild(b);
    }
  }
  // Add Google Sheet Live Sync card in Admin Panel
  if (T === 'admin') {
    const tAdm = $('#t-admin');
    if (tAdm && !$('#admGSheetCard')) {
      const cfg = SEC.gsheet || GS_DEF;
      const card = document.createElement('div');
      card.id = 'admGSheetCard';
      card.className = 'card';
      card.style.marginTop = '16px';
      card.innerHTML = `<div class="row-between"><div><h3>🔗 Google Sheet Live Auto-Sync</h3><p class="note" style="margin:0">${cfg.url ? 'Linked · Auto-Sync: <b>' + (cfg.autoSync ? 'Every ' + cfg.intervalMin + ' min' : 'Manual') + '</b> · Last sync: ' + esc(cfg.lastSync || 'Pending') : 'Not linked yet. Connect your Outstanding Google Sheet for automatic updates.'}</p></div><div class="row" style="margin:0">${cfg.url ? `<button class="btn sm ok" onclick="syncGoogleSheet(true)">⟳ Sync Now</button>` : ''}<button class="btn sm pri" onclick="openGSheetModal()">⚙ Configure Google Sheet Link</button></div></div>`;
      const grid = tAdm.querySelector('.adm-grid');
      if (grid) grid.insertAdjacentElement('afterend', card);
      else tAdm.appendChild(card);
    }
  }
};

// Trigger auto-sync check on login & tab return
const _v6OrigCloudPull = cloudPull;
cloudPull = async function (manual = false) {
  const sid = SESSION_ID;
  const ok = await _v6OrigCloudPull(manual);
  if (!ok || !isSessionActive(sid)) return ok;
  if (CUR_USER && CUR_USER.role === 'admin' && SEC.gsheet && SEC.gsheet.url && SEC.gsheet.autoSync) {
    startGSheetAutoTimer();
    syncGoogleSheet(false);
  }
  return ok;
};
// Logout cleanup for GS_TIMER & PENDING_PAID_DIFF is consolidated in js/auth.js -> ugLogout()
