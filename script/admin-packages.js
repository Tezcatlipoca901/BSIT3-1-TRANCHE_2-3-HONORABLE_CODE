(function(){
  if(!WP.mount('packages')) return;
  const {$,$$,icon,esc,peso}=WP;
  $('#icS').innerHTML=icon('search'); $('#icD1').innerHTML=icon('down').replace('class="ic ','class="ic r '); $('#icD2').innerHTML=icon('down').replace('class="ic ','class="ic r ');
  $('#icPlus').innerHTML=icon('plus');
  const S={tab:'all',nation:'',sort:'soon',q:new URLSearchParams(location.search).get('q')||''};
  $('#topSearch').value=S.q;
  const TABS=[['all','All'],['active','Active'],['sold-out','Sold out'],['archived','Archived']];
  const art=WP.art;
  function nations(){return [...new Set(WP.packages().map(p=>p.nation))].sort();}
  function renderNations(){const cur=S.nation;$('#nation').innerHTML='<option value="">Nation</option>'+nations().map(n=>`<option${n===cur?' selected':''}>${esc(n)}</option>`).join('');}
  function list(){
    const q=S.q.trim().toLowerCase();
    const r=WP.packages().filter(p=>(S.tab==='all'||WP.pkgStatus(p)===S.tab)&&(!S.nation||p.nation===S.nation)&&(!q||(p.title+' '+p.nation).toLowerCase().includes(q)));
    const c={soon:(a,b)=>a.date.localeCompare(b.date),late:(a,b)=>b.date.localeCompare(a.date),price:(a,b)=>a.price-b.price,booked:(a,b)=>b.booked/b.seats-a.booked/a.seats}[S.sort];
    return r.sort(c);
  }
  const label={active:'Active','sold-out':'Sold out',archived:'Archived'};
  function render(){
    const all=WP.packages(), cnt=t=>t==='all'?all.length:all.filter(p=>WP.pkgStatus(p)===t).length;
    $('#tabs').innerHTML=TABS.map(t=>`<button class="tab${S.tab===t[0]?' active':''}" data-t="${t[0]}">${t[1]} (${cnt(t[0])})</button>`).join('');
    const rows=list();
    $('#grid').innerHTML=rows.map(p=>{const st=WP.pkgStatus(p),left=Math.max(0,p.seats-p.booked);
      return `<article class="pk-card" data-id="${p.id}"><div class="pk-img">${art(p.id)}<span class="pill ${st}"><i class="dot"></i>${label[st]}</span></div>
      <div class="pk-body"><div class="pk-nat">${esc(p.nation)}</div><h3>${esc(p.title)}</h3>
      <div class="pk-meta"><span>${icon('cal')}${WP.fmtDate(p.date)}</span><span>${icon('clock')}${p.days} days</span><span class="price">${peso(p.price)} <small>/ pax</small></span></div>
      <div class="pk-seats"><b>${p.booked} / ${p.seats} booked</b><span>${left} seat${left===1?'':'s'} left</span></div>
      <div class="pk-prog${st==='sold-out'?' full':''}"><i style="width:${Math.min(100,p.booked/p.seats*100)}%"></i></div>
      <div class="pk-act"><button class="btn" data-a="edit">${icon('edit')}Edit</button><button class="btn danger" data-a="del">${icon('trash')}Delete</button></div></div></article>`}).join('')||'<div class="pk-empty">No packages match these filters.</div>';
  }
  $('#tabs').addEventListener('click',e=>{const b=e.target.closest('.tab');if(b){S.tab=b.dataset.t;render();}});
  $('#nation').onchange=e=>{S.nation=e.target.value;render();}; $('#sort').onchange=e=>{S.sort=e.target.value;render();};
  $('#topSearch').addEventListener('input',e=>{S.q=e.target.value;render();});
  $('#grid').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const id=b.closest('.pk-card').dataset.id;b.dataset.a==='edit'?form(id):del(id);});
  $('#newBtn').onclick=()=>form();

  function form(id){
    const p=id?WP.pkgById(id):{title:'',nation:'',date:'2027-05-01',days:5,price:40000,seats:12,booked:0,archived:false};
    const body=`<div class="form"><div class="full"><label>Package title</label><input class="input" id="f_title" value="${esc(p.title)}"></div>
      <div><label>Nation</label><input class="input" id="f_nation" value="${esc(p.nation)}"></div><div><label>Departure date</label><input class="input" type="date" id="f_date" value="${p.date}"></div>
      <div><label>Duration (days)</label><input class="input" type="number" min="1" id="f_days" value="${p.days}"></div><div><label>Price per pax (₱)</label><input class="input" type="number" min="0" id="f_price" value="${p.price}"></div>
      <div><label>Total seats</label><input class="input" type="number" min="1" id="f_seats" value="${p.seats}"></div><div><label>Catalog visibility</label><select class="select" id="f_arch"><option value="0"${p.archived?'':' selected'}>Visible</option><option value="1"${p.archived?' selected':''}>Archived</option></select></div></div><p id="f_err" style="color:var(--red);font-weight:600;margin:12px 0 0;display:none"></p>`;
    WP.modal({title:id?'Edit package':'New package',sub:id?esc(p.title):'Add a departure to the catalog.',body,wide:true,actions:[{label:'Cancel'},{label:id?'Save changes':'Create package',cls:'primary',onClick:()=>{
      const v=k=>$('#f_'+k).value.trim(), t=v('title'), n=v('nation'), seats=+v('seats'), err=$('#f_err');
      if(!t||!n||!v('date')||!(seats>0)){err.textContent='Please complete the title, nation, date and seats.';err.style.display='block';return false;}
      const data={title:t,nation:n,date:v('date'),days:+v('days')||1,price:+v('price')||0,seats,archived:v('arch')==='1'};
      if(id){Object.assign(p,data);p.booked=Math.min(p.booked,p.seats);WP.logAdd('package','Package updated',`${t} · ${n}`);WP.toast('Package updated');}
      else{WP.packages().push(Object.assign({id:'p'+Date.now().toString(36),booked:0},data));WP.logAdd('package','Package created',`${t} · ${n}`);WP.toast('Package created');}
      WP.save();renderNations();render();}}]});
  }
  function del(id){
    const p=WP.pkgById(id);
    WP.modal({title:'Delete package?',sub:esc(p.title),body:`<p style="color:var(--muted);margin:8px 0">This removes the package from the catalog${p.booked?` and ${p.booked} booked seat${p.booked===1?'':'s'} will no longer be linked to it`:''}. Sample data only — it comes back after a new sign-in.</p>`,actions:[{label:'Keep package'},{label:'Delete',cls:'danger-solid',onClick:()=>{const s=WP.state();s.pkgs=s.pkgs.filter(x=>x.id!==id);WP.logAdd('package','Package deleted',`${p.title} · ${p.nation}`);WP.save();WP.toast('Package deleted');renderNations();render();}}]});
  }
  renderNations(); render();
})();
