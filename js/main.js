/* === APPLICATION STARTUP === */
injectAdminUI();
injectFinTabs();
v7Inject();
applyBranding();
updateGSheetUI(SEC.gsheet?.url ? 'idle' : 'off');

if (CUR_USER) {
  startNewSession();
  setAppVisible(true);
  $('#authGate').hidden = true;
  resetIdle();
  applyRBAC();
  cloudPull();
  startGSheetAutoTimer();
} else {
  setAppVisible(false);
  ['inv', 'paid', 'master', 'asof', 'sec'].forEach(k => {
    try { localStorage.removeItem('vpp2_' + k); } catch (e) {}
  });
  S = { inv: [], paid: [], master: [], asof: '', utr: [] };
  render();
  $('#authGate').hidden = false;
  try {
    const lmsg = sessionStorage.getItem('vpp2_logout_msg');
    if (lmsg) {
      sessionStorage.removeItem('vpp2_logout_msg');
      const el = $('#lgErr');
      if (el) el.textContent = lmsg;
    }
  } catch (e) {}
}

window.addEventListener('pageshow', e => {
  if (e.persisted && !sessionStorage.getItem('vpp2_session')) {
    setAppVisible(false);
    const g = $('#authGate');
    if (g) g.hidden = false;
    location.replace(location.pathname);
  }
});

updateBadges();
xlEnhanceTables();
