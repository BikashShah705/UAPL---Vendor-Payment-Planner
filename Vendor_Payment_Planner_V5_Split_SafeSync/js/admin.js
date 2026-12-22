const _origRender=render;
render=function(){
  if(T==='admin'){
    if(!CUR_USER||CUR_USER.role!=='admin'){go('dash');return}
    destroyCharts(CH);destroyCharts(PLCH);
    const a=S.asof.split('|');$('#meta').innerHTML=S.asof?`<span class="dot"></span> ${esc(a[0])} · Updated ${fd(a[1])}`:`<span class="dot off"></span> Cloud synced`;
    updateBadges();rAdmin();
  }else{_origRender();}
  updateHeroStats();applyRBAC();
};

function rAdmin(){
  $('#t-admin').innerHTML=`
  <div class="kpis">${k('Auth Provider','Firebase Auth','Managed in Firebase Console','pri',IC.user)}${k('Auto-Lock Timer',SEC.timeoutMin+' Min','Inactivity security lock','amb',IC.clock)}${k('Audit Logs',SEC.logs.length,'Recent security events','',IC.alert)}${k('Cache Security','Zero Local','RAM + Cloud Only','pri',IC.done)}</div>
  <div class="adm-grid">
    <div class="card"><h3>Ugaoo Branding &amp; HD Photo Theme</h3><div class="fld" style="margin-bottom:10px"><span>Dashboard Heading</span><input id="ugT" value="${esc(SEC.title)}"></div><div class="fld" style="margin-bottom:12px"><span>Subtitle</span><input id="ugS" value="${esc(SEC.sub)}"></div><div class="row"><label class="btn sm pri">Upload Ugaoo Logo<input type="file" accept="image/*" hidden onchange="ugImg(event,'logo')"></label><label class="btn sm">Upload Banner Photo<input type="file" accept="image/*" hidden onchange="ugImg(event,'banner')"></label><button class="btn sm ghost" onclick="SEC.logo='';SEC.banner='';svSec();applyBranding();toast('Reset to default botanical theme')">Reset</button></div><button class="btn sm pri" onclick="SEC.title=$('#ugT').value.trim()||'Ugaoo Agritech';SEC.sub=$('#ugS').value.trim();svSec();applyBranding();updateHeroStats();addLog('Branding Updated');toast('Branding saved')">Save Branding</button></div>
    <div class="card"><h3>Security &amp; Staff UI Controls</h3><div class="adm-switch"><div><span>Show Upload Buttons to Staff</span><small>Firebase Rules restrict database writes to Admin UIDs</small></div><input type="checkbox" ${SEC.perms.staffUpload?'checked':''} onchange="SEC.perms.staffUpload=this.checked;svSec();addLog('Permission Changed','staffUpload='+this.checked)"></div><div class="adm-switch"><div><span>Show Edit / Mark Paid to Staff</span><small>UI visibility for viewer accounts</small></div><input type="checkbox" ${SEC.perms.staffEdit?'checked':''} onchange="SEC.perms.staffEdit=this.checked;svSec();addLog('Permission Changed','staffEdit='+this.checked)"></div><div class="adm-switch"><div><span>Show Delete Buttons to Staff</span><small>UI visibility for viewer accounts</small></div><input type="checkbox" ${SEC.perms.staffDelete?'checked':''} onchange="SEC.perms.staffDelete=this.checked;svSec();addLog('Permission Changed','staffDelete='+this.checked)"></div><div class="adm-switch"><div><span>Allow Staff Backup Download</span><small>Export local JSON snapshot</small></div><input type="checkbox" ${SEC.perms.staffBackup?'checked':''} onchange="SEC.perms.staffBackup=this.checked;svSec();addLog('Permission Changed','staffBackup='+this.checked)"></div><div class="bar" style="margin:10px 0 0;grid-template-columns:1fr"><label class="fld"><span>Auto-Lock Inactivity Timer (Minutes, 0 = Off)</span><input type="number" min="0" max="240" value="${SEC.timeoutMin}" onchange="SEC.timeoutMin=+this.value||0;svSec();resetIdle();toast('Timeout updated')"></label></div></div>
  </div>
  <div class="card" style="margin-top:16px"><div class="row-between"><h3>User Access Management (Add / Remove Staff)</h3><a class="btn sm pri" href="https://console.firebase.google.com/" target="_blank">Open Firebase Users Console</a></div><p class="note">To grant access to a new staff member or immediately revoke an ex-employee's access, add or delete their email in <b>Firebase Console → Build → Authentication → Users</b>. Removed users are blocked at the database server immediately.</p></div>
  <div class="card"><div class="row-between"><h3>Security Activity Log</h3><button class="btn xs ghost" onclick="SEC.logs=[];svSec();rAdmin()">Clear Logs</button></div><div class="tw" style="max-height:42vh"><table><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Details</th></tr></thead><tbody>${SEC.logs.length?SEC.logs.map(l=>`<tr><td style="white-space:nowrap;color:var(--mut)">${esc(l.at)}</td><td><b>${esc(l.who)}</b></td><td><span class="pill">${esc(l.action)}</span></td><td>${esc(l.detail)}</td></tr>`).join(''):'<tr><td colspan="4" style="text-align:center;color:var(--mut)">No activity logged yet</td></tr>'}</tbody></table></div></div>`;
}

function ugImg(e,key){
  const f=e.target.files[0];e.target.value='';if(!f)return;toast('Optimizing HD image...');
  const r=new FileReader();
  r.onload=ev=>{const img=new Image();img.onload=()=>{const maxDim=key==='logo'?512:1600;let w=img.width,h=img.height;if(w>maxDim||h>maxDim){if(w>=h){h=Math.round(h*(maxDim/w));w=maxDim}else{w=Math.round(w*(maxDim/h));h=maxDim}}const cv=document.createElement('canvas');cv.width=w;cv.height=h;cv.getContext('2d').drawImage(img,0,0,w,h);SEC[key]=cv.toDataURL(key==='logo'?'image/webp':'image/jpeg',0.85);if(svSec()){applyBranding();addLog('Updated '+key,`${w}x${h}px`);toast('Ugaoo '+key+' saved in HD!')}};img.onerror=()=>toast('Could not process this image');img.src=ev.target.result;};
  r.readAsDataURL(f);
}
