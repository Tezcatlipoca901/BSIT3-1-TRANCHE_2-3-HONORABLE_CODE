(function(){
WP.boot('passengers').then(ok => { if (ok) start(); });

/* The ERD stores a passenger's full name, age and note. Contact details come from the
   customer account that made the booking. */
function start(){
  const {$,$$,icon,esc}=WP;
  const params=new URLSearchParams(location.search);
  $('#icS').innerHTML=icon('search'); $('#icQ').innerHTML=icon('search').replace('class="ic ','class="ic l ');
  $('#icD1').innerHTML=icon('down').replace('class="ic ','class="ic r '); $('#icD2').innerHTML=icon('down').replace('class="ic ','class="ic r ');
  const initials=n=>n.split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const nations=()=>[...new Set(WP.packages().map(p=>p.nation))];
  const withPax=WP.passengers()[0];
  const S={pkg:withPax?withPax.nation:(nations()[0]||''),dep:'',q:'',sel:null};
  const first=params.get('p'); if(first){const x=WP.passengers().find(p=>String(p.id)===first); if(x){S.pkg=x.nation;S.sel=x.id;}}
  $('#pkg').innerHTML=nations().map(n=>`<option value="${esc(n)}"${n===S.pkg?' selected':''}>${esc(n)}</option>`).join('');
  const stCls=s=>`<span class="pill ${s}"><i class="dot"></i>${s[0].toUpperCase()+s.slice(1)}</span>`;
  function deps(){
    const dates=[...new Set(WP.passengers().filter(p=>p.nation===S.pkg).map(p=>p.date))].sort();
    $('#dep').innerHTML='<option value="">All dates</option>'+dates.map(d=>`<option value="${d}">${WP.fmtDate(d)}</option>`).join('');S.dep='';
  }
  const rows=()=>{const q=S.q.trim().toLowerCase();return WP.passengers().filter(p=>p.nation===S.pkg&&(!S.dep||p.date===S.dep)&&(!q||(p.name+' '+p.booking+' '+p.booker).toLowerCase().includes(q)));};
  function render(){
    const r=rows(); if(!r.find(p=>p.id===S.sel)) S.sel=r[0]?r[0].id:null;
    $('#list').innerHTML=r.map(p=>`<li><button class="mf-item${p.id===S.sel?' sel':''}" data-id="${p.id}"><span class="mf-av">${esc(initials(p.name))}</span><div><b>${esc(p.name)}</b><small>${p.cat} · ${esc(p.booking)}</small></div>${stCls(p.status)}</button></li>`).join('')||'<li class="dt-empty">No passengers match.</li>';
    $('#foot').textContent=`${WP.passengers().filter(p=>p.nation===S.pkg).length} passengers on ${S.pkg||'this package'}`;
    detail();
  }
  function detail(){
    const p=WP.passengers().find(x=>x.id===S.sel), d=$('#detail');
    $('#crumbs').innerHTML=p?`<a href="admin-passengers.html">Passengers</a>${icon('right')}<b>${esc(p.name)}</b>`:'<b>Passengers</b>';
    if(!p){d.innerHTML='<div class="card dt-empty">Select a passenger to see their profile.</div>';return;}
    d.innerHTML=`<section class="card dt-top"><span class="dt-av">${esc(initials(p.name))}</span><div><small>Passenger profile</small><h2>${esc(p.name)}</h2><div class="pills"><span class="pill">${p.cat}, ${p.age}</span>${stCls(p.status)}</div></div>
      <div class="acts"><button class="btn" id="edit">${icon('edit')}Edit passenger</button><button class="btn danger" id="rm">${icon('trash')}Remove</button></div></section>
      <div class="dt-grid">
      <section class="card lift dt-card"><div class="c-title"><span class="ibox">${icon('users')}</span><h3>Personal details</h3></div><dl><div><dt>Full name</dt><dd>${esc(p.name)}</dd></div><div><dt>Age and category</dt><dd>${p.age} years · ${p.cat}</dd></div></dl></section>
      <section class="card lift dt-card"><div class="c-title"><span class="ibox">${icon('phone')}</span><h3>Booked by</h3></div><dl><div><dt>Name</dt><dd>${esc(p.booker)}</dd></div><div><dt>Phone number</dt><dd>${esc(p.phone||'—')}</dd></div></dl></section>
      <section class="card lift dt-card"><div class="c-title"><span class="ibox">${icon('notes')}</span><h3>Notes</h3></div><div class="note">${p.notes?esc(p.notes):'No notes for this passenger.'}</div></section>
      <section class="card lift dt-card"><div class="c-title"><span class="ibox">${icon('ticket')}</span><h3>Booking</h3></div>
        <div class="bk-row"><a class="link-green" href="admin-bookings.html?review=${encodeURIComponent(p.booking)}">${esc(p.booking)}</a>${stCls(p.status)}</div>
        <dl><div><dt>Package title</dt><dd>${esc(p.title)}</dd></div><div class="two"><div><dt>Nation</dt><dd>${esc(p.nation)}</dd></div><div><dt>Departure date</dt><dd>${WP.fmtDate(p.date)}</dd></div></div></dl>
        <a class="link-green open" href="admin-bookings.html?review=${encodeURIComponent(p.booking)}">Open booking ${icon('upright')}</a><div class="fine">Editing a passenger does not change the invoice total.</div></section></div>`;
    $('#edit').onclick=()=>edit(p); $('#rm').onclick=()=>remove(p);
  }
  const reload=()=>WP.load('passengers','bookings').then(render);
  function edit(p){
    const body=`<div class="form"><div class="full"><label>Full name</label><input class="input" id="e_name" maxlength="60" value="${esc(p.name)}"></div>
      <div><label>Age</label><input class="input" type="number" min="0" max="120" id="e_age" value="${p.age}"></div><div></div>
      <div class="full"><label>Notes</label><textarea class="input" id="e_notes" maxlength="300">${esc(p.notes)}</textarea></div></div>
      <p id="e_err" style="color:var(--red);font-weight:600;margin:12px 0 0;display:none"></p><p style="margin:12px 0 0;color:var(--muted);font-size:14px">Editing a passenger does not change the invoice total.</p>`;
    WP.modal({title:'Edit passenger',sub:esc(p.name)+' · '+esc(p.booking),body,wide:true,actions:[{label:'Cancel'},{label:'Save changes',cls:'primary',onClick:ov=>{
      const v=k=>$('#e_'+k).value.trim(), err=$('#e_err');
      WP.post('passenger_save',{passenger_id:p.id,full_name:v('name'),age:v('age'),note:v('notes')}).then(()=>{
        WP.logAdd('passenger','Passenger updated',`${v('name')} · ${p.booking}`);WP.toast('Passenger updated');ov.remove();reload();
      },e=>{err.textContent=e.message;err.style.display='block';});
      return false;}}]});
  }
  function remove(p){
    WP.modal({title:'Remove passenger?',sub:esc(p.name)+' · '+esc(p.booking),body:'<p style="color:var(--muted);margin:8px 0">They will be taken off this manifest. The invoice total stays the same.</p>',actions:[{label:'Keep passenger'},{label:'Remove',cls:'danger-solid',onClick:()=>{
      WP.post('passenger_delete',{passenger_id:p.id}).then(()=>{WP.logAdd('passenger','Passenger removed',`${p.name} · ${p.booking}`);WP.toast('Passenger removed');reload();},e=>WP.toastError(e.message));}}]});
  }
  $('#list').addEventListener('click',e=>{const b=e.target.closest('.mf-item');if(b){S.sel=+b.dataset.id;render();}});
  const setQ=v=>{S.q=v;$('#q').value=v;$('#topSearch').value=v;render();};
  $('#q').addEventListener('input',e=>setQ(e.target.value)); $('#topSearch').addEventListener('input',e=>setQ(e.target.value));
  $('#pkg').onchange=e=>{S.pkg=e.target.value;S.sel=null;deps();render();}; $('#dep').onchange=e=>{S.dep=e.target.value;render();};
  deps(); render();
}
})();
