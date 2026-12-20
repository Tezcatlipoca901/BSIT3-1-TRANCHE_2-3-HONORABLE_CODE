(function(){
  if(!WP.mount('bookings')) return;
  const {$,icon,esc,peso}=WP;
  const state=WP.state(), params=new URLSearchParams(location.search);
  state.bookingDetails=state.bookingDetails||{};
  const S={tab:'pending',q:'',pkg:'',date:'all',sort:'urgent',page:1};
  const SIZE=12, tabs=[['all','All'],['pending','Pending'],['confirmed','Confirmed'],['cancelled','Cancelled'],['expired','Expired']];
  const overlay=$('#bookingOverlay'), body=$('#dialogBody'), foot=$('#dialogFoot'), head=$('#dialogHead');
  let current=null, selected=null, cancelling=false, expiredInWindow=false, returnFocus=null, windowRows=[];
  const fmt=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  const stamp=t=>fmt(t)+' · '+new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
  const label=s=>s[0].toUpperCase()+s.slice(1);
  const emailFor=name=>name.toLowerCase().replace(/[^a-z0-9]+/g,'.')+'@example.com';
  const pill=s=>'<span class="pill '+s+'"><i class="dot"></i>'+label(s)+'</span>';
  const details=id=>state.bookingDetails[id]||(state.bookingDetails[id]={});
  const booking=id=>WP.bookingById(id);
  function proofs(b){
    const d=details(b.id);
    if(d.proofs) return d.proofs;
    if(!b.proof) return [];
    const ref=b.id==='INV-0412'||b.id==='INV-0398'?'PAY-0398':'PAY-'+b.n;
    const latest={ref,file:'receipt-'+b.n+'.pdf',amount:b.total,t:b.createdAt+15*60000,
      verified:b.status==='confirmed'};
    return b.id==='INV-0412'?[latest,{ref:'PAY-0412-A',file:'receipt-0412-a.pdf',
      amount:b.total,t:b.createdAt+5*60000,verified:b.status==='confirmed'}]:[latest];
  }
  function statusTime(b){return details(b.id).statusAt||b.createdAt+60*60000;}
  function timeText(ms){
    if(ms<=0) return 'Expired';
    const m=Math.max(1,Math.floor(ms/60000)), h=Math.floor(m/60);
    return (h?h+' h ':'')+(m%60||!h?m%60+' min':'');
  }
  function timeChip(b){
    if(b.status!=='pending') return '<span class="booking-muted">'+label(b.status)+' on '+fmt(statusTime(b))+'</span>';
    return '<span data-deadline="'+b.expiresAt+'">'+shortTime(b.expiresAt-Date.now())+'</span>';
  }
  function timerStatus(b){
    if(b.status!=='pending')return b.status;
    const ms=b.expiresAt-Date.now();
    return WP.timeTone(ms);
  }
  const proofAlert='<span class="booking-proof-alert" role="img" aria-label="No payment proof submitted" title="No payment proof submitted">'+
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v6"/><circle cx="8" cy="12" r="1"/></svg></span>';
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
    const people=WP.passengers();
    $('#grid').innerHTML=view.length?view.map(b=>{
      const p=WP.pkgById(b.pkg)||{};
      const contact=people.find(x=>x.booking===b.id&&x.name===b.client)?.contact||people.find(x=>x.booking===b.id)?.contact||'—';
      const item=(k,v)=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>';
      const deadline=stamp(b.deadlineAt);
      return '<article class="booking-tile '+(selected===b.id?'selected':'')+'" data-id="'+b.id+'">'+
        '<div class="booking-card-top"><div class="booking-card-id"><span class="booking-tile-icon">'+icon('ticket')+'</span><b>'+b.id+'</b></div>'+pill(b.status)+'</div>'+
        '<dl class="booking-tile-fields">'+item("Client's Name",b.client)+item('Submitted',fmt(b.createdAt))+
          item('Telephone Number',contact)+item('Email',emailFor(b.client))+'</dl>'+
        '<dl class="booking-tile-fields booking-tile-destination">'+item('Destination',p.nation||'—')+item('Deadline',deadline)+'</dl>'+
        '<div class="booking-tile-bottom"><div class="booking-tile-timing '+timerStatus(b)+'">'+timeChip(b)+
        (!proofs(b).length?proofAlert:'')+'</div>'+
        '<button class="booking-view" aria-label="View Booking '+b.id+'">View Booking '+icon('right')+'</button></div></article>';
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
    head.innerHTML='<div class="booking-actions"><h2 id="dialogTitle">Booking</h2><span class="pill">'+b.id+'</span>'+pill(b.status)+'</div>'+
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
    const phone=pax.find(x=>x.name===b.client)?.contact||pax[0]?.contact||'+63 917 555 0100';
    const email=emailFor(b.client);
    const ms=b.expiresAt?b.expiresAt-Date.now():0, pending=b.status==='pending';
    const blockClass=pending?(WP.timeTone(ms)==='urgent'?'amber':''):b.status;
    const contact='<div class="booking-contact-head"><h4>'+esc(b.client)+'</h4><div class="booking-contact-lines"><span>'+icon('phone')+esc(phone)+'</span><span>'+icon('mail')+esc(email)+'</span></div></div>'+
      '<div class="booking-deadline '+blockClass+'"><dl class="booking-deadline-grid">'+
      field('Issue Date',fmt(b.createdAt),'cal')+field('Amount',peso(b.total)+' · '+b.pax+' slots held','wallet')+
      '<div><dt>Deadline</dt><dd>'+stamp(b.deadlineAt)+
      (pending?' · <span data-dialog-deadline="'+b.expiresAt+'">'+timeText(ms)+' left</span>':'')+'</dd>'+
      (!pending?'<small>'+label(b.status)+' on '+fmt(statusTime(b))+'</small>':'')+'</div></dl></div>';
    const departure=b.departure||p.date;
    const info='<dl class="booking-details">'+[
      ['Package',p.title||'—','box'],['Departure Time',departure?fmt(departure+'T12:00:00')+' · '+(b.departureTime||'09:00'):'—','cal'],
      ['Travelers',b.pax,'users'],['Destination',p.nation||'—','pin'],
      ['Duration',p.days?p.days+' days / '+(p.nights??p.days-1)+' nights':'—','clock'],
      ['Payment Method',b.paymentMethod||(b.proof?'Bank transfer':'Not provided'),'card']
    ].map(x=>field(x[0],x[1],x[2])).join('')+'</dl>';
    const passengerTable='<div class="booking-table-wrap"><table class="booking-table"><thead><tr><th>Name</th><th>Category</th><th>Contact</th><th>Emergency Contact</th><th></th></tr></thead><tbody>'+
      pax.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+esc(x.cat)+'</td><td>'+esc(x.contact)+'</td><td>'+
        (x.emp&&x.emp.name&&x.emp.phone?esc(x.emp.name)+'<br>'+esc(x.emp.phone):'<span class="booking-warning">Missing</span>')+
        '</td><td><a class="link-green booking-open-passenger" title="Open Passenger Profile" aria-label="Open '+esc(x.name)+' profile" href="admin-passengers.html?p='+encodeURIComponent(x.id)+'">'+icon('upright')+'</a></td></tr>').join('')+
      '</tbody></table></div>';
    const payments=proofs(b).slice().sort((a,b)=>b.t-a.t).map((r,i)=>{
      const duplicate=WP.bookings().find(other=>other.id!==b.id&&proofs(other).some(p=>p.ref===r.ref));
      return '<li><time class="booking-payment-date">'+stamp(r.t)+'</time><article class="booking-payment"><div class="booking-payment-head">'+
        '<div class="booking-reference"><b>Reference '+esc(r.ref)+'</b><button class="booking-copy" data-copy="'+esc(r.ref)+'" aria-label="Copy Payment Reference" title="Copy Reference">'+icon('copy')+'</button></div>'+
        '<span class="pill '+(r.verified?'confirmed':'pending')+'">'+(r.verified?'Verified':'Awaiting Check')+'</span></div>'+
        '<div class="booking-payment-meta"><a class="booking-receipt-link" href="#receipt-'+i+'" data-view="'+i+'" aria-expanded="false"><span>'+esc(r.file)+' · '+peso(r.amount)+' · '+stamp(r.t)+'</span>'+icon('down')+'</a></div>'+
        (duplicate?'<p class="booking-warning">This reference was also used on '+duplicate.id+'</p>':'')+
        '<div class="booking-receipt" id="receipt-'+i+'" hidden><b>Sample payment receipt</b><br>'+esc(r.file)+'<br>Reference '+esc(r.ref)+' · '+peso(r.amount)+'<br>Submitted '+stamp(r.t)+'</div></article></li>';
    }).join('');
    const payment=payments?'<ol class="booking-payment-timeline">'+payments+'</ol>':'<p class="booking-muted">No payment proof yet</p>';
    body.innerHTML=(expiredInWindow?'<div class="booking-warning">This booking has expired. Slots were released.</div>':'')+
      section('Client Details',contact)+'<div class="booking-detail-row">'+section('Booking Information',info)+section('Travelers on This Trip',passengerTable)+'</div>'+
      section('Payment History',payment);
    body.scrollTop=0;
    body.querySelectorAll('[data-view]').forEach(el=>el.onclick=e=>{
      e.preventDefault();
      const r=$('#receipt-'+el.dataset.view);r.hidden=!r.hidden;el.setAttribute('aria-expanded',String(!r.hidden));
      if(!r.hidden)WP.logAdd('booking',b.id,'Payment proof viewed',{action:'Payment proof viewed',targetType:'booking',targetId:b.id,
        changes:[{field:'Payment proof',before:'—',after:'Viewed'}]});
    });
    body.querySelectorAll('[data-copy]').forEach(el=>el.onclick=async()=>{
      try{await navigator.clipboard.writeText(el.dataset.copy);WP.toast('Reference copied');}
      catch(e){WP.toast('Copy unavailable. Reference: '+el.dataset.copy);}
    });
  }
  function drawFoot(){
    const b=booking(current), pending=b.status==='pending', canCancel=pending||b.status==='confirmed';
    if(cancelling&&canCancel){
      const p=WP.pkgById(b.pkg)||{}, before=p.booked||0, after=Math.max(0,before-b.pax);
      foot.innerHTML='<div class="booking-cancel-form"><label>Reason for Cancellation<select class="select" id="cancelReason" required><option value="">Select a Reason</option>'+
        ['Payment Not Received','Customer Request','Duplicate Booking','Other'].map(r=>'<option>'+r+'</option>').join('')+'</select></label>'+
        '<p>Cancelling returns '+b.pax+' slots ('+before+' / '+(p.seats||0)+' booked becomes '+after+' / '+(p.seats||0)+')</p>'+
        '<div class="booking-actions"><button class="btn" id="keepBooking">Keep Booking</button><button class="btn danger" id="doCancel" disabled>Cancel Booking</button></div></div>';
      $('#cancelReason').onchange=e=>$('#doCancel').disabled=!e.target.value;
      $('#keepBooking').onclick=()=>{cancelling=false;drawFoot();};
      $('#doCancel').onclick=()=>act('cancelled',$('#cancelReason').value);
      return;
    }
    if(expiredInWindow){
      foot.innerHTML='<button class="btn danger" disabled>Cancel Booking</button><button class="btn primary" disabled>Confirm Booking</button>';return;
    }
    foot.innerHTML=(canCancel?'<button class="btn danger" id="cancelBooking">Cancel Booking</button>':'')+
      (pending?'<span title="'+(!proofs(b).length?'No payment proof submitted':'Confirm Booking')+'"><button class="btn primary booking-confirm" id="confirmBooking" '+(!proofs(b).length?'disabled':'')+'>Confirm Booking</button></span>':'');
    if(canCancel) $('#cancelBooking').onclick=()=>{cancelling=true;drawFoot();$('#cancelReason').focus();};
    if(pending) $('#confirmBooking').onclick=()=>act('confirmed');
  }
  function drawDialog(){drawHead();drawBody();drawFoot();}
  function release(b){
    const d=details(b.id);if(d.released)return;
    const p=WP.pkgById(b.pkg);if(p)p.booked=Math.max(0,p.booked-b.pax);
    d.released=true;
  }
  function act(status,reason=''){
    const b=booking(current);if(!b)return;
    if(b.status==='pending'&&b.expiresAt<=Date.now()){expire();return;}
    if(status==='confirmed'&&(b.status!=='pending'||!proofs(b).length))return;
    if(status==='cancelled'&&(!['pending','confirmed'].includes(b.status)||!reason))return;
    const before=pageRows().map(x=>x.id), index=before.indexOf(b.id);
    const d=details(b.id);d.statusAt=Date.now();d.reason=reason;
    state.status[b.id]=status;
    if(status==='confirmed'){
      const p=WP.pkgById(b.pkg);if(p)p.booked=Math.min(p.seats,p.booked+b.pax);
      d.proofs=proofs(b).map(r=>({...r,verified:true}));
    }else release(b);
    const action=status==='confirmed'?'Confirmed booking':'Cancelled booking';
    WP.logAdd('booking',b.id,status==='confirmed'?'Payment reference verified':'Reason: '+reason.toLowerCase(),{
      action,targetType:'booking',targetId:b.id,changes:[{field:'Status',before:label(b.status),after:label(status)}]
        .concat(reason?[{field:'Reason',before:'—',after:reason}]:[])
    });
    if(status==='confirmed'&&proofs(b).some(r=>WP.bookings().some(other=>other.id!==b.id&&proofs(other).some(p=>p.ref===r.ref)))){
      WP.logAdd('booking',b.id,'Duplicate reference warning overridden',{action:'Reference warning overridden',targetType:'booking',targetId:b.id,
        changes:[{field:'Reference warning',before:'Shown',after:'Overridden'}]});
    }
    WP.save();WP.toast(b.id+' '+status);render();
    cancelling=false;
    if(status==='confirmed'){
      const remaining=filtered(), next=before.slice(index+1).find(id=>remaining.some(r=>r.id===id&&r.status==='pending'))||
        remaining.find(r=>r.status==='pending')?.id;
      if(next){S.page=Math.floor(remaining.findIndex(r=>r.id===next)/SIZE)+1;open(next);return;}
      close();return;
    }
    close();
  }
  function expire(){
    const b=booking(current);if(!b||b.status!=='pending')return;
    state.status[b.id]='expired';details(b.id).statusAt=Date.now();release(b);
    WP.logAdd('booking',b.id+' expired','System');WP.save();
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
      if(b?.status==='pending'&&b.expiresAt<=Date.now()){expire();return;}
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
      if(params.get('cancel')==='1'&&['pending','confirmed'].includes(b.status)){
        cancelling=true;drawFoot();$('#cancelReason').focus();
      }
    }
  }
})();
