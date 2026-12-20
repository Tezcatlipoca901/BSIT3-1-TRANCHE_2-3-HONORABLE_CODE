/* waypointgo. admin — Inquiries: questions from the "Ask a Question" form (inquiries table).
   Statuses: new -> replied -> closed (and back to new with Reopen). Each change is saved by api/admin.php,
   which also writes the Activity Log entry. Replies are sent from the admin's own email app (mailto link). */
(function(){
  'use strict';
// An old cached admin-shared.js has no inquiries: say so instead of showing an empty page.
if(typeof WP.inquiries!=='function'){
  const box=document.createElement('div');box.setAttribute('role','alert');
  box.style.cssText='margin:16px;padding:14px 18px;border-radius:12px;background:#fdf1d6;color:#784600;font-weight:600';
  box.textContent='This page was updated. Press Ctrl+F5 to load the newest version.';
  (document.querySelector('main')||document.body).prepend(box);
  return;
}
WP.boot('inquiries').then(ok=>{if(ok)start();});
function start(){
  const {$,icon,esc}=WP;
  const params=new URLSearchParams(location.search);
  const tabs=[['new','New'],['replied','Replied'],['closed','Closed'],['all','All']];
  const LABEL={new:'New',replied:'Replied',closed:'Closed'};
  const PILL={new:'pending',replied:'confirmed',closed:'expired'};   // shared pill colours: amber, green, grey
  const S={tab:'new',q:'',pkg:'',page:1};
  const SIZE=20;
  const stamp=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})+' · '+
    new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
  const pill=s=>'<span class="pill '+PILL[s]+'"><i class="dot"></i>'+LABEL[s]+'</span>';
  const short=(s,n)=>s.length>n?s.slice(0,n).trimEnd()+'…':s;
  const all=()=>WP.inquiries();
  const byId=id=>all().find(i=>i.id===+id);

  $('#inqSearchIcon').innerHTML=icon('search');
  $('#inqPrev').innerHTML=icon('left');$('#inqNext').innerHTML=icon('right');
  const nations=[...new Set(all().map(i=>i.nation).filter(Boolean).concat(WP.packages().map(p=>p.nation)))].sort();
  $('#inqPkg').innerHTML='<option value="">All Packages</option><option value="-">General (no package)</option>'+
    nations.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');

  function filtered(){
    const q=S.q.trim().toLowerCase();
    return all().filter(i=>(S.tab==='all'||i.status===S.tab)&&
      (!S.pkg||(S.pkg==='-'?!i.nation:i.nation===S.pkg))&&
      (!q||[i.name,i.email,i.phone,i.message,i.nation].join(' ').toLowerCase().includes(q)));
  }
  function render(){
    const count=t=>t==='all'?all().length:all().filter(i=>i.status===t).length;
    $('#inqTabs').innerHTML=tabs.map(([v,l])=>'<button class="admin-filter-tab'+(S.tab===v?' active':'')+'" data-tab="'+v+'" aria-pressed="'+(S.tab===v)+'">'+l+' ('+count(v)+')</button>').join('');
    const rows=filtered(), pages=Math.max(1,Math.ceil(rows.length/SIZE));
    S.page=Math.min(S.page,pages);
    const view=rows.slice((S.page-1)*SIZE,S.page*SIZE);
    $('#inqCount').textContent=rows.length+(rows.length===1?' question':' questions');
    $('#inqRows').innerHTML=view.length?view.map(i=>
      '<tr class="activity-entry inquiry-row" data-id="'+i.id+'" tabindex="0">'+
        '<td><time>'+esc(stamp(i.t))+'</time></td>'+
        '<td><b>'+esc(i.name)+'</b><small>'+esc(i.email)+(i.member?' · Customer account':' · Guest')+'</small></td>'+
        '<td>'+(i.nation?esc(i.nation):'<span class="activity-muted">General</span>')+'</td>'+
        '<td class="inquiry-snippet">'+esc(short(i.message,110))+'</td>'+
        '<td>'+pill(i.status)+'</td>'+
        '<td><button class="activity-expand" type="button" data-open="'+i.id+'" aria-label="Open question from '+esc(i.name)+'">'+icon('right')+'</button></td>'+
      '</tr>').join(''):
      '<tr><td colspan="6"><div class="activity-empty"><p>'+(all().length?'No questions match these filters.':'No questions yet. They appear here when someone uses the "Ask a Question" form.')+'</p></div></td></tr>';
    $('#inqPage').textContent='Page '+S.page+' of '+pages;
    $('#inqPrev').disabled=S.page<=1;$('#inqNext').disabled=S.page>=pages;
    WP.refreshBadge();
  }

  function setStatus(i,status,m){
    const log={changes:[{field:'Status',before:LABEL[i.status],after:LABEL[status]}]};
    return WP.post('inquiry_status',{inquiry_id:i.id,status,log}).then(()=>{
      i.status=status;   // same object as in the shared cache
      WP.toast({new:'Question reopened',replied:'Marked as replied',closed:'Question closed'}[status]);
      if(m)m.close();render();
    },e=>WP.toastError(e.message));
  }
  function mailto(i){
    const quote=i.message.split(/\r?\n/).map(l=>'> '+l).join('\n');
    return 'mailto:'+encodeURIComponent(i.email)+'?subject='+encodeURIComponent('Re: Your question to WaypointGO'+(i.nation?' ('+i.nation+')':''))+
      '&body='+encodeURIComponent('Hi '+i.name+',\n\nThank you for your question.\n\n\n\nWaypointGO\n\n'+quote);
  }
  function open(id){
    const i=byId(id);if(!i)return;
    const pkg=i.package_id?WP.pkgById(i.package_id):null;
    const body='<div class="inquiry-detail">'+
      '<div class="inquiry-meta">'+
        '<div><span>From</span><b>'+esc(i.name)+'</b><small>'+(i.member?'Customer account':'Guest (not signed in)')+'</small></div>'+
        '<div><span>Email</span><a href="mailto:'+esc(i.email)+'">'+esc(i.email)+'</a></div>'+
        '<div><span>Phone</span>'+(i.phone?'<a href="tel:'+esc(i.phone.replace(/[^\d+]/g,''))+'">'+esc(i.phone)+'</a>':'<b>—</b>')+'</div>'+
        '<div><span>Package</span>'+(pkg?'<a href="admin-packages.html?q='+encodeURIComponent(pkg.title)+'">'+esc(i.nation)+'</a>':'<b>'+(i.nation?esc(i.nation):'General question')+'</b>')+'</div>'+
        '<div><span>Received</span><b>'+esc(stamp(i.t))+'</b></div>'+
        '<div><span>Status</span>'+pill(i.status)+'</div>'+
      '</div>'+
      '<h3>Question</h3><p class="inquiry-message">'+esc(i.message)+'</p>'+
      (i.status==='new'?'<p class="inquiry-hint">Reply by email opens your email app with the question quoted. After you send it, mark the question as replied.</p>':'')+
    '</div>';
    const reply={label:'Reply by Email',cls:'primary',close:false,onClick:()=>{location.href=mailto(i);}};
    const actions=i.status==='new'?[{label:'Close Question',onClick:m=>setStatus(i,'closed',m),close:false},{label:'Mark as Replied',onClick:m=>setStatus(i,'replied',m),close:false},reply]:
      i.status==='replied'?[{label:'Reopen',onClick:m=>setStatus(i,'new',m),close:false},{label:'Close Question',onClick:m=>setStatus(i,'closed',m),close:false},reply]:
      [{label:'Reopen',onClick:m=>setStatus(i,'new',m),close:false}];
    const m=WP.modal({title:'Question from '+esc(i.name),sub:esc(i.email),body,actions,wide:true});
    // modal() passes its overlay element to onClick; give the handlers the modal itself so they can close it
    m.el.querySelectorAll('.m-foot .btn').forEach((b,n)=>{const a=actions[n];if(a.onClick&&a!==reply)b.onclick=()=>a.onClick(m);});
  }

  $('#inqTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b){S.tab=b.dataset.tab;S.page=1;render();}});
  $('#inqSearch').addEventListener('input',e=>{S.q=e.target.value;S.page=1;render();});
  $('#inqPkg').addEventListener('change',e=>{S.pkg=e.target.value;S.page=1;render();});
  $('#inqPrev').onclick=()=>{S.page--;render();};
  $('#inqNext').onclick=()=>{S.page++;render();};
  $('#inqRows').addEventListener('click',e=>{const r=e.target.closest('[data-id]');if(r)open(r.dataset.id);});
  $('#inqRows').addEventListener('keydown',e=>{const r=e.target.closest('[data-id]');if(r&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(r.dataset.id);}});

  // Opened from Quick Search or the Activity Log: admin-inquiries.html?i=<id>
  const linked=params.get('i')&&byId(params.get('i'));
  if(linked){S.tab='all';render();open(linked.id);}else render();
}
})();
