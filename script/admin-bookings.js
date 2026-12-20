(function(){
WP.boot('bookings').then(ok=>{if(ok)start();});
function start(){
  const {$,icon,esc,peso}=WP;
  const params=new URLSearchParams(location.search);
  const S={tab:'pending',q:'',pkg:'',date:'all',sort:'urgent',page:1};
  const SIZE=12, tabs=[['all','All'],['pending','Pending'],['confirmed','Confirmed'],['cancelled','Cancelled'],['expired','Expired']];
  const overlay=$('#bookingOverlay'), body=$('#dialogBody'), foot=$('#dialogFoot'), head=$('#dialogHead');
  let current=null, selected=null, cancelling=false, expiredInWindow=false, returnFocus=null, windowRows=[];
  const fmt=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  const stamp=t=>fmt(t)+' · '+new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
  const label=s=>s[0].toUpperCase()+s.slice(1);
  const pill=s=>'<span class="pill '+s+'"><i class="dot"></i>'+label(s)+'</span>';
  const booking=id=>WP.bookingById(id);
  function timeText(ms){
    if(ms<=0) return 'Expired';
    const m=Math.max(1,Math.floor(ms/60000)), h=Math.floor(m/60);
    return (h?h+' h ':'')+(m%60||!h?m%60+' min':'');
  }
  function timeChip(b){
    if(b.status!=='pending') return '<span class="booking-muted">'+label(b.status)+(b.paymentStatus==='paid'?' · Paid':'')+'</span>';
    return '<span data-deadline="'+b.expiresAt+'">'+shortTime(b.expiresAt-Date.now())+'</span>';
  }
  function timerStatus(b){
    if(b.status!=='pending')return b.status;
    const ms=b.expiresAt-Date.now();
    return WP.timeTone(ms);
  }
  function shortTime(ms){
    if(ms<=0)return 'Expired';
    const m=Math.max(1,Math.floor(ms/60000)), d=Math.floor(m/1440), h=Math.floor(m%1440/60);
    return d?d+'d '+h+'h':h?h+'h '+m%60+'m':m+'m';
  }
  function filtered(){
    const q=S.q.trim().toLowerCase(), days={today:1,'7d':7,'30d':30}[S.date];
    const from=$('#dateFrom').value?+new Date($('#dateFrom').value+'T00:00:00'):null;
    const to=$('#dateTo').value?+new Date($('#dateTo').value+'T23:59:59.999'):null;
    const rows=WP.bookings().filter(b=>{
      const p=WP.pkgById(b.pkg)||{};
      return (S.tab==='all'||b.status===S.tab)&&(!S.pkg||b.pkg===S.pkg)&&
        (!days||b.createdAt>=Date.now()-days*86400000)&&
        (S.date!=='custom'||((from===null||b.createdAt>=from)&&(to===null||b.createdAt<=to)))&&
        (!q||[b.id,b.client,p.title,p.nation].join(' ').toLowerCase().includes(q));
    });
    return rows.sort((a,b)=>S.sort==='urgent'?
      ((a.expiresAt||Infinity)-(b.expiresAt||Infinity)||b.createdAt-a.createdAt):
      S.sort==='oldest'?a.createdAt-b.createdAt:
      S.sort==='total'?b.total-a.total:b.createdAt-a.createdAt);
  }
  function pageRows(){
    return filtered().slice((S.page-1)*SIZE,S.page*SIZE);
  }
  function render(){
    const all=WP.bookings(), count=t=>t==='all'?all.length:all.filter(b=>b.status===t).length;
    $('#tabs').innerHTML=tabs.map(([v,l])=>'<button class="admin-filter-tab '+(S.tab===v?'active':'')+'" data-tab="'+v+'" aria-pressed="'+(S.tab===v)+'">'+l+' ('+count(v)+')</button>').join('');
    const rows=filtered(), pages=Math.max(1,Math.ceil(rows.length/SIZE));
    S.page=Math.min(S.page,pages);
    const start=(S.page-1)*SIZE, view=rows.slice(start,start+SIZE);
    $('#grid').innerHTML=view.length?view.map(b=>{
      const p=WP.pkgById(b.pkg)||{};
      const contact=b.phone||'—';
      const item=(k,v)=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>';
      const deadline=stamp(b.deadlineAt);
      return '<article class="booking-tile '+(selected===b.id?'selected':'')+'" data-id="'+esc(b.id)+'">'+
        '<div class="booking-card-top"><div class="booking-card-id"><span class="booking-tile-icon">'+icon('ticket')+'</span><b>'+esc(b.id)+'</b></div>'+pill(b.status)+'</div>'+
        '<dl class="booking-tile-fields">'+item("Client's Name",b.client)+item('Submitted',fmt(b.createdAt))+
          item('Telephone Number',contact)+item('Email',b.email)+'</dl>'+
        '<dl class="booking-tile-fields booking-tile-destination">'+item('Destination',p.nation||'—')+item('Deadline',deadline)+'</dl>'+
        '<div class="booking-tile-bottom"><div class="booking-tile-timing '+timerStatus(b)+'">'+timeChip(b)+'</div>'+
        '<button class="booking-view" aria-label="View Booking '+esc(b.id)+'">View Booking '+icon('right')+'</button></div></article>';
    }).join(''):'<div class="booking-empty">'+icon('check')+'<b>'+
      (S.tab==='pending'&&!S.q&&!S.pkg&&S.date==='all'?'Nothing waiting':'No bookings match your search')+
      '</b>'+((S.q||S.pkg||S.date!=='all')?'<button class="btn" id="clearFilters">Clear Filters</button>':'')+'</div>';
    $('#count').textContent=rows.length?(start+1)+' to '+(start+view.length)+' of '+rows.length:'0 results';
    $('#prev').disabled=S.page<=1; $('#next').disabled=S.page>=pages;
    WP.refreshBadge();
  }
  function updateSort(){
    const options=S.tab==='pending'?[['urgent','Most Urgent First'],['newest','Newest First'],['oldest','Oldest First'],['total','Highest Total']]:
      [['newest','Newest First'],['oldest','Oldest First'],['total','Highest Total']];
    $('#sort').innerHTML=options.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('');
    $('#sort').value=S.sort;
  }
  function resetPage(){S.page=1;render();}
  $('#searchIcon').innerHTML=icon('search');
  $('#prev').innerHTML=icon('left'); $('#next').innerHTML=icon('right');
  $('#pkg').innerHTML='<option value="">All Packages</option>'+WP.packages().map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nation)+'</option>').join('');
  $('#tabs').onclick=e=>{
    const b=e.target.closest('[data-tab]'); if(!b) return;
    S.tab=b.dataset.tab; S.sort=S.tab==='pending'?'urgent':'newest'; updateSort();resetPage();
  };
  $('#q').oninput=e=>{S.q=e.target.value;resetPage();};
  ['pkg','date','sort'].forEach(k=>$('#'+k).onchange=e=>{
    S[k]=e.target.value;
    if(k==='date')$('#customDates').hidden=S.date!=='custom';
    resetPage();
  });
  ['dateFrom','dateTo'].forEach(k=>$('#'+k).onchange=resetPage);
  $('#prev').onclick=()=>{S.page--;render();};
  $('#next').onclick=()=>{S.page++;render();};
  $('#grid').onclick=e=>{
    if(e.target.closest('#clearFilters')){
      S.q=S.pkg='';S.date='all';$('#q').value='';$('#pkg').value='';$('#date').value='all';
      $('#dateFrom').value=$('#dateTo').value='';$('#customDates').hidden=true;resetPage();return;
    }
    const tile=e.target.closest('[data-id]');if(tile) open(tile.dataset.id,tile);
  };
  function section(title,html){return '<section class="booking-section"><h3>'+title+'</h3><div class="booking-section-content">'+html+'</div></section>';}
  function field(k,v){return '<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>';}
  function open(id,trigger){
    if(!booking(id)) return;
    if(overlay.hidden) returnFocus=trigger||document.activeElement;
    windowRows=pageRows();
    current=selected=id;cancelling=false;expiredInWindow=false;
    overlay.hidden=false;document.body.style.overflow='hidden';render();drawDialog();
    head.querySelector('#closeDialog').focus();
  }
  function close(){
    overlay.hidden=true;document.body.style.overflow='';current=null;cancelling=false;
    render();
    const tile=selected?$('#grid [data-id="'+selected+'"] .booking-view'):null;
    if(tile)tile.focus();else if(returnFocus&&returnFocus.isConnected)returnFocus.focus();
  }
  function drawHead(){
    const b=booking(current), rows=windowRows, i=rows.findIndex(x=>x.id===current);
    head.innerHTML='<div class="booking-actions"><h2 id="dialogTitle">Booking</h2><span class="pill">'+esc(b.id)+'</span>'+pill(b.status)+'</div>'+
      '<div class="booking-actions"><span>'+(i>=0?i+1:1)+' of '+(i>=0?rows.length:1)+'</span>'+
      '<button class="booking-icon-btn" id="dialogPrev" aria-label="Previous Booking" '+(i<=0?'disabled':'')+'>'+icon('left')+'</button>'+
      '<button class="booking-icon-btn" id="dialogNext" aria-label="Next Booking" '+(i<0||i>=rows.length-1?'disabled':'')+'>'+icon('right')+'</button>'+
      '<button class="booking-icon-btn" id="closeDialog" aria-label="Close Booking">'+icon('x')+'</button></div>';
    $('#closeDialog').onclick=close;
    $('#dialogPrev').onclick=()=>{if(i>0) open(rows[i-1].id);};
    $('#dialogNext').onclick=()=>{if(i>=0&&i<rows.length-1) open(rows[i+1].id);};
  }
  function drawBody(){
    const b=booking(current), p=WP.pkgById(b.pkg)||{}, pax=WP.passengers().filter(x=>x.booking===b.id);
    const phone=b.phone||'—';
    const email=b.email;
    const ms=b.expiresAt?b.expiresAt-Date.now():0, pending=b.status==='pending';
    const blockClass=pending?(WP.timeTone(ms)==='urgent'?'amber':''):b.status;
    const contact='<div class="booking-contact-head"><h4>'+esc(b.client)+'</h4><div class="booking-contact-lines"><span>'+icon('phone')+esc(phone)+'</span><span>'+icon('mail')+esc(email)+'</span></div></div>'+
      '<div class="booking-deadline '+blockClass+'"><dl class="booking-deadline-grid">'+
      field('Issue Date',fmt(b.createdAt),'cal')+field('Amount',peso(b.total)+' · '+b.pax+(['pending','confirmed'].includes(b.status)?' slots held':' slots, released'),'wallet')+
      '<div><dt>Deadline</dt><dd>'+stamp(b.deadlineAt)+
      (pending?' · <span data-dialog-deadline="'+b.expiresAt+'">'+timeText(ms)+' left</span>':'')+'</dd>'+
      (!pending?'<small>'+label(b.status)+'</small>':'')+'</div></dl></div>';
    const departure=b.departure||p.date;
    const info='<dl class="booking-details">'+[
      ['Package',p.title||'—','box'],['Travel Dates',departure?fmt(departure+'T12:00:00')+(b.returnDate?' – '+fmt(b.returnDate+'T12:00:00'):''):'—','cal'],
      ['Travelers',b.pax,'users'],['Destination',p.nation||'—','pin'],
      ['Duration',p.days?p.days+' days / '+(p.nights??p.days-1)+' nights':'—','clock'],
      ['Payment Method',b.paymentMethod||'Not provided','card']
    ].map(x=>field(x[0],x[1],x[2])).join('')+'</dl>'+(b.notes?'<p class="booking-muted">Special requests: '+esc(b.notes)+'</p>':'');
    const passengerTable=(pax.length<b.pax?'<p class="booking-muted">'+pax.length+' of '+b.pax+' passenger details entered by the customer.</p>':'')+
      '<div class="booking-table-wrap"><table class="booking-table"><thead><tr><th>Name</th><th>Age</th><th>Category</th><th>Notes</th><th></th></tr></thead><tbody>'+
      (pax.length?'':'<tr><td colspan="5" class="booking-muted">No passenger details yet</td></tr>')+
      pax.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.age)+'</td><td>'+esc(x.cat)+'</td><td>'+esc(x.notes||'—')+
        '</td><td><a class="link-green booking-open-passenger" title="Open Passenger Profile" aria-label="Open '+esc(x.name)+' profile" href="admin-passengers.html?p='+encodeURIComponent(x.id)+'">'+icon('upright')+'</a></td></tr>').join('')+
      '</tbody></table></div>';
    // The database keeps one invoice per booking with its method and paid/unpaid status (no receipt uploads yet).
    const paid=b.paymentStatus==='paid';
    const payment='<ol class="booking-payment-timeline"><li><time class="booking-payment-date">'+stamp(b.createdAt)+'</time><article class="booking-payment"><div class="booking-payment-head">'+
      '<div class="booking-reference"><b>Invoice '+esc(b.id)+'</b><button class="booking-copy" data-copy="'+esc(b.id)+'" aria-label="Copy Invoice Number" title="Copy Invoice Number">'+icon('copy')+'</button></div>'+
      '<span class="pill '+(paid?'confirmed':b.status==='pending'?'pending':b.status)+'">'+(paid?'Paid':'Unpaid')+'</span></div>'+
      '<div class="booking-payment-meta"><span>'+esc(b.paymentMethod||'—')+' · '+peso(b.total)+'</span></div></article></li></ol>';
    body.innerHTML=(expiredInWindow?'<div class="booking-warning">The payment deadline for this booking has passed and its seats were released. If the customer paid late, you can still confirm it while seats are free.</div>':'')+
      section('Client Details',contact)+'<div class="booking-detail-row">'+section('Booking Information',info)+section('Travelers on This Trip',passengerTable)+'</div>'+
      section('Payment',payment);
    body.scrollTop=0;
    body.querySelectorAll('[data-copy]').forEach(el=>el.onclick=async()=>{
      try{await navigator.clipboard.writeText(el.dataset.copy);WP.toast('Invoice number copied');}
      catch(e){WP.toast('Copy unavailable. Invoice: '+el.dataset.copy);}
    });
  }
  function drawFoot(){
    const b=booking(current), pending=b.status==='pending', canCancel=pending||b.status==='confirmed'||b.status==='expired';
    if(cancelling&&canCancel){
      const p=WP.pkgById(b.pkg)||{}, dep=(p.departures||[]).find(d=>d.start===b.departure)||{}, before=dep.booked||0, after=Math.max(0,before-b.pax);
      foot.innerHTML='<div class="booking-cancel-form"><label>Reason for Cancellation<select class="select" id="cancelReason" required><option value="">Select a Reason</option>'+
        ['Payment Not Received','Customer Request','Duplicate Booking','Other'].map(r=>'<option>'+r+'</option>').join('')+'</select></label>'+
        (b.status==='expired'?'<p>Its '+b.pax+' slots were already released when the payment deadline passed.</p>':
        '<p>Cancelling returns '+b.pax+' slots ('+before+' / '+(dep.seats||0)+' booked becomes '+after+' / '+(dep.seats||0)+')</p>')+
        '<div class="booking-actions"><button class="btn" id="keepBooking">Keep Booking</button><button class="btn danger" id="doCancel" disabled>Cancel Booking</button></div></div>';
      $('#cancelReason').onchange=e=>$('#doCancel').disabled=!e.target.value;
      $('#keepBooking').onclick=()=>{cancelling=false;drawFoot();};
      $('#doCancel').onclick=()=>act('cancelled',$('#cancelReason').value);
      return;
    }
    if(expiredInWindow||b.status==='expired'){
      // The deadline passed and its seats were released. Staff can still confirm a late payment
      // (the server checks the seats are still free), or cancel it.
      foot.innerHTML='<button class="btn danger" id="cancelBooking">Cancel Booking</button>'+
        '<span title="The customer paid late: confirm it if its seats are still free"><button class="btn primary booking-confirm" id="confirmBooking">Confirm Late Payment</button></span>';
      $('#cancelBooking').onclick=()=>{cancelling=true;drawFoot();$('#cancelReason').focus();};
      $('#confirmBooking').onclick=()=>act('confirmed');return;
    }
    foot.innerHTML=(canCancel?'<button class="btn danger" id="cancelBooking">Cancel Booking</button>':'')+
      (pending?'<span title="Mark the invoice paid and confirm the booking"><button class="btn primary booking-confirm" id="confirmBooking">Confirm Booking</button></span>':'');
    if(canCancel) $('#cancelBooking').onclick=()=>{cancelling=true;drawFoot();$('#cancelReason').focus();};
    if(pending) $('#confirmBooking').onclick=()=>act('confirmed');
  }
  function drawDialog(){drawHead();drawBody();drawFoot();}
  let busy=false;
  function act(status,reason=''){
    const b=booking(current);if(!b||busy)return;
    if(status==='confirmed'&&!['pending','expired'].includes(b.status))return;
    if(status==='cancelled'&&(!['pending','confirmed','expired'].includes(b.status)||!reason))return;
    const before=pageRows().map(x=>x.id), index=before.indexOf(b.id);
    busy=true;foot.querySelectorAll('button').forEach(x=>x.disabled=true);
    // The server writes the Activity Log entry; the changes describe it for the Before/After view.
    const log={changes:[{field:'Status',before:label(b.status),after:label(status)}].concat(reason?[{field:'Reason',before:'—',after:reason}]:[])};
    WP.post(status==='confirmed'?'booking_confirm':'booking_cancel',{booking_id:b.n,reason,log})
      .then(()=>WP.load('bookings','packages','passengers'))
      .then(()=>{
        busy=false;
        WP.toast(b.id+' '+status);render();
        cancelling=false;
        if(status==='confirmed'){
          const remaining=filtered(), next=before.slice(index+1).find(id=>remaining.some(r=>r.id===id&&r.status==='pending'))||
            remaining.find(r=>r.status==='pending')?.id;
          if(next){S.page=Math.floor(remaining.findIndex(r=>r.id===next)/SIZE)+1;open(next);return;}
        }
        close();
      },e=>{busy=false;WP.toastError(e.message);drawFoot();});
  }
  function expire(){
    const b=booking(current);if(!b||b.status!=='expired')return;
    expiredInWindow=true;cancelling=false;render();drawDialog();
  }
  overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
  document.addEventListener('keydown',e=>{
    if(overlay.hidden)return;
    if(e.key==='Escape'){e.preventDefault();close();return;}
    if(e.key==='Tab'){
      const items=[...overlay.querySelectorAll('button:not(:disabled),a[href],select:not(:disabled)')].filter(el=>el.getClientRects().length);
      if(!items.length)return;
      if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items[items.length-1].focus();}
      else if(!e.shiftKey&&document.activeElement===items[items.length-1]){e.preventDefault();items[0].focus();}
    }
  });
  setInterval(()=>{
    document.querySelectorAll('[data-deadline]').forEach(el=>{
      const ms=Number(el.dataset.deadline)-Date.now();el.textContent=shortTime(ms);
      el.parentElement.className='booking-tile-timing '+WP.timeTone(ms);
    });
    if(current&&!overlay.hidden){
      const b=booking(current);
      if(b?.status==='expired'&&!expiredInWindow){expire();return;}
      const el=body.querySelector('[data-dialog-deadline]');
      if(el&&b?.status==='pending')el.textContent=timeText(b.expiresAt-Date.now())+' left';
    }
  },1000);
  updateSort();render();
  if(params.get('q')){$('#q').value=S.q=params.get('q');S.tab='all';S.sort='newest';updateSort();render();}
  if(params.get('review')){
    const b=booking(params.get('review'));
    if(b){
      S.tab=b.status;S.sort=S.tab==='pending'?'urgent':'newest';updateSort();
      const i=filtered().findIndex(x=>x.id===b.id);S.page=Math.max(1,Math.floor(i/SIZE)+1);
      render();open(b.id);
      if(params.get('cancel')==='1'&&['pending','confirmed','expired'].includes(b.status)){
        cancelling=true;drawFoot();$('#cancelReason').focus();
      }
    }
  }
}
})();
