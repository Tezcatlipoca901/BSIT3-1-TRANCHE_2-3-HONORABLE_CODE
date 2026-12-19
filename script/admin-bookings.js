(function(){
WP.boot('bookings').then(ok => { if (ok) start(); });

function start(){
  const {$,$$,icon,esc,peso,fmtLeft}=WP;
  $('#icS').innerHTML=icon('search'); $('#icSort').innerHTML=icon('sort'); $('#icQ').innerHTML=icon('search').replace('class="ic ','class="ic l ');
  $('#icD1').innerHTML=icon('down').replace('class="ic ','class="ic r '); $('#icCal').innerHTML=icon('cal'); $('#icD2').innerHTML=icon('down');
  $('#prev').innerHTML=icon('left'); $('#next').innerHTML=icon('right');
  const S={tab:'pending',q:'',pkg:'',date:'all',sort:'urgent',page:1}, SIZE=10;
  const params=new URLSearchParams(location.search);
  const nations=[...new Set(WP.packages().map(p=>p.nation))];
  $('#pkg').innerHTML='<option value="">Package</option>'+nations.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
  const TABS=[['pending','Pending'],['all','All'],['confirmed','Confirmed'],['cancelled','Cancelled'],['expired','Expired']];
  const DAYS={all:0,today:1,'7d':7,'30d':30};
  const sortLabels={urgent:'Most urgent first',newest:'Newest first',oldest:'Oldest first',total:'Highest total'};

  function filtered(){
    const all=WP.bookings(), now=Date.now(), q=S.q.trim().toLowerCase();
    let r=all.filter(b=>{
      if(S.tab!=='all'&&b.status!==S.tab) return false;
      if(S.pkg&&b.nation!==S.pkg) return false;
      if(DAYS[S.date]&&b.createdAt<now-DAYS[S.date]*864e5) return false;
      if(q&&!(b.id+' '+b.client+' '+b.email+' '+b.title+' '+b.nation).toLowerCase().includes(q)) return false;
      return true;});
    const cmp={urgent:(a,b)=>(a.status==='pending'?0:1)-(b.status==='pending'?0:1)||(a.expiresAt||0)-(b.expiresAt||0)||b.createdAt-a.createdAt,
      newest:(a,b)=>b.createdAt-a.createdAt,oldest:(a,b)=>a.createdAt-b.createdAt,total:(a,b)=>b.total-a.total}[S.sort];
    return r.sort(cmp);
  }
  const stPill=s=>`<span class="pill ${s}"><i class="dot"></i>${s[0].toUpperCase()+s.slice(1)}</span>`;
  function renderTabs(){
    const all=WP.bookings(), c=t=>t==='all'?all.length:all.filter(b=>b.status===t).length;
    $('#tabs').innerHTML=TABS.map(t=>`<button class="tab${S.tab===t[0]?' active':''}" data-t="${t[0]}">${t[1]} (${c(t[0])})</button>`).join('');
  }
  function render(){
    renderTabs(); WP.refreshBadge();
    const rows=filtered(), pages=Math.max(1,Math.ceil(rows.length/SIZE)); S.page=Math.min(S.page,pages);
    const start=(S.page-1)*SIZE, view=rows.slice(start,start+SIZE);
    $('#tbl').innerHTML=`<div class="tr th"><span>Invoice</span><span>Client</span><span>Package</span><span>Passengers</span><span>Total</span><span>Status</span><span>Expires in</span><span></span></div>`+
      (view.map(b=>{const ms=b.expiresAt?b.expiresAt-Date.now():0;
        return `<div class="tr" tabindex="0" role="button" data-id="${esc(b.id)}"><span class="inv">${esc(b.id)}</span><span class="cl">${esc(b.client)}</span><span class="pk"><b>${esc(b.title)}</b><small>${esc(b.nation)} · ${WP.fmtDate(b.departure_date)}</small></span><span>${b.pax}</span><span class="tot">${peso(b.total)}</span><span class="st">${stPill(b.status)}</span><span>${b.status==='pending'?`<span class="timer${ms<2*36e5?' urgent':''}" data-exp="${b.expiresAt}">${icon('clock')}<span>${fmtLeft(ms)}</span></span>`:'<span class="dash-cell">—</span>'}</span><span class="chev">${icon('right')}</span></div>`}).join('')||'<div class="empty-row">No bookings match these filters.</div>');
    $('#count').textContent=rows.length?`${start+1} to ${start+view.length} of ${rows.length}`:'0 results';
    $('#cur').textContent=S.page; $('#prev').disabled=S.page<=1; $('#next').disabled=S.page>=pages;
  }
  $('#tabs').addEventListener('click',e=>{const b=e.target.closest('.tab');if(!b)return;S.tab=b.dataset.t;S.page=1;render();});
  const setQ=v=>{S.q=v;S.page=1;$('#q').value=v;$('#topSearch').value=v;render();};
  $('#q').addEventListener('input',e=>setQ(e.target.value)); $('#topSearch').addEventListener('input',e=>setQ(e.target.value));
  $('#pkg').addEventListener('change',e=>{S.pkg=e.target.value;S.page=1;render();});
  $('#prev').onclick=()=>{S.page--;render();}; $('#next').onclick=()=>{S.page++;render();};
  WP.dropdown($('#sortBtn'),Object.entries(sortLabels),S.sort,(v,l)=>{S.sort=v;$('#sortLbl').textContent=l;S.page=1;render();});
  WP.dropdown($('#dateBtn'),[['all','All dates'],['today','Last 24 hours'],['7d','Last 7 days'],['30d','Last 30 days']],'all',(v,l)=>{S.date=v;$('#dateLbl').textContent=v==='all'?'Date range':l;S.page=1;render();});
  $('#tbl').addEventListener('click',e=>{const r=e.target.closest('.tr[data-id]');if(r)review(r.dataset.id);});
  $('#tbl').addEventListener('keydown',e=>{if(e.key==='Enter'){const r=e.target.closest('.tr[data-id]');if(r)review(r.dataset.id);}});

  function review(id){
    const b=WP.bookingById(id); if(!b) return; const pax=WP.passengers().filter(x=>x.booking===id);
    const open=b.status==='pending'||b.status==='expired', ms=b.expiresAt?b.expiresAt-Date.now():0;
    const body=`<div style="display:flex;gap:8px;margin:0 0 14px">${stPill(b.status)}<span class="pill">${esc(b.method)} · ${esc(b.payment_status)}</span>${b.status==='pending'?`<span class="timer${ms<2*36e5?' urgent':''}">${icon('clock')}<span>${fmtLeft(ms)}</span></span>`:''}</div>
      <dl class="kv"><div><dt>Client</dt><dd>${esc(b.client)}<br><small>${esc(b.email)}</small></dd></div><div><dt>Package</dt><dd>${esc(b.title)}</dd></div><div><dt>Nation</dt><dd>${esc(b.nation)}</dd></div><div><dt>Travel dates</dt><dd>${WP.fmtDate(b.departure_date)} – ${WP.fmtDate(b.return_date)}</dd></div><div><dt>Passengers</dt><dd>${b.pax} booked · ${b.pax_entered} entered</dd></div><div><dt>Total</dt><dd>${peso(b.total)}</dd></div></dl>
      ${b.notes?`<div class="note-box"><b>Special requests:</b> ${esc(b.notes)}</div>`:''}
      ${pax.length?`<div class="note-box"><b>Travelers:</b> ${pax.map(x=>esc(x.name)).join(', ')} · <a class="link-green" href="admin-passengers.html?p=${pax[0].id}">Open manifest</a></div>`:''}
      ${b.status==='expired'?'<div class="note-box" style="background:#fdf1d6;color:#8a4b08">The payment deadline has passed. Confirm only if the payment was received.</div>':''}`;
    const acts=open?[{label:'Close',cls:''},{label:'Cancel booking',cls:'danger',onClick:()=>act(b,'cancel')},{label:'Confirm payment',cls:'primary',onClick:()=>act(b,'confirm')}]
      :b.status==='confirmed'?[{label:'Close',cls:''},{label:'Cancel booking',cls:'danger',onClick:()=>act(b,'cancel')}]:[{label:'Close',cls:''}];
    WP.modal({title:`${esc(b.id)} · ${esc(b.client)}`,sub:'Review payment and manage this reservation.',body,actions:acts,wide:true});
  }
  function act(b,what){
    WP.post('booking_'+what,{booking_id:b.booking_id}).then(()=>WP.load('bookings','departures','passengers')).then(()=>{
      const word=what==='confirm'?'confirmed':'cancelled';
      WP.logAdd('booking',`${b.id} ${word}`,`${b.client} · ${b.title} · ${peso(b.total)}`);
      WP.toast(`${b.id} ${word}`); render();
    },e=>WP.toastError(e.message));
  }
  setInterval(()=>$$('[data-exp]').forEach(t=>{const ms=t.dataset.exp-Date.now();t.lastElementChild.textContent=fmtLeft(ms);t.classList.toggle('urgent',ms<2*36e5);}),20000);
  if(params.get('q')) setQ(params.get('q')); else render();
  if(params.get('review')){S.tab='all';render();review(params.get('review'));S.tab='pending';render();}
}
})();
