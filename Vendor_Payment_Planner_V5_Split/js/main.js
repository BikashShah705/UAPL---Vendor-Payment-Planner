/* === APPLICATION STARTUP === */
injectAdminUI();
injectFinTabs();
v7Inject();
applyBranding();
updateGSheetUI(SEC.gsheet?.url ? 'idle' : 'off');

if (CUR_USER) {
  startNewSession();
  $('#authGate').hidden = true;
  resetIdle();
  applyRBAC();
  cloudPull();
  startGSheetAutoTimer();
} else {
  ['inv', 'paid', 'master', 'asof', 'sec'].forEach(k => {
    try { localStorage.removeItem('vpp2_' + k); } catch (e) {}
  });
  S = { inv: [], paid: [], master: [], asof: '', utr: [] };
  render();
  $('#authGate').hidden = false;
}

updateBadges();
xlEnhanceTables();
