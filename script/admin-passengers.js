(function(){
  if(!WP.mount('passengers')) return;
  const {$,$$,icon,esc}=WP;
  const params=new URLSearchParams(location.search);
  $('#icS').innerHTML=icon('search'); $('#icQ').innerHTML=icon('search').replace('class="ic ','class="ic l ');
  $('#icD1').innerHTML=icon('down').replace('class="ic ','class="ic r '); $('#icD2').innerHTML=icon('down').replace('class="ic ','class="ic r ');
  const initials=n=>n.split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const S={pkg:'kyoto',dep:'',q:'',sel:null};
  const first=params.get('p'); if(first){const x=WP.passengers().find(p=>p.id===first); if(x){S.pkg=x.pkg;S.sel=x.id;}}
  $('#pkg').innerHTML=WP.packages().map(p=>`<option value="${p.id}"${p.id===S.pkg?' selected':''}>${esc(p.title)}</option>`).join('');
  const stCls=s=>`<span class="pill ${s}"><i class="dot"></i>${s[0].toUpperCase()+s.slice(1)}</span>`;
  function deps(){const p=WP.pkgById(S.pkg);$('#dep').innerHTML='<option value="">All dates</option>'+(p?`<option value="${p.date}">${WP.fmtDate(p.date)}</option>`:'');S.dep='';}
  const rows=()=>{const q=S.q.trim().toLowerCase();return WP.passengers().filter(p=>p.pkg===S.pkg&&(!S.dep||(WP.pkgById(p.pkg)||{}).date===S.dep)&&(!q||(p.name+' '+p.booking).toLowerCase().includes(q)));};
  function render(){
    const r=rows(); if(!r.find(p=>p.id===S.sel)) S.sel=r[0]?r[0].id:null;
    $('#list').innerHTML=r.map(p=>`<li><button class="mf-item${p.id===S.sel?' sel':''}" data-id="${p.id}"><span class="mf-av">${initials(p.name)}</span><div><b>${esc(p.name)}</b><small>${p.cat} · ${p.booking}</small></div>${stCls(p.status)}</button></li>`).join('')||'<li class="dt-empty">No passengers match.</li>';
    $('#foot').textContent=`${WP.passengers().filter(p=>p.pkg===S.pkg).length} passengers on this package`;
    detail();
  }
  function detail(){
    const p=WP.passengers().find(x=>x.id===S.sel), d=$('#detail');
    $('#crumbs').innerHTML=p?`<a href="admin-passengers.html">Passengers</a>${icon('right')}<b>${esc(p.name)}</b>`:'<b>Passengers</b>';
    if(!p){d.innerHTML='<div class="card dt-empty">Select a passenger to see their profile.</div>';return;}
    const pk=WP.pkgById(p.pkg)||{};
    d.innerHTML=`<section class="card dt-top"><span class="dt-av">${initials(p.name)}</span><div><small>Passenger profile</small><h2>${esc(p.name)}</h2><div class="pills"><span class="pill">${p.cat}, ${p.age}</span>${stCls(p.status)}</div></div>
      <div class="acts"><button class="btn" id="edit">${icon('edit')}Edit passenger</button><button class="btn danger" id="rm">${icon('trash')}Remove</button></div></section>
      <div class="dt-grid">
      <section class="card lift dt-card"><div class="c-title"><span class="ibox">${icon('users')}</span><h3>Personal details</h3></div><dl><div><dt>Full name</dt><dd>${esc(p.name)}</dd></div><div><dt>Age and category</dt><dd>${p.age} years · ${p.cat}</dd></div><div><dt>Contact number</dt><dd>${esc(p.contact)}</dd></div></dl></section>
      <section class="card lift dt-card"><div class="c-title"><span class="ibox">${icon('phone')}</span><h3>Emergency contact</h3></div><dl><div><dt>Name</dt><dd>${esc(p.emp.name)}</dd></div><div><dt>Relationship</dt><dd>${esc(p.emp.rel)}</dd></div><div><dt>Phone number</dt><dd>${esc(p.emp.phone)}</dd></div></dl></section>
      <section class="card lift dt-card"><div class="c-title"><span class="ibox">${icon('notes')}</span><h3>Notes</h3></div><div class="note">${p.notes?esc(p.notes):'No notes for this passenger.'}</div></section>
      <section class="card lift dt-card"><div class="c-title"><span class="ibox">${icon('ticket')}</span><h3>Booking</h3></div>
        <div class="bk-row"><a class="link-green" href="admin-bookings.html?review=${p.booking}">${p.booking}</a>${stCls(p.status)}</div>
        <dl><div><dt>Package title</dt><dd>${esc(pk.title||'—')}</dd></div><div class="two"><div><dt>Nation</dt><dd>${esc(pk.nation||'—')}</dd></div><div><dt>Departure date</dt><dd>${pk.date?WP.fmtDate(pk.date):'—'}</dd></div></div></dl>
        <a class="link-green open" href="admin-bookings.html?review=${p.booking}">Open booking ${icon('upright')}</a><div class="fine">Editing a passenger does not change the invoice total.</div></section></div>`;
    $('#edit').onclick=()=>edit(p); $('#rm').onclick=()=>remove(p);
  }
  function edit(p){
    const body=`<div class="form"><div class="full"><label>Full name</label><input class="input" id="e_name" value="${esc(p.name)}"></div>
      <div><label>Age</label><input class="input" type="number" min="0" max="120" id="e_age" value="${p.age}"></div><div><label>Contact number</label><input class="input" id="e_contact" value="${esc(p.contact)}"></div>
      <div><label>Emergency contact</label><input class="input" id="e_en" value="${esc(p.emp.name)}"></div><div><label>Relationship</label><input class="input" id="e_er" value="${esc(p.emp.rel)}"></div>
      <div class="full"><label>Emergency phone</label><input class="input" id="e_ep" value="${esc(p.emp.phone)}"></div><div class="full"><label>Notes</label><textarea class="input" id="e_notes">${esc(p.notes)}</textarea></div></div><p style="margin:12px 0 0;color:var(--muted);font-size:14px">Editing a passenger does not change the invoice total.</p>`;
    WP.modal({title:'Edit passenger',sub:esc(p.name)+' · '+p.booking,body,wide:true,actions:[{label:'Cancel'},{label:'Save changes',cls:'primary',onClick:()=>{
      const v=k=>$('#e_'+k).value.trim(); if(!v('name')) return false;
      WP.state().pax[p.id]={name:v('name'),age:Math.max(0,+v('age')||0),contact:v('contact'),emp:{name:v('en'),rel:v('er'),phone:v('ep')},notes:v('notes')};
      WP.logAdd('passenger','Passenger updated',`${v('name')} · ${p.booking}`);WP.save();WP.toast('Passenger updated');render();}}]});
  }
  function remove(p){
    WP.modal({title:'Remove passenger?',sub:esc(p.name)+' · '+p.booking,body:'<p style="color:var(--muted);margin:8px 0">They will be taken off this manifest. The invoice total stays the same. Sample data only.</p>',actions:[{label:'Keep passenger'},{label:'Remove',cls:'danger-solid',onClick:()=>{WP.state().removed.push(p.id);WP.logAdd('passenger','Passenger removed',`${p.name} · ${p.booking}`);WP.save();WP.toast('Passenger removed');render();}}]});
  }
  $('#list').addEventListener('click',e=>{const b=e.target.closest('.mf-item');if(b){S.sel=b.dataset.id;render();}});
  const setQ=v=>{S.q=v;$('#q').value=v;$('#topSearch').value=v;render();};
  $('#q').addEventListener('input',e=>setQ(e.target.value)); $('#topSearch').addEventListener('input',e=>setQ(e.target.value));
  $('#pkg').onchange=e=>{S.pkg=e.target.value;S.sel=null;deps();render();}; $('#dep').onchange=e=>{S.dep=e.target.value;render();};
  deps(); render();
})();
