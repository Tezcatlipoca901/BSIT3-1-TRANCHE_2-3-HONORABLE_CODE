(function(){
WP.boot('packages').then(ok=>{if(ok)start();});
function start(){
  const {$,$$,icon,esc,peso}=WP;
  $('#icD1').innerHTML=icon('down').replace('class="ic ','class="ic r '); $('#icD2').innerHTML=icon('down').replace('class="ic ','class="ic r ');
  $('#icPlus').innerHTML=icon('plus');
  $('#packageSearchIcon').innerHTML=icon('search');
  const S={tab:'all',nation:'',sort:'soon',q:new URLSearchParams(location.search).get('q')||''};
  $('#topSearch').value=S.q;
  const TABS=[['all','All'],['active','Active'],['sold-out','Sold Out'],['draft','Draft'],['inactive','Inactive'],['archived','Archived']];
  const imageNames=new Set(['mondstadt','liyue','inazuma','sumeru','natlan','fontaine','snezhnaya']);
  const descriptions={
    Mondstadt:'Explore the city of freedom, its windmills, and the rolling countryside.',
    Liyue:'Discover a bustling harbor, stone terraces, and mountain views.',
    Inazuma:'Explore an island realm of thunder, ornate shrines, and cherry blossoms.',
    Sumeru:'Discover rainforest trails and the city of wisdom.',
    Natlan:'Visit hot springs and explore the land of ash and valor.',
    Fontaine:'Explore the capital of justice and its steam-powered waterways.',
    Snezhnaya:'Journey across a snowy tundra and discover its winter landscapes.'
  };
  const placeTitle=p=>p.title&&p.title!==p.nation+' - '+p.subtitle?p.title:p.nation;
  const description=p=>p.description??descriptions[p.nation]??'';
  function nations(){return [...new Set(WP.packages().map(p=>p.nation))].sort();}
  function renderNations(){const cur=S.nation;$('#nation').innerHTML='<option value="">Nation</option>'+nations().map(n=>`<option${n===cur?' selected':''}>${esc(n)}</option>`).join('');}
  function list(){
    const q=S.q.trim().toLowerCase();
    const r=WP.packages().filter(p=>(S.tab==='all'||WP.pkgStatus(p)===S.tab)&&(!S.nation||p.nation===S.nation)&&(!q||(p.title+' '+p.nation).toLowerCase().includes(q)));
    const c={soon:(a,b)=>a.date.localeCompare(b.date),late:(a,b)=>b.date.localeCompare(a.date),price:(a,b)=>a.price-b.price,booked:(a,b)=>b.booked/b.seats-a.booked/a.seats}[S.sort];
    return r.sort(c);
  }
  const label={active:'Active','sold-out':'Sold Out',draft:'Draft',inactive:'Inactive',archived:'Archived'};
  function render(){
    const all=WP.packages(), cnt=t=>t==='all'?all.length:all.filter(p=>WP.pkgStatus(p)===t).length;
    $('#tabs').innerHTML=TABS.map(t=>`<button class="tab admin-filter-tab${S.tab===t[0]?' active':''}" data-t="${t[0]}" aria-pressed="${S.tab===t[0]}">${t[1]} (${cnt(t[0])})</button>`).join('');
    const rows=list();
    $('#grid').innerHTML=rows.map(p=>{
      const st=WP.pkgStatus(p),left=Math.max(0,p.seats-p.booked),slug=p.nation.toLowerCase();
      const image=p.imageData?`<img class="pk-cover-image" src="${esc(p.imageData)}" alt="">`:p.imageRemoved?'':imageNames.has(slug)?`<img class="pk-cover-image" src="../assets/${slug}.png" alt="">`:'';
      return `<article class="pk-card pk-cover" data-id="${p.id}">
        ${image}<div class="pk-cover-shade"></div>
        <span class="pill pk-status ${st}"><i class="dot"></i>${label[st]}</span>
        <div class="pk-cover-content">
          <div class="pk-cover-meta"><span>${icon('clock')}${p.days} Days / ${p.nights??Math.max(0,p.days-1)} Nights</span>
            <button class="pk-calendar" data-a="dates" title="Available Departures" aria-label="${p.departures?.length||0} available departures for ${esc(p.nation)}">${icon('cal')}<span class="pk-calendar-count">${p.departures?.length||0}</span></button></div>
          <div class="pk-cover-copy">
            ${p.subtitle?`<div class="pk-cover-subtitle">${esc(p.subtitle)}</div>`:''}
            <h3>${esc(placeTitle(p))}</h3>
            ${description(p)?`<div class="pk-cover-description">${esc(description(p))}</div>`:''}
          </div>
          <div class="pk-cover-price"><b>${peso(p.price)}</b> <span>per pax</span></div>
          <div class="pk-cover-seats"><b>${p.booked} / ${p.seats} Booked</b><span class="${left>0&&left<=WP.bookingRules().almostFull?'pk-near-full':''}">${left} Seats Left</span></div>
          <div class="pk-prog${st==='sold-out'?' full':left>0&&left<=WP.bookingRules().almostFull?' near-full':''}"><i style="width:${p.seats?Math.min(100,p.booked/p.seats*100):0}%"></i></div>
          <div class="pk-cover-actions">
            <button class="btn" data-a="edit" title="Edit Package" aria-label="Edit ${esc(p.nation)}">${icon('edit')} Edit</button>
            <button class="btn danger-solid" data-a="del" title="Delete Package" aria-label="Delete ${esc(p.nation)}">${icon('trash')} Delete</button>
          </div>
        </div>
      </article>`;
    }).join('')||'<div class="pk-empty">No packages match these filters.</div>';
  }
  $('#tabs').addEventListener('click',e=>{const b=e.target.closest('.tab');if(b){S.tab=b.dataset.t;render();}});
  $('#nation').onchange=e=>{S.nation=e.target.value;render();}; $('#sort').onchange=e=>{S.sort=e.target.value;render();};
  $('#topSearch').addEventListener('input',e=>{S.q=e.target.value;render();});
  $('#grid').addEventListener('click',e=>{
    const b=e.target.closest('[data-a]');if(!b)return;
    const id=b.closest('.pk-card').dataset.id;
    if(b.dataset.a==='dates')dates(id);else if(b.dataset.a==='edit')form(id);else del(id);
  });
  $('#newBtn').onclick=()=>form();
  function dates(id){
    const p=WP.pkgById(id);
    const departures=p.departures||[];
    const body=departures.length?'<ul class="pk-date-list">'+departures.map(d=>'<li>'+icon('cal')+WP.fmtRange(d.start,d.end)+'</li>').join('')+'</ul>':'<p>No departures scheduled yet.</p>';
    WP.modal({title:'Available Departures',sub:esc(p.nation),body,actions:[{label:'Close'},{label:'Edit Package',cls:'primary',onClick:()=>{form(id);}}]});
  }

  function form(id){
    const overlay=document.createElement('div');
    overlay.className='pk-wizard-overlay';
    const dialog=document.createElement('div');
    dialog.className='pk-wizard-dialog';dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');dialog.setAttribute('aria-label',id?'Edit package':'New package');
    const frame=document.createElement('iframe');
    frame.title=id?'Edit package':'New package';
    frame.src='admin-package-form.html?embed=1'+(id?'&id='+encodeURIComponent(id):'');
    const close=document.createElement('button');
    close.className='pk-wizard-close';close.type='button';close.setAttribute('aria-label','Close package editor');close.innerHTML=icon('x');
    const previous=document.activeElement;
    const requestClose=()=>{frame.focus();frame.contentWindow.postMessage({type:'package-editor-close'},'*');};
    const finish=message=>{
      window.removeEventListener('message',receive);overlay.remove();previous?.focus();
      if(message){
        WP.load('packages','bookings').then(()=>{renderNations();render();WP.toast(message);},e=>WP.toastError(e.message));
      }
    };
    const receive=e=>{
      if(e.source!==frame.contentWindow||!e.data||typeof e.data!=='object')return;
      if(e.data.type==='package-editor-finished')finish(e.data.message||'');
    };
    window.addEventListener('message',receive);
    close.onclick=requestClose;
    overlay.addEventListener('mousedown',e=>{if(e.target===overlay)requestClose();});
    overlay.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();requestClose();}});
    dialog.append(frame,close);overlay.append(dialog);document.body.append(overlay);close.focus();
  }
  function del(id){
    const p=WP.pkgById(id);
    const reload=msg=>WP.load('packages').then(()=>{renderNations();render();WP.toast(msg);});
    if(p.bookingCount||WP.bookings().some(b=>b.pkg===id)){
      WP.modal({title:'Package Has Bookings',sub:esc(p.nation),body:'<p>Make this package inactive to hide it from customers and keep its booking records.</p>',actions:[{label:'Close'},{label:'Make Inactive',cls:'primary',onClick:()=>{
        WP.post('package_status',{package_id:p.pid,active:false}).then(()=>{
          WP.logAdd('package',p.title,'Package made inactive',{action:'Changed package status',targetType:'package',targetId:id,changes:[{field:'Status',before:'Active',after:'Inactive'}]});
          return reload('Package made inactive');
        }).catch(e=>WP.toastError(e.message));}}]}).el.classList.add('wizard-confirm-centered');return;
    }
    WP.modal({title:'Delete Package?',sub:esc(p.title),body:'<p style="color:var(--muted);margin:8px 0">This permanently removes the package, its departures, itinerary, places and delicacies.</p>',actions:[{label:'Keep Package'},{label:'Delete',cls:'danger-solid',onClick:()=>{
      WP.post('package_delete',{package_id:p.pid}).then(()=>{
        WP.logAdd('package',p.title,'Package deleted',{action:'Deleted package',targetType:'package',targetId:id,missing:true,changes:[{field:'Package',before:p.title,after:'Deleted'}]});
        return reload('Package deleted');
      }).catch(e=>WP.toastError(e.message));}}]}).el.classList.add('wizard-confirm-centered');
  }
  renderNations(); render();
  const notice=sessionStorage.getItem('wpg_package_notice');
  if(notice){sessionStorage.removeItem('wpg_package_notice');WP.toast(notice);}
  if(new URLSearchParams(location.search).get('new')==='1') form();
  const editId=new URLSearchParams(location.search).get('edit');
  if(editId&&WP.pkgById(editId))form(editId);
}
})();

