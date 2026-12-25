/* =====================================================================
   PART C: STATEMENT & LEDGER IMPORT + FY RECONCILIATION ENGINE (v9.0)
   - C1: Ginesys Sub-Ledger, Vendor Party Ledger, Summary, Action Items, Opening
   - C2: Auto-Detect & Editable Column Mapping (Saved per Source Type)
   - C3: Indian Financial Year (Apr 1 - Mar 31) Tagging & Out-of-FY Flagging
   - C4: Multi-Stage Reconciliation Engine (Ref No, Payment+Adj/UTR, Probable, Opening Tolerance)
   - C5: Backdated / Historical Record Rules (Historical Pending vs Historical Paid)
   - C6: Vendor FY Ledger View (Side-by-Side Ugaoo vs Vendor + Colored Excel Export)
   - C7: FY Summary Dashboard (KPIs, Monthly Chart.js/SVG, Multi-Sheet Colored Excel)
   - C8: Batches, Duplicate Hash Guard, Rollback, Audit Trail, Quality Panel
   - C9: Firebase Cloud Sync via S.stmt & LS.s('stmt', ...) — Zero localStorage Financial Data
   - C10: Sidebar Tabs (SEC.perms.statementImport), 375px Mobile, Chunked Parsing (5000+ rows)
   ===================================================================== */

function ensureStmtState() {
  if (!S.stmt || typeof S.stmt !== 'object') {
    S.stmt = { batches: [], mappings: {}, ledger: [], histPending: [], actions: [], summaries: [] };
  }
  ['batches', 'ledger', 'histPending', 'actions', 'summaries'].forEach(k => {
    if (!Array.isArray(S.stmt[k])) S.stmt[k] = [];
  });
  if (!S.stmt.mappings || typeof S.stmt.mappings !== 'object') S.stmt.mappings = {};
  return S.stmt;
}
ensureStmtState();

const STMT_FIELDS = [
  ['date', 'Entry / Txn Date'],
  ['vendor', 'Vendor / Sub Ledger'],
  ['vendorId', 'Vendor ID'],
  ['refNo', 'Invoice / Ref No'],
  ['refDate', 'Ref / Invoice Date'],
  ['vType', 'Voucher / Entry Type'],
  ['entryNo', 'Entry / Voucher No'],
  ['opening', 'Opening Balance'],
  ['debit', 'Debit'],
  ['credit', 'Credit'],
  ['runBal', 'Running Balance'],
  ['ugaooAmt', 'Ugaoo Amount (Ref)'],
  ['diffAmt', 'Difference (Ref)'],
  ['narration', 'Narration / Remarks'],
  ['particulars', 'Particulars (GST Split)'],
  ['utr', 'UTR / Payment Mode'],
  ['adjustments', 'Adjustments (Against)'],
  ['site', 'Owner Site']
];

const STMT_UI = {
  subtab: 'import', // 'import' | 'reco' | 'hist' | 'fydash' | 'batches'
  fy: dateToFY(TODAY) || '2026-27',
  tol: 1,
  catFilter: 'all',
  ledgerVendor: '',
  ledgerFY: dateToFY(TODAY) || '2026-27',
  draft: null, // active uploaded workbook analysis & mappings
  reco: null,  // active reconciliation result before Apply
  charts: []
};

// --- PARSING HELPERS (DATES, NUMBERS, SITE, UTR, ADJUSTMENTS, GST SPLIT) ---
function stmtNum(v) {
  if (v === '' || v == null) return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v).replace(/₹|Rs\.?|,|\s/gi, '').trim();
  if (!s || s === '-' || s === '--') return 0;
  const neg = /^\(.*\)$/.test(s);
  const clean = s.replace(/[()]/g, '');
  const n = parseFloat(clean);
  if (isNaN(n)) return 0;
  return neg ? -Math.abs(n) : n;
}

function stmtDate(v) {
  if (v === '' || v == null) return '';
  if (typeof v === 'number') {
    if (v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
    return '';
  }
  const s = String(v).trim();
  if (!s || s === '-') return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  // DD-MM-YYYY or DD/MM/YYYY
  let m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/);
  if (m) {
    let y = +m[3]; if (y < 100) y += 2000;
    const mo = +m[2] - 1, d = +m[1];
    if (mo >= 0 && mo <= 11 && d >= 1 && d <= 31) return iso(y, mo, d);
  }
  const p = pd(s);
  return isValidDate(p) ? p.slice(0, 10) : '';
}

function stmtNormSite(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'Unassigned';
  const hit = nsite(s);
  if (hit) return hit;
  return canonS(s) || 'Unassigned';
}

function stmtSplitSubLedger(raw) {
  const s = String(raw || '').trim();
  if (!s) return { vendor: '', vendorId: '' };
  if (s.includes('|')) {
    const parts = s.split('|');
    return { vendor: parts[0].trim(), vendorId: (parts[1] || '').trim() };
  }
  return { vendor: s, vendorId: '' };
}

function stmtExtractUtr(text) {
  const s = String(text || '');
  if (!s) return '';
  // Match explicit bank transfer patterns: IFT-..., NEFT-..., RTGS-..., IMPS-...
  const mFull = s.match(/\b(?:IFT|NEFT|RTGS|IMPS)[-\s]+[^\n,;]*?([A-Z]{2,5}[-]?[A-Z0-9]{8,})\b/i);
  if (mFull) return mFull[1].toUpperCase();
  const mTok = s.match(/\b(FCM-[A-Z0-9]+|CMS\d{8,}|UTR[A-Z0-9]{6,}|(?:IFT|NEFT|RTGS|IMPS)-[A-Z0-9-]{6,})\b/i);
  if (mTok) return mTok[1].toUpperCase();
  return '';
}

function stmtParseAdjustments(text) {
  const s = String(text || '');
  if (!s || !/against/i.test(s)) return [];
  const out = [];
  const rx = /Against\s+([^,\]]+?)(?:\s+Dated:\s*([^,\]]+))?(?:,\s*\(Doc\s*No\.?:\s*([^)\s]+)[^)]*\))?[\s,]*Adjusted\s*Amt:\s*(?:Rs\.?|₹)?\s*([0-9,]+(?:\.\d+)?)/gi;
  let m;
  while ((m = rx.exec(s)) !== null) {
    out.push({
      against: (m[1] || '').trim(),
      dated: stmtDate(m[2] || ''),
      docNo: (m[3] || '').trim(),
      amt: stmtNum(m[4] || 0)
    });
  }
  return out;
}

function stmtParseGstParticulars(text, expectedTotal) {
  const s = String(text || '').trim();
  if (!s) return null;
  const lines = s.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  let taxable = 0, cgst = 0, sgst = 0, igst = 0, roundOff = 0, foundAny = false;
  const numRx = /(-?[0-9,]+(?:\.\d+)?)\s*(?:Dr|Cr)?\s*$/i;
  lines.forEach(ln => {
    const m = ln.match(numRx);
    if (!m) return;
    let valNum = stmtNum(m[1]);
    if (/purchase\s*taxable|taxable\s*value|goods\s*purchase/i.test(ln)) { taxable += Math.abs(valNum); foundAny = true; }
    else if (/cgst/i.test(ln)) { cgst += Math.abs(valNum); foundAny = true; }
    else if (/sgst/i.test(ln)) { sgst += Math.abs(valNum); foundAny = true; }
    else if (/igst/i.test(ln)) { igst += Math.abs(valNum); foundAny = true; }
    else if (/round\s*off/i.test(ln)) {
      if (/\bCr\b/i.test(ln) && valNum > 0) valNum = -valNum;
      else if (/\bDr\b/i.test(ln) && valNum < 0) valNum = Math.abs(valNum);
      roundOff += valNum;
      foundAny = true;
    }
  });
  if (!foundAny) return null;
  const computed = +(taxable + cgst + sgst + igst + roundOff).toFixed(2);
  const diff = +(Math.abs(expectedTotal) - computed).toFixed(2);
  return {
    taxable: +taxable.toFixed(2),
    cgst: +cgst.toFixed(2),
    sgst: +sgst.toFixed(2),
    igst: +igst.toFixed(2),
    roundOff: +roundOff.toFixed(2),
    computed,
    mismatch: Math.abs(diff) > 1 ? diff : 0
  };
}

function stmtHashString(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
  return (h >>> 0).toString(36);
}

function stmtFYBounds(fy) {
  const m = String(fy || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return { start: '2026-04-01', end: '2027-03-31' };
  const y = +m[1];
  return { start: `${y}-04-01`, end: `${y + 1}-03-31` };
}

// --- C1 & C2: SHEET AUTO-DETECTION & COLUMN MAPPING ---
function stmtDetectSheetMeta(sheetName, aoa) {
  const snLow = String(sheetName || '').toLowerCase();
  let headerRow = -1, sourceType = 'unknown', headers = [];
  const maxScan = Math.min(aoa.length, 40);

  for (let r = 0; r < maxScan; r++) {
    const row = (aoa[r] || []).map(x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim());
    const joined = row.map(x => x.toLowerCase()).join('|');
    if (joined.includes('entry date') && joined.includes('debit')) {
      headerRow = r; sourceType = 'ginesys'; headers = row; break;
    }
    if ((joined.includes('voucher type') || joined.includes('sr no')) && joined.includes('debit') && joined.includes('credit')) {
      headerRow = r; sourceType = 'vendor'; headers = row; break;
    }
    if (joined.includes('priority') && (joined.includes('action required') || joined.includes('action'))) {
      headerRow = r; sourceType = 'actions'; headers = row; break;
    }
    if (joined.includes('opening') && (joined.includes('vendor') || joined.includes('party') || joined.includes('sub ledger')) && !joined.includes('entry date')) {
      headerRow = r; sourceType = 'opening'; headers = row; break;
    }
  }
  if (headerRow < 0 && (/summary|reco/i.test(snLow) || aoa.slice(0, 15).some(r => (r || []).some(c => /reconciliation\s*summary|ugaoo\s*books|closing\s*balance/i.test(String(c || '')))))) {
    sourceType = 'summary';
    headerRow = 0;
  }
  if (headerRow < 0 && /action/i.test(snLow)) {
    sourceType = 'actions';
    headerRow = 0;
  }

  // Extract vendor hint from title rows above header (for Vendor Party Ledger)
  let titleVendor = '', titlePeriod = '';
  for (let r = 0; r < Math.max(0, headerRow); r++) {
    const line = (aoa[r] || []).map(x => String(x == null ? '' : x).trim()).filter(Boolean).join(' ');
    if (!line) continue;
    if (/period|01-Apr|April|FY\s*20\d{2}/i.test(line) && !titlePeriod) titlePeriod = line;
    if (!titleVendor && !/sub ledger|reconciliation|statement|period|gstin|ugaoo/i.test(line) && line.length >= 3 && line.length <= 80) {
      titleVendor = line.replace(/party\s*ledger\s*[-:]?\s*/i, '').trim();
    }
  }
  // Also infer vendor name from sheet name like "Vendor Books (Amico)"
  const mParen = String(sheetName || '').match(/\(([^)]+)\)/);
  if (!titleVendor && mParen && !/ginesys/i.test(mParen[1])) titleVendor = mParen[1].trim();

  // Build auto column mapping (check saved template first)
  const savedMap = (ensureStmtState().mappings || {})[sourceType];
  const map = {};
  if (headers.length) {
    const H = headers.map(x => x.toLowerCase());
    const find = (...pats) => {
      for (const rx of pats) {
        const idx = H.findIndex(h => rx.test(h));
        if (idx >= 0) return idx;
      }
      return -1;
    };
    map.date = find(/^entry date$/, /^date$/, /txn date|voucher date/);
    map.vendor = find(/^sub ledger$/, /vendor name|party name|supplier|ledger name/);
    map.vendorId = find(/vendor id|party id|sub ledger code/);
    map.refNo = find(/^ref no\.?$/, /sr no|invoice no|bill no|ref\b/);
    map.refDate = find(/^ref date$/, /invoice date|bill date/);
    map.vType = find(/^type$/, /voucher type|entry type/);
    map.entryNo = find(/^entry no\.?$/, /voucher no/);
    map.opening = find(/^opening/, /opening bal/);
    map.debit = find(/^debit/);
    map.credit = find(/^credit/);
    map.runBal = find(/running bal/, /balance/);
    map.ugaooAmt = find(/ugaoo amount|books amount/);
    map.diffAmt = find(/^difference|^diff\b/);
    map.narration = find(/^narration$/, /^remarks?$/);
    map.particulars = find(/^particulars$/);
    map.utr = find(/utr/, /payment mode/);
    map.adjustments = find(/adjustment/);
    map.site = find(/owner site/, /^site$/);

    if (savedMap && typeof savedMap === 'object') {
      Object.entries(savedMap).forEach(([field, colName]) => {
        if (!colName) return;
        const idx = H.findIndex(h => h === String(colName).toLowerCase());
        if (idx >= 0) map[field] = idx;
      });
    }
  }
  return { sheetName, aoa, headerRow, sourceType, headers, map, titleVendor, titlePeriod, enabled: sourceType !== 'unknown' };
}

// --- C1(c) & C1(d): SUMMARY & ACTION ITEMS PARSERS ---
function stmtParseSummarySheet(aoa) {
  const res = { opening: {}, purchases: {}, payments: {}, closing: {}, diff: '', status: '', rawRows: [] };
  aoa.forEach(r => {
    const cells = (r || []).map(x => String(x == null ? '' : x).trim());
    if (!cells.some(Boolean)) return;
    res.rawRows.push(cells.slice(0, 6));
    const lbl = cells[0].toLowerCase();
    if (/opening/.test(lbl)) res.opening = { ugaoo: stmtNum(cells[1]), vendor: stmtNum(cells[2]), diff: stmtNum(cells[3]), status: cells[4] || '' };
    else if (/purchase|invoice|sales/.test(lbl)) res.purchases = { ugaoo: stmtNum(cells[1]), vendor: stmtNum(cells[2]), diff: stmtNum(cells[3]), status: cells[4] || '' };
    else if (/payment|receipt/.test(lbl)) res.payments = { ugaoo: stmtNum(cells[1]), vendor: stmtNum(cells[2]), diff: stmtNum(cells[3]), status: cells[4] || '' };
    else if (/closing/.test(lbl)) res.closing = { ugaoo: stmtNum(cells[1]), vendor: stmtNum(cells[2]), diff: stmtNum(cells[3]), status: cells[4] || '' };
  });
  return res;
}

function stmtParseActionsSheet(aoa, headerRow) {
  const hIdx = headerRow >= 0 ? headerRow : 0;
  const H = (aoa[hIdx] || []).map(x => String(x == null ? '' : x).toLowerCase().trim());
  const iPri = H.findIndex(x => x.includes('priority'));
  const iRef = H.findIndex(x => x.includes('ref') || x.includes('invoice'));
  const iAmt = H.findIndex(x => x.includes('amount'));
  const iAct = H.findIndex(x => x.includes('action'));
  const iSt = H.findIndex(x => x.includes('status'));
  const items = [];
  for (let r = hIdx + 1; r < aoa.length; r++) {
    const row = aoa[r] || [];
    const actionReq = iAct >= 0 ? String(row[iAct] || '').trim() : String(row[3] || '').trim();
    const ref = iRef >= 0 ? String(row[iRef] || '').trim() : String(row[1] || '').trim();
    if (!actionReq && !ref) continue;
    items.push({
      priority: iPri >= 0 ? String(row[iPri] || 'Medium').trim() : String(row[0] || 'Medium').trim(),
      reference: ref,
      amount: stmtNum(iAmt >= 0 ? row[iAmt] : row[2]),
      actionRequired: actionReq,
      status: iSt >= 0 ? String(row[iSt] || 'Open').trim() : String(row[4] || 'Open').trim()
    });
  }
  return items;
}

// --- C10: CHUNKED ASYNC PARSER FOR LARGE WORKSHEETS (5000+ ROWS) ---
async function stmtParseRowsChunked(meta, fy, progressCb) {
  const { aoa, headerRow, sourceType, map, titleVendor } = meta;
  const { start: fyStart, end: fyEnd } = stmtFYBounds(fy);
  const rows = [];
  const quality = { invalidDates: 0, zeroAmts: 0, unmappedVendors: new Set(), gstMismatches: 0, runBalErrors: 0, outOfFy: 0 };
  const masterSet = new Set(S.master.flatMap(m => [nk(m.v), 'fk:' + vFuzzyKey(m.v)]));

  const total = Math.max(0, aoa.length - (headerRow + 1));
  let runningBal = null;
  const CHUNK = 400;

  for (let start = headerRow + 1; start < aoa.length; start += CHUNK) {
    const end = Math.min(aoa.length, start + CHUNK);
    for (let r = start; r < end; r++) {
      const row = aoa[r] || [];
      const get = f => (map[f] != null && map[f] >= 0) ? row[map[f]] : '';
      const rawType = String(get('vType') || '').trim();
      const rawRef = String(get('refNo') || '').trim();
      const rawEntryNo = String(get('entryNo') || '').trim();
      const rawVendorCell = String(get('vendor') || '').trim();

      // Skip empty or Total rows
      const rowText = row.map(x => String(x == null ? '' : x).trim()).join('');
      if (!rowText) continue;
      if (/^(grand\s*)?(sub-?\s*)?total$/i.test(rawType) || /^(grand\s*)?(sub-?\s*)?total$/i.test(rawVendorCell) || /^(grand\s*)?(sub-?\s*)?total$/i.test(rawRef)) continue;

      const splitV = stmtSplitSubLedger(rawVendorCell);
      let vendor = splitV.vendor || titleVendor || '';
      const vendorId = splitV.vendorId || String(get('vendorId') || '').trim();
      if (vendor && typeof buildVendorCanonMap === 'function') {
        const mHit = S.master.find(m => nk(m.v) === nk(vendor) || (vendorId && String(m.d?.['Vendor ID'] || '').toLowerCase() === vendorId.toLowerCase()));
        if (mHit) vendor = mHit.v;
      }

      const dt = stmtDate(get('date'));
      const refDate = stmtDate(get('refDate')) || dt;
      const debit = stmtNum(get('debit'));
      const credit = stmtNum(get('credit'));
      const openingRaw = stmtNum(get('opening'));
      const narration = String(get('narration') || '').trim();
      const particulars = String(get('particulars') || '').trim();
      const rawUtrCol = String(get('utr') || '').trim();
      const utr = stmtExtractUtr(rawUtrCol) || stmtExtractUtr(narration) || (/^[A-Z0-9-]{8,}$/i.test(rawUtrCol) ? rawUtrCol.toUpperCase() : '');
      const adjustments = stmtParseAdjustments(get('adjustments'));
      const site = stmtNormSite(get('site'));
      const ugaooRefAmt = map.ugaooAmt >= 0 ? stmtNum(get('ugaooAmt')) : null;
      const diffRefAmt = map.diffAmt >= 0 ? stmtNum(get('diffAmt')) : null;
      const fileRunBal = map.runBal >= 0 && String(get('runBal') ?? '').trim() !== '' ? stmtNum(get('runBal')) : null;

      // Determine normalized kind & signed amount (COMMON CONVENTION: Our Payable = +positive, Our Payment = -negative)
      let kind = 'other', signedAmt = 0, grossAmt = 0;

      if (sourceType === 'ginesys') {
        if (/^op\b|opening/i.test(rawType)) {
          kind = 'opening';
          // In Ugaoo books: negative/credit opening = we owe vendor (+payable)
          signedAmt = openingRaw !== 0 ? -openingRaw : (credit - debit);
          grossAmt = Math.abs(signedAmt);
        } else if (/purchase\s*invoice|invoice|credit\s*note/i.test(rawType) || (credit > 0 && debit === 0)) {
          kind = 'invoice';
          signedAmt = credit - debit; // +positive payable
          grossAmt = Math.abs(signedAmt);
        } else if (/voucher|payment|receipt|bank|journal/i.test(rawType) || (debit > 0 && credit === 0)) {
          kind = 'payment';
          signedAmt = -(debit - credit); // -negative payment
          grossAmt = Math.abs(signedAmt);
        } else {
          signedAmt = credit - debit;
          grossAmt = Math.abs(signedAmt);
          kind = signedAmt >= 0 ? 'invoice' : 'payment';
        }
      } else if (sourceType === 'vendor') {
        if (/opening/i.test(rawType) || (!dt && fileRunBal !== null && debit === 0 && credit === 0)) {
          kind = 'opening';
          // Vendor books: positive balance = vendor receivable = our payable (+positive)
          signedAmt = fileRunBal !== null ? fileRunBal : (debit - credit);
          grossAmt = Math.abs(signedAmt);
          runningBal = signedAmt;
        } else if (/sales\s*invoice|invoice/i.test(rawType) || (debit > 0 && credit === 0)) {
          kind = 'invoice';
          // Vendor Debit on Sales Invoice = OUR payable (+positive)
          signedAmt = debit - credit;
          grossAmt = Math.abs(signedAmt);
        } else if (/payment|receipt/i.test(rawType) || (credit > 0 && debit === 0)) {
          kind = 'payment';
          // Vendor Credit on Payment-in = OUR payment (-negative)
          signedAmt = -(credit - debit);
          grossAmt = Math.abs(signedAmt);
        } else {
          signedAmt = debit - credit;
          grossAmt = Math.abs(signedAmt);
          kind = signedAmt >= 0 ? 'invoice' : 'payment';
        }
      } else if (sourceType === 'opening') {
        kind = 'opening';
        signedAmt = openingRaw !== 0 ? Math.abs(openingRaw) : Math.abs(credit - debit);
        grossAmt = Math.abs(signedAmt);
      }

      // Recompute running balance for Vendor Books
      let runBalErr = null;
      if (sourceType === 'vendor') {
        if (kind !== 'opening') {
          runningBal = (runningBal == null ? 0 : runningBal) + signedAmt;
        }
        if (fileRunBal !== null && runningBal !== null && Math.abs(runningBal - fileRunBal) > 0.05) {
          runBalErr = { expected: +runningBal.toFixed(2), actual: +fileRunBal.toFixed(2), diff: +(fileRunBal - runningBal).toFixed(2) };
          quality.runBalErrors++;
        }
      }

      // GST split check for Ginesys purchase invoices
      const gstSplit = (sourceType === 'ginesys' && kind === 'invoice') ? stmtParseGstParticulars(particulars, grossAmt) : null;
      if (gstSplit && gstSplit.mismatch) quality.gstMismatches++;

      // Date & FY validation
      let outOfFy = false;
      if (kind !== 'opening') {
        if (!dt) quality.invalidDates++;
        else if (dt < fyStart || dt > fyEnd) { outOfFy = true; quality.outOfFy++; }
      }
      if (grossAmt === 0 && kind !== 'opening') quality.zeroAmts++;
      if (vendor && S.master.length && !masterSet.has(nk(vendor)) && !masterSet.has('fk:' + vFuzzyKey(vendor))) {
        quality.unmappedVendors.add(vendor);
      }

      rows.push({
        id: `${sourceType}_${r}_${Math.random().toString(36).slice(2, 6)}`,
        rowNum: r + 1,
        source: sourceType,
        fy,
        vendor,
        vendorId,
        site,
        date: dt,
        refDate,
        vType: rawType,
        kind,
        refNo: rawRef,
        entryNo: rawEntryNo,
        debit,
        credit,
        signedAmt: +signedAmt.toFixed(2),
        amt: +grossAmt.toFixed(2),
        narration,
        particulars,
        gstSplit,
        utr,
        payMode: sourceType === 'vendor' ? rawUtrCol : '',
        adjustments,
        ugaooRefAmt,
        diffRefAmt,
        fileRunBal,
        recomputedRunBal: runningBal != null ? +runningBal.toFixed(2) : null,
        runBalErr,
        outOfFy
      });
    }
    if (progressCb && total > 0) {
      progressCb(Math.min(100, Math.round(((end - headerRow - 1) / total) * 100)));
      await new Promise(res => setTimeout(res, 0)); // Yield to UI thread
    }
  }
  return { rows, quality: { ...quality, unmappedVendors: [...quality.unmappedVendors] } };
}

// --- C4: RECONCILIATION ENGINE ---
function stmtRunReconciliation(gRows, vRows, tol = 1, fy = STMT_UI.fy) {
  const results = [];
  const usedV = new Set();
  const usedG = new Set();

  const sameVendor = (a, b) => {
    const na = normKeyPart(a), nb = normKeyPart(b);
    if (!na || !nb) return true; // Vendor sheet often has single vendor
    return na === nb || vFuzzyKey(a) === vFuzzyKey(b) || na.includes(nb) || nb.includes(na);
  };
  const dateDiffDays = (d1, d2) => {
    if (!isValidDate(d1) || !isValidDate(d2)) return 999;
    return Math.abs(Date.parse(d1) - Date.parse(d2)) / 864e5;
  };
  const pushRow = (cat, g, v, note = '', action = 'accept') => {
    const gAmt = g ? g.signedAmt : 0;
    const vAmt = v ? v.signedAmt : 0;
    const diff = +(gAmt - vAmt).toFixed(2);
    results.push({
      id: 'rec_' + results.length,
      category: cat,
      g, v,
      vendor: (g && g.vendor) || (v && v.vendor) || '',
      refNo: (g && g.refNo) || (v && v.refNo) || (g && g.entryNo) || '',
      date: (g && g.date) || (v && v.date) || '',
      kind: (g && g.kind) || (v && v.kind) || 'other',
      gAmt, vAmt, diff,
      note,
      decision: action, // 'accept' | 'skip' | 'review' | 'link'
      linkedInvIdx: -1
    });
  };

  // Detect duplicates within same side
  const flagDups = (arr, side) => {
    const seen = new Map();
    arr.forEach(r => {
      if (r.kind === 'opening' || !r.refNo) return;
      const sig = `${normKeyPart(r.vendor)}|${normKeyPart(r.refNo)}|${r.date}|${Math.round(r.amt)}`;
      if (seen.has(sig)) r._isDup = true;
      else seen.set(sig, r);
    });
  };
  flagDups(gRows, 'ginesys');
  flagDups(vRows, 'vendor');

  // 1. Opening balance match
  const gOps = gRows.filter(r => r.kind === 'opening');
  const vOps = vRows.filter(r => r.kind === 'opening');
  if (gOps.length || vOps.length) {
    const gOpTot = +gOps.reduce((s, r) => s + r.signedAmt, 0).toFixed(2);
    const vOpTot = +vOps.reduce((s, r) => s + r.signedAmt, 0).toFixed(2);
    const gSynth = gOps[0] ? { ...gOps[0], signedAmt: gOpTot, amt: Math.abs(gOpTot) } : null;
    const vSynth = vOps[0] ? { ...vOps[0], signedAmt: vOpTot, amt: Math.abs(vOpTot) } : null;
    gOps.forEach(r => usedG.add(r.id));
    vOps.forEach(r => usedV.add(r.id));
    const d = Math.abs(gOpTot - vOpTot);
    if (d === 0) pushRow('Matched', gSynth, vSynth, 'Opening balance matched', 'skip');
    else if (d <= tol) pushRow('Rounding Diff', gSynth, vSynth, `Opening rounding diff ₹${d.toFixed(2)} (≤ ₹${tol})`, 'skip');
    else pushRow('Amount Mismatch', gSynth, vSynth, `Opening balance differs by ₹${d.toFixed(2)}`, 'review');
  }

  // 2. Strongest match: Ref No / Sr No + vendor (for Invoices & Payments)
  gRows.forEach(g => {
    if (usedG.has(g.id)) return;
    if (g._isDup) { usedG.add(g.id); pushRow('Duplicate Entry', g, null, 'Duplicate row in Ugaoo Books', 'skip'); return; }
    const gRef = normKeyPart(g.refNo);
    if (!gRef) return;
    const vMatch = vRows.find(v => !usedV.has(v.id) && !v._isDup && v.kind === g.kind && normKeyPart(v.refNo) === gRef && sameVendor(g.vendor, v.vendor));
    if (vMatch) {
      usedG.add(g.id); usedV.add(vMatch.id);
      const amtDiff = Math.abs(g.amt - vMatch.amt);
      const dDiff = dateDiffDays(g.date, vMatch.date);
      if (vMatch.runBalErr) {
        pushRow('Running Balance Error', g, vMatch, `Running bal mismatch: expected ${inr(vMatch.runBalErr.expected)}, file has ${inr(vMatch.runBalErr.actual)}`, 'review');
      } else if (amtDiff === 0 && dDiff <= 3) {
        pushRow('Matched', g, vMatch, 'Matched by Ref No', 'accept');
      } else if (amtDiff <= tol && dDiff <= 3) {
        pushRow('Rounding Diff', g, vMatch, `Rounding diff ₹${amtDiff.toFixed(2)}`, 'accept');
      } else if (amtDiff > tol) {
        pushRow('Amount Mismatch', g, vMatch, `Ref matched; amount diff ₹${amtDiff.toFixed(2)}`, 'review');
      } else {
        pushRow('Date Mismatch', g, vMatch, `Ref & amount matched; date diff ${Math.round(dDiff)}d`, 'accept');
      }
    }
  });

  // 3. Payment match: vendor + amount + date (±3 days) + Adjustments ref OR UTR
  gRows.forEach(g => {
    if (usedG.has(g.id) || g.kind !== 'payment') return;
    const gAdjRefs = new Set((g.adjustments || []).map(a => normKeyPart(a.docNo || a.against)).filter(Boolean));
    const vMatch = vRows.find(v => {
      if (usedV.has(v.id) || v._isDup || v.kind !== 'payment') return false;
      if (!sameVendor(g.vendor, v.vendor)) return false;
      if (Math.abs(g.amt - v.amt) > tol) return false;
      if (dateDiffDays(g.date, v.date) > 3) return false;
      const utrHit = g.utr && v.utr && g.utr === v.utr;
      const refHit = v.refNo && gAdjRefs.has(normKeyPart(v.refNo));
      return utrHit || refHit || gAdjRefs.size > 0 || !!g.utr;
    });
    if (vMatch) {
      usedG.add(g.id); usedV.add(vMatch.id);
      const d = Math.abs(g.amt - vMatch.amt);
      pushRow(d <= 0.01 ? 'Matched' : 'Rounding Diff', g, vMatch, `Payment matched via Amt+Date${g.utr ? '+UTR' : ''}${g.adjustments?.length ? '+Adj' : ''}`, 'accept');
    }
  });

  // 4. Probable payment match: vendor + amount + date (±3 days) only
  gRows.forEach(g => {
    if (usedG.has(g.id) || g.kind !== 'payment') return;
    const vMatch = vRows.find(v => !usedV.has(v.id) && !v._isDup && v.kind === 'payment' && sameVendor(g.vendor, v.vendor) && Math.abs(g.amt - v.amt) <= tol && dateDiffDays(g.date, v.date) <= 3);
    if (vMatch) {
      usedG.add(g.id); usedV.add(vMatch.id);
      pushRow('Matched', g, vMatch, 'Probable match (Vendor + Amt + Date ±3d)', 'accept');
    }
  });

  // 5. Remaining unmatched Ugaoo rows
  gRows.forEach(g => {
    if (usedG.has(g.id)) return;
    usedG.add(g.id);
    if (g.kind === 'payment' && (!g.adjustments || !g.adjustments.length) && !g.refNo) {
      pushRow('Unallocated / On-account', g, null, 'Payment without invoice reference', 'review');
    } else {
      pushRow('Only in Ugaoo Books', g, null, 'Not found in Vendor Books', 'accept');
    }
  });

  // 6. Remaining unmatched Vendor rows
  vRows.forEach(v => {
    if (usedV.has(v.id)) return;
    usedV.add(v.id);
    if (v._isDup) { pushRow('Duplicate Entry', null, v, 'Duplicate row in Vendor Books', 'skip'); return; }
    if (v.runBalErr) {
      pushRow('Running Balance Error', null, v, `Running bal mismatch: expected ${inr(v.runBalErr.expected)}, file has ${inr(v.runBalErr.actual)}`, 'review');
    } else if (v.kind === 'payment' && !v.refNo) {
      pushRow('Unallocated / On-account', null, v, 'Vendor payment without invoice ref', 'review');
    } else {
      pushRow('Only in Vendor Books', null, v, 'Not found in Ugaoo Books', 'review');
    }
  });

  // Compute totals for both sides
  const sumSide = (arr, kind) => +arr.filter(r => r.kind === kind).reduce((s, r) => s + r.amt, 0).toFixed(2);
  const opSide = arr => +arr.filter(r => r.kind === 'opening').reduce((s, r) => s + r.signedAmt, 0).toFixed(2);
  const gOpen = opSide(gRows), vOpen = opSide(vRows);
  const gPur = sumSide(gRows, 'invoice'), vPur = sumSide(vRows, 'invoice');
  const gPay = sumSide(gRows, 'payment'), vPay = sumSide(vRows, 'payment');
  const gClose = +(gOpen + gPur - gPay).toFixed(2);
  const vClose = +(vOpen + vPur - vPay).toFixed(2);
  const closeDiff = +(gClose - vClose).toFixed(2);

  return {
    fy, tol, rows: results,
    totals: {
      ugaoo: { opening: gOpen, purchases: gPur, payments: gPay, closing: gClose },
      vendor: { opening: vOpen, purchases: vPur, payments: vPay, closing: vClose },
      diff: {
        opening: +(gOpen - vOpen).toFixed(2),
        purchases: +(gPur - vPur).toFixed(2),
        payments: +(gPay - vPay).toFixed(2),
        closing: closeDiff
      },
      closingStatus: Math.abs(closeDiff) === 0 ? 'Matched' : (Math.abs(closeDiff) <= tol ? `Rounding Diff (₹${Math.abs(closeDiff).toFixed(2)})` : `Difference ₹${Math.abs(closeDiff).toFixed(2)}`)
    }
  };
}

// --- FILE UPLOAD HANDLER ---
async function stmtHandleFileUpload(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const buf = await f.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sheets = wb.SheetNames.map(sn => {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' });
      return stmtDetectSheetMeta(sn, aoa);
    });
    // Infer FY from any valid dates found in first 50 rows
    let detectedFY = dateToFY(TODAY) || '2026-27';
    for (const sh of sheets) {
      if (sh.map.date >= 0 && sh.headerRow >= 0) {
        for (let r = sh.headerRow + 1; r < Math.min(sh.aoa.length, sh.headerRow + 40); r++) {
          const d = stmtDate(sh.aoa[r]?.[sh.map.date]);
          if (d) { detectedFY = dateToFY(d); break; }
        }
      }
      if (detectedFY) break;
    }
    const fileHash = stmtHashString(f.name + '|' + buf.byteLength + '|' + sheets.map(s => s.sheetName + ':' + s.aoa.length).join(','));
    STMT_UI.fy = detectedFY;
    STMT_UI.draft = { fileName: f.name, fileHash, fy: detectedFY, sheets };
    STMT_UI.reco = null;
    STMT_UI.subtab = 'import';
    render();
    toast(`Detected ${sheets.length} sheet(s) in ${f.name}`);
  } catch (err) {
    toast('Could not read statement file: ' + (err.message || 'Invalid format'));
  }
}

function stmtSaveMappingTemplate(sheetIdx) {
  const sh = STMT_UI.draft?.sheets?.[sheetIdx];
  if (!sh || !sh.sourceType || sh.sourceType === 'unknown') return;
  const tpl = {};
  Object.entries(sh.map).forEach(([field, colIdx]) => {
    if (colIdx >= 0 && sh.headers[colIdx]) tpl[field] = sh.headers[colIdx];
  });
  ensureStmtState().mappings[sh.sourceType] = tpl;
  LS.s('stmt', S.stmt);
  toast(`Saved column mapping template for "${sh.sourceType}"`);
}

async function stmtRunParseAndReco() {
  const draft = STMT_UI.draft;
  if (!draft) return;
  const bar = $('#stmtProgWrap'), fill = $('#stmtProgFill'), txt = $('#stmtProgTxt');
  if (bar) bar.hidden = false;

  const gRows = [], vRows = [], actions = [], summaries = [];
  const combinedQ = { invalidDates: 0, zeroAmts: 0, unmappedVendors: new Set(), gstMismatches: 0, runBalErrors: 0, outOfFy: 0 };

  for (let i = 0; i < draft.sheets.length; i++) {
    const sh = draft.sheets[i];
    if (!sh.enabled) continue;
    if (sh.sourceType === 'summary') {
      summaries.push({ sheetName: sh.sheetName, ...stmtParseSummarySheet(sh.aoa) });
    } else if (sh.sourceType === 'actions') {
      actions.push(...stmtParseActionsSheet(sh.aoa, sh.headerRow));
    } else if (['ginesys', 'vendor', 'opening'].includes(sh.sourceType)) {
      const parsed = await stmtParseRowsChunked(sh, draft.fy, pctVal => {
        if (fill) fill.style.width = pctVal + '%';
        if (txt) txt.textContent = `Parsing ${sh.sheetName}... ${pctVal}%`;
      });
      if (sh.sourceType === 'vendor') vRows.push(...parsed.rows);
      else gRows.push(...parsed.rows);
      combinedQ.invalidDates += parsed.quality.invalidDates;
      combinedQ.zeroAmts += parsed.quality.zeroAmts;
      combinedQ.gstMismatches += parsed.quality.gstMismatches;
      combinedQ.runBalErrors += parsed.quality.runBalErrors;
      combinedQ.outOfFy += parsed.quality.outOfFy;
      parsed.quality.unmappedVendors.forEach(v => combinedQ.unmappedVendors.add(v));
    }
  }
  if (bar) bar.hidden = true;

  // Duplicate batch check (C8)
  const dupBatch = ensureStmtState().batches.find(b =>
    b.fy === draft.fy && (b.fileHash === draft.fileHash || (b.totals && Math.abs((b.totals.ugaoo?.purchases || 0) - gRows.filter(r => r.kind === 'invoice').reduce((s, r) => s + r.amt, 0)) < 1 && b.rowCount === (gRows.length + vRows.length)))
  );

  const reco = stmtRunReconciliation(gRows, vRows, STMT_UI.tol, draft.fy);
  reco.fileName = draft.fileName;
  reco.fileHash = draft.fileHash;
  reco.gRows = gRows;
  reco.vRows = vRows;
  reco.summaries = summaries;
  reco.actions = actions;
  reco.quality = { ...combinedQ, unmappedVendors: [...combinedQ.unmappedVendors] };
  reco.dupBatch = dupBatch || null;

  STMT_UI.reco = reco;
  STMT_UI.catFilter = 'all';
  STMT_UI.subtab = 'reco';
  render();
  toast(`Reconciled ${gRows.length} Ugaoo rows vs ${vRows.length} Vendor rows`);
}

// --- C4 & C5 & C8: APPLY SELECTED AS ONE ATOMIC BATCH WITH ROLLBACK SNAPSHOT ---
async function stmtApplySelected() {
  const reco = STMT_UI.reco;
  if (!reco) return;
  if (reco.dupBatch) {
    if (!await ask(`Duplicate Import Warning:\n"${reco.dupBatch.fileName}" was already imported for FY ${reco.fy} on ${reco.dupBatch.atStr}.\n\nApply this batch anyway?`)) return;
  }
  const accepted = reco.rows.filter(r => r.decision === 'accept');
  if (!accepted.length && !reco.actions.length && !reco.summaries.length) {
    toast('No rows selected to Apply');
    return;
  }

  ensureStmtState();
  const batchId = 'sb_' + Date.now();
  // Save rollback snapshot (C8)
  const snapshot = {
    inv: JSON.parse(JSON.stringify(S.inv)),
    paid: JSON.parse(JSON.stringify(S.paid)),
    ledger: JSON.parse(JSON.stringify(S.stmt.ledger)),
    histPending: JSON.parse(JSON.stringify(S.stmt.histPending)),
    actions: JSON.parse(JSON.stringify(S.stmt.actions)),
    summaries: JSON.parse(JSON.stringify(S.stmt.summaries))
  };

  const existingInvKeys = new Set(S.inv.map(r => getInvStableKey(r)));
  const existingPaidKeys = new Set(S.paid.map(p => { enrichPaidEntry(p); return p.normKey; }));

  let addedLedger = 0, addedHistPending = 0, addedHistPaid = 0, linkedApp = 0;

  accepted.forEach(item => {
    const primary = item.g || item.v;
    if (!primary) return;
    // Save into FY Ledger store
    S.stmt.ledger.push({
      id: item.id + '_' + batchId,
      batchId,
      fy: reco.fy,
      vendor: item.vendor,
      vendorId: primary.vendorId || '',
      site: primary.site || 'Unassigned',
      date: item.date,
      refDate: primary.refDate || item.date,
      refNo: item.refNo,
      kind: item.kind,
      category: item.category,
      gAmt: item.gAmt,
      vAmt: item.vAmt,
      diff: item.diff,
      utr: (item.g && item.g.utr) || (item.v && item.v.utr) || '',
      adjustments: (item.g && item.g.adjustments) || [],
      narration: (item.g && item.g.narration) || (item.v && item.v.narration) || '',
      source: item.g && item.v ? 'both' : (item.g ? 'ginesys' : 'vendor'),
      note: item.note
    });
    addedLedger++;

    if (item.kind === 'opening') return;

    // Backdated Record Rules (C5)
    const keyBase = buildStableKeyBase(item.vendor, item.refNo, primary.refDate || item.date);
    const inAppInv = existingInvKeys.has(keyBase);
    const inAppPaid = existingPaidKeys.has(keyBase);
    const isBackdated = isValidDate(item.date) && item.date < TODAY;

    if (item.kind === 'payment' && !inAppPaid && isBackdated) {
      // Historical paid row -> Payment Complete with tag Historical (kind: 'Statement')
      const rObj = {
        f: [item.date, TODAY, item.vendor, primary.narration || 'Statement Payment', item.refNo || primary.entryNo || 'STMT-PAY', Math.abs(item.gAmt || item.vAmt), primary.refDate || item.date, 0, item.date, 0, 0, '', '', '', '', item.note || ''],
        cat: 'Statement Import',
        ed: {},
        fy: reco.fy,
        source: item.g ? 'ginesys' : 'vendor',
        batchId,
        historical: true,
        refNo: item.refNo,
        utr: (item.g && item.g.utr) || (item.v && item.v.utr) || '',
        adjustments: (item.g && item.g.adjustments) || []
      };
      const pEntry = makePaidEntry(rObj, 'Statement', Math.abs(item.gAmt || item.vAmt), item.date, rObj.utr);
      pEntry.historical = true;
      pEntry.fy = reco.fy;
      pEntry.source = rObj.source;
      pEntry.batchId = batchId;
      S.paid.unshift(pEntry);
      existingPaidKeys.add(pEntry.normKey);
      addedHistPaid++;
    } else if (item.kind === 'invoice' && !inAppInv && !inAppPaid && isBackdated) {
      // Historical unpaid row -> Historical Pending (NOT in S.inv until user clicks Accept into Outstanding)
      S.stmt.histPending.unshift({
        id: 'hp_' + batchId + '_' + addedHistPending,
        batchId,
        fy: reco.fy,
        vendor: item.vendor,
        vendorId: primary.vendorId || '',
        site: primary.site || 'Unassigned',
        refNo: item.refNo,
        invDate: primary.refDate || item.date,
        amt: Math.abs(item.gAmt || item.vAmt),
        narration: primary.narration || '',
        source: item.g ? 'ginesys' : 'vendor',
        gstSplit: primary.gstSplit || null,
        accepted: false
      });
      addedHistPending++;
    } else if (item.linkedInvIdx >= 0 && S.inv[item.linkedInvIdx]) {
      const target = S.inv[item.linkedInvIdx];
      target.fy = target.fy || reco.fy;
      target.refNo = target.refNo || item.refNo;
      if (primary.utr) target.utr = primary.utr;
      if (primary.adjustments?.length) target.adjustments = primary.adjustments;
      linkedApp++;
    }
  });

  if (reco.actions.length) {
    S.stmt.actions = reco.actions.map(a => ({ ...a, fy: reco.fy, batchId, fileName: reco.fileName })).concat(S.stmt.actions).slice(0, 300);
  }
  if (reco.summaries.length) {
    S.stmt.summaries = reco.summaries.map(s => ({ ...s, fy: reco.fy, batchId, fileName: reco.fileName })).concat(S.stmt.summaries).slice(0, 50);
  }

  S.stmt.batches.unshift({
    id: batchId,
    fileName: reco.fileName,
    fileHash: reco.fileHash,
    fy: reco.fy,
    sourceType: reco.gRows.length && reco.vRows.length ? 'Ginesys + Vendor' : (reco.gRows.length ? 'Ginesys' : 'Vendor'),
    rowCount: reco.gRows.length + reco.vRows.length,
    appliedCount: accepted.length,
    totals: reco.totals,
    user: (CUR_USER && CUR_USER.email) || 'system',
    at: new Date().toISOString(),
    atStr: new Date().toLocaleString('en-IN'),
    snapshot
  });
  if (S.stmt.batches.length > 10) S.stmt.batches.length = 10;

  sv();
  LS.s('stmt', S.stmt);
  addLog('Statement Batch Applied', `${reco.fileName} (FY ${reco.fy} · ${accepted.length} rows)`);
  addAudit('Statement Import Applied', `${reco.fileName} (FY ${reco.fy})`, `${snapshot.inv.length} inv / ${snapshot.paid.length} paid`, `+${addedLedger} ledger · +${addedHistPending} hist pending · +${addedHistPaid} hist paid`);
  STMT_UI.reco = null;
  STMT_UI.draft = null;
  STMT_UI.subtab = 'fydash';
  toast(`Applied batch: ${addedLedger} ledger · ${addedHistPending} Historical Pending · ${addedHistPaid} Historical Paid`);
  render();
}

async function stmtRollbackBatch(idx) {
  const b = ensureStmtState().batches[idx];
  if (!b || !b.snapshot) { toast('No rollback snapshot for this batch'); return; }
  if (!await ask(`Rollback batch "${b.fileName}" (FY ${b.fy}, ${b.atStr})?\nThis restores Outstanding, Payment Complete, and FY Ledger to the state before this import.`)) return;
  S.inv = JSON.parse(JSON.stringify(b.snapshot.inv || []));
  S.paid = JSON.parse(JSON.stringify(b.snapshot.paid || []));
  S.stmt.ledger = JSON.parse(JSON.stringify(b.snapshot.ledger || []));
  S.stmt.histPending = JSON.parse(JSON.stringify(b.snapshot.histPending || []));
  S.stmt.actions = JSON.parse(JSON.stringify(b.snapshot.actions || []));
  S.stmt.summaries = JSON.parse(JSON.stringify(b.snapshot.summaries || []));
  S.stmt.batches.splice(idx, 1);
  assignStableKeys(S.inv);
  sv();
  LS.s('stmt', S.stmt);
  addLog('Statement Batch Rolled Back', `${b.fileName} (FY ${b.fy})`);
  addAudit('Statement Batch Rollback', b.fileName, `Batch ${b.id}`, 'Restored pre-batch state');
  toast(`Rolled back "${b.fileName}"`);
  render();
}

// --- C5: ACCEPT HISTORICAL PENDING INTO OUTSTANDING (KEEPING ORIGINAL INVOICE DATE) ---
async function stmtAcceptHistPending(idx) {
  const hp = ensureStmtState().histPending[idx];
  if (!hp) return;
  if (!await ask(`Accept historical invoice into Active Outstanding?\n${hp.vendor} · ${hp.refNo} · Dated ${fd(hp.invDate)} · ${inr(hp.amt)}\n(Original invoice date ${fd(hp.invDate)} will be preserved.)`)) return;
  const origDate = isValidDate(hp.invDate) ? hp.invDate : TODAY;
  const rObj = {
    f: [origDate, TODAY, hp.vendor, hp.narration || 'Historical Statement Invoice', hp.refNo, hp.amt, origDate, 30, origDate, od(origDate), od(origDate), '', '', '', '', `Imported from Statement (${hp.fy})`],
    cat: 'Historical Statement',
    ed: {},
    fy: hp.fy,
    source: hp.source || 'ginesys',
    batchId: hp.batchId || '',
    historical: true,
    refNo: hp.refNo
  };
  S.inv.push(rObj);
  assignStableKeys(S.inv);
  S.stmt.histPending.splice(idx, 1);
  sv();
  LS.s('stmt', S.stmt);
  addAudit('Accepted Historical into Outstanding', `${hp.vendor} · ${hp.refNo}`, 'Historical Pending', `Outstanding (${inr(hp.amt)}, Dated ${fd(origDate)})`);
  toast(`Moved ${hp.refNo} into Active Outstanding (Date: ${fd(origDate)})`);
  render();
}

function stmtRemoveHistPending(idx) {
  ensureStmtState().histPending.splice(idx, 1);
  LS.s('stmt', S.stmt);
  render();
  toast('Removed from Historical Pending');
}

// --- C6: VENDOR FY LEDGER VIEW & COLORED EXCEL EXPORT ---
function stmtGetVendorLedgerData(vendorName, fy) {
  const st = ensureStmtState();
  const rows = st.ledger.filter(r => r.fy === fy && (!vendorName || nk(r.vendor) === nk(vendorName) || vFuzzyKey(r.vendor) === vFuzzyKey(vendorName)));
  rows.sort((a, b) => (a.kind === 'opening' ? -1 : b.kind === 'opening' ? 1 : (a.date || '').localeCompare(b.date || '')));
  let gRun = 0, vRun = 0, gOpen = 0, vOpen = 0, gDr = 0, gCr = 0, vDr = 0, vCr = 0;
  const enriched = rows.map(r => {
    if (r.kind === 'opening') { gOpen += r.gAmt; vOpen += r.vAmt; gRun += r.gAmt; vRun += r.vAmt; }
    else {
      if (r.gAmt >= 0) gDr += r.gAmt; else gCr += Math.abs(r.gAmt);
      if (r.vAmt >= 0) vDr += r.vAmt; else vCr += Math.abs(r.vAmt);
      gRun += r.gAmt; vRun += r.vAmt;
    }
    return { ...r, gRun: +gRun.toFixed(2), vRun: +vRun.toFixed(2), runDiff: +(gRun - vRun).toFixed(2) };
  });
  const closeDiff = +(gRun - vRun).toFixed(2);
  const status = Math.abs(closeDiff) === 0 ? 'Matches vendor'
    : (Math.abs(closeDiff) <= STMT_UI.tol ? `Rounding Diff ₹${Math.abs(closeDiff).toFixed(2)}: within tolerance`
      : `Difference ₹${Math.abs(closeDiff).toFixed(2)}: check highlighted red rows`);
  return { rows: enriched, gOpen, vOpen, gDr, gCr, vDr, vCr, gClose: +gRun.toFixed(2), vClose: +vRun.toFixed(2), closeDiff, status };
}

function stmtExportVendorLedger(vendorName, fy) {
  const data = stmtGetVendorLedgerData(vendorName, fy);
  if (!data.rows.length) { toast('No FY ledger rows to export'); return; }
  const hdr = ['Date', 'Type', 'Ref No', 'Site', 'Category', 'Ugaoo Amt', 'Ugaoo Run Bal', 'Vendor Amt', 'Vendor Run Bal', 'Difference', 'UTR', 'Narration'];
  const aoa = [hdr];
  const diffRows = [];
  data.rows.forEach((r, idx) => {
    if (Math.abs(r.diff) > STMT_UI.tol) diffRows.push(idx + 1);
    aoa.push([fd(r.date), r.kind, r.refNo, r.site, r.category, Math.round(r.gAmt), Math.round(r.gRun), Math.round(r.vAmt), Math.round(r.vRun), Math.round(r.diff), r.utr || '', r.narration || '']);
  });
  const safeV = (vendorName || 'All_Vendors').replace(/\W+/g, '_').slice(0, 24);
  wbkStyled([['FY Ledger', aoa, { amtCols: [5, 6, 7, 8, 9], dateCols: [0], siteCol: 3, overdueRows: diffRows }]], `FY_Ledger_${fy}_${safeV}.xlsx`);
}

// --- C7: FY SUMMARY DASHBOARD MULTI-SHEET COLORED EXCEL EXPORT ---
function stmtExportFySummary(fy) {
  const st = ensureStmtState();
  const L = st.ledger.filter(r => r.fy === fy);
  const hp = st.histPending.filter(x => x.fy === fy);
  const acts = st.actions.filter(x => x.fy === fy);
  if (!L.length && !hp.length) { toast('No FY statement data to export'); return; }

  const fyPur = L.filter(r => r.kind === 'invoice').reduce((s, r) => s + Math.abs(r.gAmt || r.vAmt), 0);
  const fyPay = L.filter(r => r.kind === 'payment').reduce((s, r) => s + Math.abs(r.gAmt || r.vAmt), 0);
  const matchedCnt = L.filter(r => r.category === 'Matched' || r.category === 'Rounding Diff').length;
  const unalloc = L.filter(r => r.category === 'Unallocated / On-account');

  // Site-wise & Vendor-wise aggregation
  const byS = new Map(), byV = new Map();
  L.forEach(r => {
    const sk = r.site || 'Unassigned';
    if (!byS.has(sk)) byS.set(sk, { k: sk, pur: 0, pay: 0, diff: 0, cnt: 0 });
    const os = byS.get(sk);
    if (r.kind === 'invoice') os.pur += Math.abs(r.gAmt || r.vAmt);
    if (r.kind === 'payment') os.pay += Math.abs(r.gAmt || r.vAmt);
    os.diff += r.diff; os.cnt++;

    const vk = r.vendor || 'Unknown';
    if (!byV.has(vk)) byV.set(vk, { k: vk, site: sk, pur: 0, pay: 0, diff: 0, cnt: 0 });
    const ov = byV.get(vk);
    if (r.kind === 'invoice') ov.pur += Math.abs(r.gAmt || r.vAmt);
    if (r.kind === 'payment') ov.pay += Math.abs(r.gAmt || r.vAmt);
    ov.diff += r.diff; ov.cnt++;
  });

  const recoDiffRows = [];
  const recoAoa = [['Date', 'Vendor', 'Site', 'Ref No', 'Type', 'Category', 'Ugaoo Amt', 'Vendor Amt', 'Difference', 'UTR', 'Note']];
  L.forEach((r, i) => {
    if (Math.abs(r.diff) > STMT_UI.tol) recoDiffRows.push(i + 1);
    recoAoa.push([fd(r.date), r.vendor, r.site, r.refNo, r.kind, r.category, Math.round(r.gAmt), Math.round(r.vAmt), Math.round(r.diff), r.utr || '', r.note || '']);
  });

  wbkStyled([
    ['Summary', [
      ['Metric', 'Value'],
      ['Financial Year', 'FY ' + fy],
      ['FY Purchases', Math.round(fyPur)],
      ['FY Payments', Math.round(fyPay)],
      ['Closing Outstanding (App)', Math.round(sum(enr()))],
      ['Historical Pending', Math.round(hp.reduce((s, x) => s + x.amt, 0))],
      ['Unallocated Advances', Math.round(unalloc.reduce((s, x) => s + Math.abs(x.gAmt || x.vAmt), 0))],
      ['Reconciliation %', L.length ? ((matchedCnt / L.length) * 100).toFixed(1) + '%' : '0%']
    ], { amtCols: [1] }],
    ['Site-wise', [['Site', 'Entries', 'FY Purchases', 'FY Payments', 'Net Diff'], ...[...byS.values()].map(x => [x.k, x.cnt, Math.round(x.pur), Math.round(x.pay), Math.round(x.diff)])], { amtCols: [2, 3, 4], siteCol: 0 }],
    ['Vendor-wise', [['Vendor', 'Site', 'Entries', 'FY Purchases', 'FY Payments', 'Net Diff'], ...[...byV.values()].sort((a, b) => b.pur - a.pur).map(x => [x.k, x.site, x.cnt, Math.round(x.pur), Math.round(x.pay), Math.round(x.diff)])], { amtCols: [3, 4, 5], siteCol: 1 }],
    ['Reconciliation Detail', recoAoa, { amtCols: [6, 7, 8], dateCols: [0], siteCol: 2, overdueRows: recoDiffRows }],
    ['Historical Pending', [['FY', 'Vendor', 'Site', 'Ref No', 'Invoice Date', 'Amount', 'Source'], ...hp.map(x => [x.fy, x.vendor, x.site, x.refNo, fd(x.invDate), Math.round(x.amt), x.source])], { amtCols: [5], dateCols: [4], siteCol: 2 }],
    ['Unallocated', [['Date', 'Vendor', 'Site', 'Ref No', 'Amount', 'UTR', 'Narration'], ...unalloc.map(x => [fd(x.date), x.vendor, x.site, x.refNo, Math.round(Math.abs(x.gAmt || x.vAmt)), x.utr || '', x.narration || ''])], { amtCols: [4], dateCols: [0], siteCol: 2 }],
    ['Action Items', [['Priority', 'Reference', 'Amount', 'Action Required', 'Status', 'Source File'], ...acts.map(a => [a.priority, a.reference, Math.round(a.amount || 0), a.actionRequired, a.status, a.fileName || ''])], { amtCols: [2] }]
  ], `FY_Reconciliation_Report_${fy}_${TODAY}.xlsx`);
}

// --- C10: SIDEBAR INJECTION & RENDERERS ---
function stmtInjectUI() {
  const nav = $('nav.sidebar'); if (!nav) return;
  const adm = nav.querySelector('button[data-t="admin"]');
  if (!$('nav button[data-t="stmt"]')) {
    const b = document.createElement('button');
    b.dataset.t = 'stmt'; b.dataset.perm = 'statementImport';
    b.onclick = () => go('stmt');
    b.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>Statement <span class="nav-cnt" id="cnt-stmt">0</span>';
    adm ? nav.insertBefore(b, adm) : nav.appendChild(b);
  }
  if (!$('nav button[data-t="fyledger"]')) {
    const b = document.createElement('button');
    b.dataset.t = 'fyledger'; b.dataset.perm = 'statementImport';
    b.onclick = () => go('fyledger');
    b.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>FY Ledger';
    adm ? nav.insertBefore(b, adm) : nav.appendChild(b);
  }
  if (!$('#t-stmt')) { const s = document.createElement('section'); s.id = 't-stmt'; s.hidden = true; $('main').appendChild(s); }
  if (!$('#t-fyledger')) { const s = document.createElement('section'); s.id = 't-fyledger'; s.hidden = true; $('main').appendChild(s); }
}

function rStmt() {
  destroyCharts(STMT_UI.charts);
  const el = $('#t-stmt'); if (!el) return;
  const st = ensureStmtState();
  const sub = STMT_UI.subtab;

  const tabsHtml = `<div class="ptabs" style="margin-top:0">
    <button class="${sub === 'import' ? 'on' : ''}" onclick="STMT_UI.subtab='import';rStmt()">1. Upload &amp; Map</button>
    <button class="${sub === 'reco' ? 'on' : ''}" onclick="STMT_UI.subtab='reco';rStmt()">2. Reconciliation ${STMT_UI.reco ? `(${STMT_UI.reco.rows.length})` : ''}</button>
    <button class="${sub === 'hist' ? 'on' : ''}" onclick="STMT_UI.subtab='hist';rStmt()">3. Historical Pending (${st.histPending.length})</button>
    <button class="${sub === 'fydash' ? 'on' : ''}" onclick="STMT_UI.subtab='fydash';rStmt()">4. FY Summary Dashboard</button>
    <button class="${sub === 'batches' ? 'on' : ''}" onclick="STMT_UI.subtab='batches';rStmt()">5. Batches &amp; Rollback (${st.batches.length})</button>
  </div>`;

  let bodyHtml = '';

  if (sub === 'import') {
    const d = STMT_UI.draft;
    bodyHtml = `
      <div class="card">
        <div class="row-between">
          <div>
            <h3>📑 Statement &amp; Ledger Import (Ginesys · Vendor Books · Summary · Actions · Opening)</h3>
            <p class="note" style="margin:0">Upload multi-sheet Excel/CSV reconciliation workbooks. Supports 5,000+ rows with chunked parsing and auto column mapping.</p>
          </div>
          <label class="btn pri">${IC.upload} Upload Statement (.xlsx / .xls / .csv)<input type="file" accept=".xlsx,.xls,.csv" hidden onchange="stmtHandleFileUpload(event)"></label>
        </div>
        <div id="stmtProgWrap" hidden style="margin-top:12px">
          <div class="note" id="stmtProgTxt">Parsing...</div>
          <div class="pbar" style="height:10px;margin-top:4px"><i id="stmtProgFill" style="width:0%"></i></div>
        </div>
      </div>`;

    if (d) {
      const fyOpts = ['2024-25', '2025-26', '2026-27', '2027-28'];
      if (!fyOpts.includes(d.fy)) fyOpts.push(d.fy);
      bodyHtml += `
        <div class="card">
          <div class="row-between">
            <div>
              <h3>Detected Workbook: ${esc(d.fileName)}</h3>
              <p class="note" style="margin:0">Sign Convention Normalized: <b>Our Payable = +Positive</b> · <b>Our Payment = −Negative</b> (Vendor Debit = +Payable, Vendor Credit = −Payment).</p>
            </div>
            <div class="row" style="margin:0">
              <label style="font-size:12px;font-weight:600">FY:
                <select style="width:auto;margin-left:4px" onchange="STMT_UI.draft.fy=this.value;STMT_UI.fy=this.value">
                  ${fyOpts.map(fy => `<option value="${fy}" ${d.fy === fy ? 'selected' : ''}>FY ${fy}</option>`).join('')}
                </select>
              </label>
              <label style="font-size:12px;font-weight:600">Tolerance (₹):
                <input type="number" step="0.1" min="0" value="${STMT_UI.tol}" style="width:76px;margin-left:4px" onchange="STMT_UI.tol=+this.value||0">
              </label>
              <button class="btn pri" onclick="stmtRunParseAndReco()">▶ Run Reconciliation</button>
            </div>
          </div>
          ${d.sheets.map((sh, sIdx) => `
            <details class="card" style="background:var(--card-alt);margin:10px 0 0" ${sh.enabled ? 'open' : ''}>
              <summary style="cursor:pointer;font-weight:700;display:flex;flex-wrap:wrap;align-items:center;gap:8px">
                <input type="checkbox" ${sh.enabled ? 'checked' : ''} onclick="event.stopPropagation()" onchange="STMT_UI.draft.sheets[${sIdx}].enabled=this.checked">
                <span>${esc(sh.sheetName)}</span>
                <span class="pill ${sh.sourceType === 'unknown' ? 'amb' : 'ok'}">${esc(sh.sourceType.toUpperCase())}</span>
                <small class="note">Header Row: ${sh.headerRow >= 0 ? sh.headerRow + 1 : 'N/A'} · ${sh.aoa.length} rows${sh.titleVendor ? ' · Vendor: ' + esc(sh.titleVendor) : ''}</small>
              </summary>
              <div style="margin-top:10px">
                <div class="row">
                  <label style="font-size:12px">Source Type:
                    <select style="width:auto;margin-left:4px" onchange="STMT_UI.draft.sheets[${sIdx}].sourceType=this.value;rStmt()">
                      ${['ginesys', 'vendor', 'summary', 'actions', 'opening', 'unknown'].map(t => `<option value="${t}" ${sh.sourceType === t ? 'selected' : ''}>${t}</option>`).join('')}
                    </select>
                  </label>
                  ${['ginesys', 'vendor', 'opening'].includes(sh.sourceType) ? `<button class="btn xs inf" onclick="stmtSaveMappingTemplate(${sIdx})">💾 Save Mapping Template</button>` : ''}
                </div>
                ${['ginesys', 'vendor', 'opening'].includes(sh.sourceType) && sh.headers.length ? `
                  <div class="fg" style="margin:8px 0 0">
                    ${STMT_FIELDS.map(([fk, fl]) => `<label>${esc(fl)}
                      <select onchange="STMT_UI.draft.sheets[${sIdx}].map['${fk}']=+this.value">
                        <option value="-1">— Not Mapped —</option>
                        ${sh.headers.map((h, hi) => `<option value="${hi}" ${sh.map[fk] === hi ? 'selected' : ''}>${esc(h || ('Col ' + (hi + 1)))}</option>`).join('')}
                      </select>
                    </label>`).join('')}
                  </div>` : '<p class="note">Summary / Action Items sheets are parsed automatically without creating ledger transactions.</p>'}
              </div>
            </details>`).join('')}
        </div>`;
    }
  } else if (sub === 'reco') {
    const rec = STMT_UI.reco;
    if (!rec) {
      bodyHtml = '<div class="empty"><h2>No Active Reconciliation</h2><p>Go to <b>1. Upload &amp; Map</b> to upload a Ginesys / Vendor Statement workbook and run reconciliation.</p></div>';
    } else {
      const T = rec.totals;
      const cats = ['Matched', 'Rounding Diff', 'Amount Mismatch', 'Date Mismatch', 'Only in Ugaoo Books', 'Only in Vendor Books', 'Unallocated / On-account', 'Duplicate Entry', 'Running Balance Error'];
      const filtered = STMT_UI.catFilter === 'all' ? rec.rows : rec.rows.filter(r => r.category === STMT_UI.catFilter);
      const q = rec.quality;
      const qIssues = q.invalidDates + q.zeroAmts + q.gstMismatches + q.runBalErrors + q.outOfFy + q.unmappedVendors.length;

      bodyHtml = `
        ${rec.dupBatch ? `<div class="gs-banner" style="border-left-color:var(--bad)"><div><b>⚠ Duplicate Batch Warning:</b> "${esc(rec.dupBatch.fileName)}" was already imported for FY ${esc(rec.fy)} on ${esc(rec.dupBatch.atStr)}.</div></div>` : ''}
        <div class="kpis">
          ${k('Ugaoo Closing (FY ' + rec.fy + ')', inr(T.ugaoo.closing), `Open ${inr(T.ugaoo.opening)} · Pur ${inrS(T.ugaoo.purchases)} · Pay ${inrS(T.ugaoo.payments)}`, '', IC.wallet)}
          ${k('Vendor Closing', inr(T.vendor.closing), `Open ${inr(T.vendor.opening)} · Pur ${inrS(T.vendor.purchases)} · Pay ${inrS(T.vendor.payments)}`, 'inf', IC.trend)}
          ${k('Closing Difference', inr(Math.abs(T.diff.closing)), T.closingStatus, Math.abs(T.diff.closing) <= rec.tol ? 'pri' : 'bad', IC.done)}
          ${k('Pre-Apply Quality', qIssues ? qIssues + ' issue(s)' : 'All Clean', `GST:${q.gstMismatches} · RunBal:${q.runBalErrors} · OutFY:${q.outOfFy} · Unmapped:${q.unmappedVendors.length}`, qIssues ? 'amb' : 'pri', IC.alert)}
        </div>
        ${rec.summaries.length ? `<div class="card"><h3>📊 File's Own Summary vs App Computed</h3><div class="tw"><table>
          <thead><tr><th>Metric</th><th class="num">File Ugaoo</th><th class="num">App Ugaoo</th><th class="num">File Vendor</th><th class="num">App Vendor</th><th class="num">App Diff</th></tr></thead>
          <tbody>
            <tr><td>Opening</td><td class="num">${inr(rec.summaries[0].opening?.ugaoo)}</td><td class="num"><b>${inr(T.ugaoo.opening)}</b></td><td class="num">${inr(rec.summaries[0].opening?.vendor)}</td><td class="num"><b>${inr(T.vendor.opening)}</b></td><td class="num">${T.diff.opening.toFixed(2)}</td></tr>
            <tr><td>Purchases</td><td class="num">${inr(rec.summaries[0].purchases?.ugaoo)}</td><td class="num"><b>${inr(T.ugaoo.purchases)}</b></td><td class="num">${inr(rec.summaries[0].purchases?.vendor)}</td><td class="num"><b>${inr(T.vendor.purchases)}</b></td><td class="num">${T.diff.purchases.toFixed(2)}</td></tr>
            <tr><td>Payments</td><td class="num">${inr(rec.summaries[0].payments?.ugaoo)}</td><td class="num"><b>${inr(T.ugaoo.payments)}</b></td><td class="num">${inr(rec.summaries[0].payments?.vendor)}</td><td class="num"><b>${inr(T.vendor.payments)}</b></td><td class="num">${T.diff.payments.toFixed(2)}</td></tr>
            <tr class="tot"><td>Closing</td><td class="num">${inr(rec.summaries[0].closing?.ugaoo)}</td><td class="num">${inr(T.ugaoo.closing)}</td><td class="num">${inr(rec.summaries[0].closing?.vendor)}</td><td class="num">${inr(T.vendor.closing)}</td><td class="num">${T.diff.closing.toFixed(2)}</td></tr>
          </tbody></table></div></div>` : ''}
        ${rec.actions.length ? `<div class="card" style="border-left:4px solid var(--amb)"><h3>📌 Pending Actions from File (${rec.actions.length})</h3><div class="tw" style="max-height:24vh"><table>
          <thead><tr><th>Priority</th><th>Reference</th><th class="num">Amount</th><th>Action Required</th><th>Status</th></tr></thead>
          <tbody>${rec.actions.map(a => `<tr><td><span class="pill ${/high/i.test(a.priority) ? 'bad' : 'amb'}">${esc(a.priority)}</span></td><td><b>${esc(a.reference)}</b></td><td class="num">${inr(a.amount)}</td><td>${esc(a.actionRequired)}</td><td><span class="pill">${esc(a.status)}</span></td></tr>`).join('')}</tbody>
        </table></div></div>` : ''}
        <div class="card">
          <div class="row-between">
            <h3>Reconciliation Rows (${filtered.length} / ${rec.rows.length})</h3>
            <div class="row" style="margin:0">
              <button class="btn xs" onclick="STMT_UI.reco.rows.forEach(r=>r.decision='accept');rStmt()">Accept All</button>
              <button class="btn xs" onclick="STMT_UI.reco.rows.forEach(r=>r.decision='skip');rStmt()">Skip All</button>
              <button class="btn sm pri" onclick="stmtApplySelected()">${IC.check} Apply Selected (${rec.rows.filter(r => r.decision === 'accept').length})</button>
            </div>
          </div>
          <div class="chips" style="margin-bottom:12px">
            <button class="chip ${STMT_UI.catFilter === 'all' ? 'on' : ''}" onclick="STMT_UI.catFilter='all';rStmt()">All (${rec.rows.length})</button>
            ${cats.map(c => {
              const cnt = rec.rows.filter(r => r.category === c).length;
              return cnt ? `<button class="chip ${STMT_UI.catFilter === c ? 'on' : ''}" onclick="STMT_UI.catFilter='${c}';rStmt()">${esc(c)} (${cnt})</button>` : '';
            }).join('')}
          </div>
          <div class="tw" style="max-height:52vh"><table>
            <thead><tr><th>Date</th><th>Vendor</th><th>Ref No</th><th>Type</th><th>Category</th><th class="num">Ugaoo (₹)</th><th class="num">Vendor (₹)</th><th class="num">Diff</th><th>UTR / Note</th><th>Action</th></tr></thead>
            <tbody>${filtered.slice(0, 300).map(r => {
              const cls = (r.category === 'Matched' || r.category === 'Rounding Diff') ? 'ok' : (/Mismatch|Error|Only in/.test(r.category) ? 'bad' : 'amb');
              const utr = (r.g && r.g.utr) || (r.v && r.v.utr) || '';
              return `<tr>
                <td style="white-space:nowrap">${esc(fd(r.date) || 'OP')}</td>
                <td><b>${esc(r.vendor)}</b></td>
                <td>${esc(r.refNo || '—')}</td>
                <td><span class="pill">${esc(r.kind)}</span></td>
                <td><span class="pill ${cls}">${esc(r.category)}</span></td>
                <td class="num">${r.g ? r.gAmt.toLocaleString('en-IN') : '—'}</td>
                <td class="num">${r.v ? r.vAmt.toLocaleString('en-IN') : '—'}</td>
                <td class="num ${Math.abs(r.diff) > rec.tol ? 'od' : ''}">${r.diff.toFixed(2)}</td>
                <td style="font-size:11.5px;color:var(--mut)">${utr ? `<span class="utr-code">${esc(utr)}</span> ` : ''}${esc(r.note)}</td>
                <td><select style="padding:3px 6px;font-size:11.5px" onchange="const row=STMT_UI.reco.rows.find(x=>x.id==='${r.id}');if(row)row.decision=this.value">
                  <option value="accept" ${r.decision === 'accept' ? 'selected' : ''}>Accept</option>
                  <option value="skip" ${r.decision === 'skip' ? 'selected' : ''}>Skip</option>
                  <option value="review" ${r.decision === 'review' ? 'selected' : ''}>Mark for Review</option>
                </select></td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>
        </div>`;
    }
  } else if (sub === 'hist') {
    const hp = st.histPending;
    bodyHtml = `<div class="card">
      <div class="row-between"><div><h3>🕒 Historical Pending (${hp.length})</h3><p class="note" style="margin:0">Backdated unpaid statement invoices. Excluded from Active Outstanding KPIs &amp; Payment Plan until you click <b>Accept into Outstanding</b> (keeps original invoice date).</p></div></div>
      ${hp.length ? `<div class="tw" style="max-height:58vh"><table>
        <thead><tr><th>FY</th><th>Vendor</th><th>Site</th><th>Invoice / Ref No</th><th>Original Inv Date</th><th class="num">Amount</th><th>Source</th><th>Actions</th></tr></thead>
        <tbody>${hp.map((x, i) => `<tr>
          <td><span class="pill">FY ${esc(x.fy)}</span></td>
          <td><b>${esc(x.vendor)}</b></td>
          <td><span class="pill site">${esc(x.site)}</span></td>
          <td><b>${esc(x.refNo)}</b></td>
          <td>${esc(fd(x.invDate))}</td>
          <td class="num"><b>${inr(x.amt)}</b></td>
          <td>${esc(x.source)}</td>
          <td><div class="act"><button class="btn xs pri" onclick="stmtAcceptHistPending(${i})">${IC.check} Accept into Outstanding</button><button class="btn xs bad" onclick="stmtRemoveHistPending(${i})">${IC.trash}</button></div></td>
        </tr>`).join('')}</tbody>
      </table></div>` : '<p class="note" style="text-align:center;padding:24px">No historical pending records waiting for review.</p>'}
    </div>`;
  } else if (sub === 'fydash') {
    const fys = [...new Set([STMT_UI.fy, ...st.ledger.map(r => r.fy), ...st.histPending.map(r => r.fy)].filter(Boolean))].sort().reverse();
    const curFY = STMT_UI.fy;
    const L = st.ledger.filter(r => r.fy === curFY);
    const hp = st.histPending.filter(r => r.fy === curFY);
    const fyPur = L.filter(r => r.kind === 'invoice').reduce((s, r) => s + Math.abs(r.gAmt || r.vAmt), 0);
    const fyPay = L.filter(r => r.kind === 'payment').reduce((s, r) => s + Math.abs(r.gAmt || r.vAmt), 0);
    const unallocAmt = L.filter(r => r.category === 'Unallocated / On-account').reduce((s, r) => s + Math.abs(r.gAmt || r.vAmt), 0);
    const matchedCnt = L.filter(r => r.category === 'Matched' || r.category === 'Rounding Diff').length;
    const recoPct = L.length ? ((matchedCnt / L.length) * 100).toFixed(1) + '%' : '0%';
    const byS = new Map(), byV = new Map(), byM = new Map();
    L.forEach(r => {
      const sk = r.site || 'Unassigned';
      if (!byS.has(sk)) byS.set(sk, { k: sk, pur: 0, pay: 0, diff: 0 });
      if (r.kind === 'invoice') byS.get(sk).pur += Math.abs(r.gAmt || r.vAmt);
      if (r.kind === 'payment') byS.get(sk).pay += Math.abs(r.gAmt || r.vAmt);
      byS.get(sk).diff += r.diff;

      const vk = r.vendor || 'Unknown';
      if (!byV.has(vk)) byV.set(vk, { k: vk, site: sk, pur: 0, pay: 0, diff: 0 });
      if (r.kind === 'invoice') byV.get(vk).pur += Math.abs(r.gAmt || r.vAmt);
      if (r.kind === 'payment') byV.get(vk).pay += Math.abs(r.gAmt || r.vAmt);
      byV.get(vk).diff += r.diff;

      if (isValidDate(r.date)) {
        const ym = r.date.slice(0, 7);
        if (!byM.has(ym)) byM.set(ym, { pur: 0, pay: 0 });
        if (r.kind === 'invoice') byM.get(ym).pur += Math.abs(r.gAmt || r.vAmt);
        if (r.kind === 'payment') byM.get(ym).pay += Math.abs(r.gAmt || r.vAmt);
      }
    });
    const months = [...byM.keys()].sort();

    bodyHtml = `
      <div class="row-between">
        <div class="row" style="margin:0"><h3 style="margin:0">📈 FY Summary Dashboard</h3>
          <select style="width:auto" onchange="STMT_UI.fy=this.value;rStmt()">${fys.map(f => `<option value="${f}" ${f === curFY ? 'selected' : ''}>FY ${f}</option>`).join('')}</select>
        </div>
        <button class="btn sm pri" onclick="stmtExportFySummary('${esc(curFY)}')">${IC.dl} Export Multi-Sheet FY Excel</button>
      </div>
      <div class="kpis">
        ${k('FY Purchases', inr(fyPur), 'FY ' + curFY + ' statement invoices', '', IC.wallet)}
        ${k('FY Payments', inr(fyPay), 'FY ' + curFY + ' settled payments', 'pri', IC.done)}
        ${k('Closing Outstanding', inr(sum(enr())), 'Active app payables', 'bad', IC.alert)}
        ${k('Historical Pending', inr(hp.reduce((s, x) => s + x.amt, 0)), hp.length + ' awaiting review', 'amb', IC.clock)}
        ${k('Unallocated Advances', inr(unallocAmt), 'Payments without invoice ref', 'pur', IC.trend)}
        ${k('Reconciliation %', recoPct, `${matchedCnt} / ${L.length} matched`, 'pri', IC.check)}
      </div>
      <div class="card"><h3>Monthly Purchases vs Payments (FY ${esc(curFY)})</h3><div class="cv-sm"><canvas id="stmtFyChart"></canvas></div></div>
      <div class="grid">
        <div class="card"><h3>Site-wise FY Summary</h3><div class="tw"><table><thead><tr><th>Site</th><th class="num">Purchases</th><th class="num">Payments</th><th class="num">Net Diff</th></tr></thead><tbody>${[...byS.values()].map(x => `<tr><td><span class="pill site">${esc(x.k)}</span></td><td class="num">${inr(x.pur)}</td><td class="num">${inr(x.pay)}</td><td class="num ${Math.abs(x.diff) > STMT_UI.tol ? 'od' : ''}">${inr(x.diff)}</td></tr>`).join('') || '<tr><td colspan="4" class="note" style="text-align:center">No FY data yet</td></tr>'}</tbody></table></div></div>
        <div class="card"><h3>Vendor-wise FY Summary</h3><div class="tw" style="max-height:36vh"><table><thead><tr><th>Vendor</th><th class="num">Purchases</th><th class="num">Payments</th><th class="num">Net Diff</th><th>Ledger</th></tr></thead><tbody>${[...byV.values()].sort((a, b) => b.pur - a.pur).map(x => `<tr><td><b>${esc(x.k)}</b></td><td class="num">${inr(x.pur)}</td><td class="num">${inr(x.pay)}</td><td class="num ${Math.abs(x.diff) > STMT_UI.tol ? 'od' : ''}">${inr(x.diff)}</td><td><button class="btn xs inf" data-v="${esc(x.k)}" onclick="STMT_UI.ledgerVendor=this.dataset.v;STMT_UI.ledgerFY='${esc(curFY)}';go('fyledger')">View →</button></td></tr>`).join('') || '<tr><td colspan="5" class="note" style="text-align:center">No FY data yet</td></tr>'}</tbody></table></div></div>
      </div>`;

    setTimeout(() => {
      const cv = $('#stmtFyChart');
      if (!cv || !months.length) return;
      if (window.Chart) {
        initChartDefaults();
        STMT_UI.charts.push(new Chart(cv, {
          type: 'bar',
          data: {
            labels: months,
            datasets: [
              { label: 'Purchases', data: months.map(m => Math.round(byM.get(m).pur)), backgroundColor: getC('--c3'), borderRadius: 5 },
              { label: 'Payments', data: months.map(m => Math.round(byM.get(m).pay)), backgroundColor: getC('--ok'), borderRadius: 5 }
            ]
          },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { ticks: { callback: v => inrS(v) } } } }
        }));
      } else {
        // Inline SVG fallback when Chart.js is unavailable
        const maxV = Math.max(1, ...months.flatMap(m => [byM.get(m).pur, byM.get(m).pay]));
        const bars = months.map((m, i) => {
          const x = 40 + i * 56, h1 = Math.round((byM.get(m).pur / maxV) * 140), h2 = Math.round((byM.get(m).pay / maxV) * 140);
          return `<rect x="${x}" y="${160 - h1}" width="18" height="${h1}" fill="#c93b3b"/><rect x="${x + 20}" y="${160 - h2}" width="18" height="${h2}" fill="#16794c"/><text x="${x + 18}" y="176" font-size="9" text-anchor="middle">${m.slice(2)}</text>`;
        }).join('');
        cv.parentElement.innerHTML = `<svg viewBox="0 0 ${Math.max(320, months.length * 56 + 60)} 190" style="width:100%;height:190px">${bars}</svg>`;
      }
    }, 20);
  } else if (sub === 'batches') {
    const B = st.batches;
    bodyHtml = `<div class="card"><h3>🕘 Imported Statement Batches &amp; Rollback (${B.length})</h3>
      ${B.length ? `<div class="tw"><table>
        <thead><tr><th>Imported At</th><th>File Name</th><th>FY</th><th>Source</th><th class="num">Rows</th><th>User</th><th>Action</th></tr></thead>
        <tbody>${B.map((b, i) => `<tr>
          <td style="white-space:nowrap">${esc(b.atStr || b.at)}</td>
          <td><b>${esc(b.fileName)}</b></td>
          <td><span class="pill">FY ${esc(b.fy)}</span></td>
          <td>${esc(b.sourceType)}</td>
          <td class="num">${b.appliedCount || b.rowCount}</td>
          <td style="font-size:11.5px;color:var(--mut)">${esc(b.user)}</td>
          <td><button class="btn xs bad" onclick="stmtRollbackBatch(${i})">${IC.undo} Rollback</button></td>
        </tr>`).join('')}</tbody>
      </table></div>` : '<p class="note" style="text-align:center;padding:24px">No statement batches imported yet.</p>'}
    </div>`;
  }

  el.innerHTML = tabsHtml + bodyHtml;
  applyRBAC();
}

function rFyLedger() {
  const el = $('#t-fyledger'); if (!el) return;
  const st = ensureStmtState();
  const fys = [...new Set([STMT_UI.ledgerFY, ...st.ledger.map(r => r.fy)].filter(Boolean))].sort().reverse();
  const vendors = [...new Set(st.ledger.filter(r => r.fy === STMT_UI.ledgerFY).map(r => r.vendor).filter(Boolean))].sort();
  if (!STMT_UI.ledgerVendor && vendors.length) STMT_UI.ledgerVendor = vendors[0];
  const data = stmtGetVendorLedgerData(STMT_UI.ledgerVendor, STMT_UI.ledgerFY);

  el.innerHTML = `
    <div class="card">
      <div class="row-between">
        <div>
          <h3>📒 Vendor FY Ledger (Side-by-Side Reconciliation)</h3>
          <p class="note" style="margin:0">Status: <b style="color:${Math.abs(data.closeDiff) <= STMT_UI.tol ? 'var(--ok)' : 'var(--bad)'}">${esc(data.status)}</b></p>
        </div>
        <div class="row" style="margin:0">
          <select style="width:auto" onchange="STMT_UI.ledgerFY=this.value;STMT_UI.ledgerVendor='';rFyLedger()">
            ${fys.map(f => `<option value="${f}" ${f === STMT_UI.ledgerFY ? 'selected' : ''}>FY ${f}</option>`).join('')}
          </select>
          <select style="width:auto;min-width:210px" onchange="STMT_UI.ledgerVendor=this.value;rFyLedger()">
            <option value="">All Vendors in FY</option>
            ${vendors.map(v => `<option value="${esc(v)}" ${v === STMT_UI.ledgerVendor ? 'selected' : ''}>${esc(v)}</option>`).join('')}
          </select>
          <button class="btn sm pri" onclick="stmtExportVendorLedger(STMT_UI.ledgerVendor,STMT_UI.ledgerFY)">${IC.dl} Export Colored Excel</button>
        </div>
      </div>
    </div>
    <div class="kpis">
      ${k('Opening Balance', inr(data.gOpen), 'Vendor: ' + inr(data.vOpen), '', IC.wallet)}
      ${k('Total Purchases (Payable)', inr(data.gDr), 'Vendor: ' + inr(data.vDr), 'inf', IC.trend)}
      ${k('Total Payments', inr(data.gCr), 'Vendor: ' + inr(data.vCr), 'pri', IC.done)}
      ${k('Closing Balance', inr(data.gClose), `Vendor: ${inr(data.vClose)} · Diff: ${data.closeDiff.toFixed(2)}`, Math.abs(data.closeDiff) <= STMT_UI.tol ? 'pri' : 'bad', IC.alert)}
    </div>
    <div class="card">
      ${data.rows.length ? `<div class="tw" style="max-height:60vh"><table>
        <thead><tr><th>Date</th><th>Type</th><th>Ref No</th><th>Status</th><th class="num">Ugaoo Amt</th><th class="num">Ugaoo Bal</th><th class="num">Vendor Amt</th><th class="num">Vendor Bal</th><th class="num">Diff</th><th>UTR / Narration</th></tr></thead>
        <tbody>${data.rows.map(r => `<tr class="${Math.abs(r.diff) > STMT_UI.tol ? 'stmt-diff-row' : ''}">
          <td style="white-space:nowrap">${esc(fd(r.date) || 'OP')}</td>
          <td><span class="pill">${esc(r.kind)}</span></td>
          <td><b>${esc(r.refNo || '—')}</b></td>
          <td><span class="pill ${r.category === 'Matched' || r.category === 'Rounding Diff' ? 'ok' : 'bad'}">${esc(r.category)}</span></td>
          <td class="num">${r.gAmt.toLocaleString('en-IN')}</td>
          <td class="num">${r.gRun.toLocaleString('en-IN')}</td>
          <td class="num">${r.vAmt.toLocaleString('en-IN')}</td>
          <td class="num">${r.vRun.toLocaleString('en-IN')}</td>
          <td class="num ${Math.abs(r.diff) > STMT_UI.tol ? 'od' : ''}">${r.diff.toFixed(2)}</td>
          <td style="font-size:11.5px;color:var(--mut)">${r.utr ? `<span class="utr-code">${esc(r.utr)}</span> ` : ''}${esc(r.narration || r.note || '')}</td>
        </tr>`).join('')}</tbody>
      </table></div>` : '<p class="note" style="text-align:center;padding:24px">No FY Ledger entries for this selection. Import a statement in the <b>Statement</b> tab first.</p>'}
    </div>`;
}

// --- HOOK INTO RENDER, BADGES & MODULE REGISTRY ---
const _stmtOrigBadges = updateBadges;
updateBadges = function () {
  _stmtOrigBadges();
  const c = $('#cnt-stmt');
  if (c) c.textContent = ensureStmtState().histPending.length;
};

const _stmtOrigRender = render;
render = function () {
  stmtInjectUI();
  if (T === 'stmt') {
    destroyCharts(CH); destroyCharts(PLCH); updateBadges(); updateHeroStats(); rStmt(); applyRBAC();
    return;
  }
  if (T === 'fyledger') {
    destroyCharts(CH); destroyCharts(PLCH); updateBadges(); updateHeroStats(); rFyLedger(); applyRBAC();
    return;
  }
  _stmtOrigRender();
};

if (window.VPP_MODULES && typeof window.VPP_MODULES.register === 'function') {
  window.VPP_MODULES.register('statement-import', {
    version: '9.0',
    parseGst: stmtParseGstParticulars,
    parseAdjustments: stmtParseAdjustments,
    extractUtr: stmtExtractUtr,
    reconcile: stmtRunReconciliation
  });
}
