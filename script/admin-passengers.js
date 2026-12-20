(function(){
  if(!WP.mount('passengers'))return;
  const {$,icon,esc,peso}=WP, state=WP.state(), params=new URLSearchParams(location.search);
  const S={pkg:WP.packages()[0]?.id||'',date:'',q:'',pending:false,closed:false,selected:null,editing:false};
  const initial=WP.passengers().find(p=>p.id===params.get('p'));
  if(initial){S.pkg=initial.pkg;S.date=WP.bookingById(initial.booking)?.departure||'';S.selected=initial.id;S.pending=initial.status==='pending';S.closed=['cancelled','expired'].includes(initial.status);}
  const initials=n=>n.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const label=s=>s[0].toUpperCase()+s.slice(1);
  const status=s=>'<span class="pill '+s+'"><i class="dot"></i>'+label(s)+'</span>';
  const missing=p=>!p.emp||!p.emp.name||!p.emp.phone;
  const passenger=id=>WP.passengers().find(p=>p.id===id);
  const booking=id=>WP.bookingById(id);
  function dates(){
    if(!S.pkg){
      const departures=[...new Set(WP.packages().flatMap(p=>(p.departures||[]).map(d=>d.start)))].sort();
      if(S.date&&!departures.includes(S.date))S.date='';
      $('#dep').innerHTML='<option value="">All Departures</option>'+departures.map(d=>'<option value="'+esc(d)+'"'+(d===S.date?' selected':'')+'>'+esc(WP.fmtDate(d))+'</option>').join('');
      return;
    }
    const p=WP.pkgById(S.pkg);
    const departures=p?.departures|| (p?[{start:p.date}]:[]);
    const firstBooked=WP.bookings().find(b=>b.pkg===S.pkg&&b.status==='confirmed')?.departure;
    if(!departures.some(d=>d.start===S.date))S.date=firstBooked||departures[0]?.start||'';
    $('#dep').innerHTML=departures.length?departures.map(d=>'<option value="'+d.start+'" '+(d.start===S.date?'selected':'')+'>'+WP.fmtRange(d.start,d.end)+'</option>').join(''):'<option value="">No departures</option>';
  }
  function departure(){
    const byId=new Map(WP.bookings().map(b=>[b.id,b]));
    return WP.passengers().filter(p=>(!S.pkg||p.pkg===S.pkg)&&(!S.date||(byId.get(p.booking)?.departure||WP.pkgById(p.pkg)?.date)===S.date));
  }
  function eligible(){
    return departure().filter(p=>p.status==='confirmed'||(S.pending&&p.status==='pending')||
      (S.closed&&['cancelled','expired'].includes(p.status)));
  }
  function rows(){
    const q=S.q.trim().toLowerCase();
    return eligible().filter(p=>!q||(p.name+' '+p.booking).toLowerCase().includes(q));
  }
  function render(){
    const list=rows();
    $('#pendingLabel').textContent='Pending Bookings';
    $('#closedLabel').textContent='Closed Bookings';
    if(!list.some(p=>p.id===S.selected)){S.selected=list[0]?.id||null;S.editing=false;}
    $('#list').innerHTML=list.length?list.map(p=>
      '<li><button class="passenger-item '+(S.selected===p.id?'selected':'')+'" data-id="'+p.id+'" aria-pressed="'+(S.selected===p.id)+'">'+
      '<span class="passenger-item-copy"><b>'+esc(p.name)+'</b>'+
      '<small>'+p.cat+' · '+p.booking+'</small></span>'+(missing(p)?'<span class="passenger-missing">Missing</span>':'')+'</button></li>').join(''):
      '<li class="passenger-empty">'+(!departure().length?'No bookings for this departure yet':
        'No passengers match your filters <button class="btn" id="clearFilters">Clear Filters</button>')+'</li>';
    const count=eligible().length;
    $('#foot').textContent=count+' passenger'+(count===1?'':'s')+(S.date?' on this departure':' across departures');
    profile();
  }
  function field(k,v){return '<div><dt>'+k+'</dt><dd>'+esc(v||'—')+'</dd></div>';}
  function input(id,title,value,type='text',attrs=''){
    return '<label>'+title+'<input class="input" id="'+id+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
  }
  function profile(){
    const p=passenger(S.selected), target=$('#profile');
    if(!p){target.innerHTML='<div class="passenger-card passenger-empty">Select a passenger to view their profile.</div>';return;}
    const b=booking(p.booking), pkg=WP.pkgById(p.pkg)||{};
    const removeTitle=b.status==='confirmed'?'Cancel and rebook to change passengers':b.status!=='pending'?'Booking is closed':'Remove Passenger';
    const head='<section class="passenger-profile-head">'+
      '<div><h2>'+esc(p.name)+'</h2><div class="passenger-pills"><span class="pill">'+p.cat+', '+p.age+'</span>'+status(p.status)+'</div></div>'+
      '<div class="passenger-profile-actions">'+(S.editing?
        '<button class="btn primary" type="submit" form="passengerForm">Save Changes</button><button class="btn" id="cancelEdit">Cancel</button>':
        '<button class="passenger-icon-btn" id="edit" title="Edit" aria-label="Edit passenger">'+icon('edit')+'</button>'+
        '<span title="'+removeTitle+'"><button class="passenger-icon-btn" id="remove" title="'+removeTitle+'" aria-label="Remove Passenger" '+(b.status!=='pending'?'disabled':'')+'>'+icon('trash')+'</button></span>')+'</div></section>';
    const personal=S.editing?
      '<div class="passenger-edit">'+input('e_name','Full Name',p.name,'text','required')+input('e_age','Age',p.age,'number','required min="0" max="120"')+
      input('e_contact','Contact Number',p.contact,'tel')+'</div>':
      '<dl>'+field('Full Name',p.name)+field('Age and Category',p.age+' years · '+p.cat)+field('Contact Number',p.contact)+'</dl>';
    const emergency=S.editing?
      '<div class="passenger-edit">'+input('e_en','Name',p.emp?.name||'')+input('e_rel','Relationship',p.emp?.rel||'')+
      input('e_phone','Phone Number',p.emp?.phone||'','tel')+'</div>':
      missing(p)?'<p class="passenger-muted">No emergency contact <span class="passenger-missing">Missing</span></p>':
      '<dl>'+field('Name',p.emp.name)+field('Relationship',p.emp.rel)+field('Phone Number',p.emp.phone)+'</dl>';
    const notes=S.editing?'<div class="passenger-edit"><label>Notes<textarea class="input" id="e_notes">'+esc(p.notes||'')+'</textarea></label></div>':
      '<p class="passenger-muted">'+(p.notes?esc(p.notes):'No Notes Yet')+'</p>';
    const cards='<section class="passenger-card"><h3>Personal Details</h3>'+personal+'</section>'+
      '<section class="passenger-card"><h3>Emergency Contact</h3>'+emergency+'</section>'+
       invoice(b,pkg,p)+'<section class="passenger-card passenger-notes"><h3>Notes or Special Needs</h3>'+notes+'</section>';
    target.innerHTML=head+(S.editing?'<form id="passengerForm" class="passenger-cards">'+cards+'</form>':'<div class="passenger-cards">'+cards+'</div>');
    if(S.editing){
      $('#cancelEdit').onclick=()=>{S.editing=false;profile();};
      $('#passengerForm').onsubmit=e=>{e.preventDefault();save(p);};
    }else{
      $('#edit').onclick=()=>{S.editing=true;profile();$('#e_name').focus();};
      $('#remove').onclick=()=>remove(p);
    }
  }
  function invoice(b,pkg,p){
    const d=state.bookingDetails?.[b.id]||{}, ms=b.expiresAt?b.expiresAt-Date.now():0;
    const statusAt=d.statusAt||b.createdAt+3600000;
    const proof=d.proofs?.[0], file=proof?.file||(b.proof?'receipt-'+b.n+'.pdf':'');
    const ref=proof?.ref||(file?(b.id==='INV-0412'||b.id==='INV-0398'?'PAY-0398':'PAY-'+b.n):'');
    const payment=b.status==='confirmed'||proof?.verified?'Verified':file?'Awaiting Check':'No Proof';
    const people=WP.passengers().filter(x=>x.booking===b.id);
    const client=people.find(x=>x.name===b.client);
    const phone=client?.contact||(p.emp?.name===b.client?p.emp.phone:'')||'—';
    const position=people.findIndex(x=>x.id===p.id)+1;
    const minutes=Math.max(0,Math.floor(ms/60000)), left=Math.floor(minutes/60)+' h '+minutes%60+' min left';
    const due=b.status==='confirmed'?'Paid '+WP.fmtDate(new Date(statusAt).toISOString().slice(0,10)):
      b.status==='pending'&&b.expiresAt?WP.fmtDate(new Date(b.expiresAt).toISOString().slice(0,10)) : label(b.status);
    const departure=b.departure||pkg.date;
    const tax=Number.isFinite(d.taxAmount)?d.taxAmount:null;
    const subtotal=b.total-(tax||0), unit=b.pax?subtotal/b.pax:0;
    const method=d.paymentMethod||proof?.method||'Not recorded';
    const invoiceStatus=b.status==='confirmed'?'Paid':b.status==='pending'?payment:label(b.status);
    return '<section class="passenger-card passenger-invoice">'+
      '<a class="invoice-open" href="admin-bookings.html?review='+encodeURIComponent(b.id)+'" title="Open booking" aria-label="Open booking">'+icon('upright')+'</a>'+
      '<div class="invoice-meta"><div><span>Invoice No.</span><b>'+esc(b.id)+'</b></div>'+
      '<div><span>Issued</span><b>'+esc(WP.fmtDate(new Date(b.createdAt).toISOString().slice(0,10)))+'</b></div>'+
      '<div><span>Due Date</span><b>'+esc(due)+'</b>'+
      (b.status==='pending'?'<small data-deadline-value>'+left+'</small>':'')+'</div></div>'+
      '<div class="invoice-parties"><div><span>Billed To</span><b>'+esc(b.client)+'</b><small>'+esc(phone)+'</small></div>'+
      '<div><span>From</span><b>waypointgo.</b><small>Tour Booking</small></div></div>'+
      '<div class="invoice-table"><div class="invoice-line-head"><span>#</span><span>Description</span><span>Qty</span><span>Price</span><span>Amount</span></div>'+
      '<div class="invoice-line"><span>1</span><div><b>'+esc(pkg.nation||'Tour package')+'</b><small>Departs '+(departure?esc(WP.fmtDate(departure)):'—')+'</small></div>'+
      '<span>'+b.pax+'</span><span>'+peso(unit)+'</span><b>'+peso(subtotal)+'</b></div></div>'+
      '<p class="invoice-passenger-note">'+esc(p.name)+' is '+position+' of '+b.pax+' passengers on this invoice.</p>'+
      '<div class="invoice-totals"><div><span>Subtotal</span><b>'+peso(subtotal)+'</b></div>'+
      '<div><span>Tax</span><b>'+(tax===null?'Not specified':peso(tax))+'</b></div></div>'+
      '<div class="invoice-total"><b>Total</b><strong>'+peso(b.total)+'</strong></div>'+
      '<div class="invoice-payment"><div><span>Payment Method</span><b>'+esc(method)+'</b>'+
      (ref?'<small>Reference: '+esc(ref)+'</small>':'')+'</div>'+
      '<div><span>Status</span><b class="pill '+(b.status==='confirmed'?'confirmed':b.status==='pending'?'pending':b.status)+'">'+esc(invoiceStatus)+'</b>'+
      '<small>'+(b.status==='confirmed'?'Confirmed '+esc(WP.fmtDate(new Date(statusAt).toISOString().slice(0,10))):esc(label(b.status)))+'</small></div></div>'+
      '</section>';
  }
  function save(p){
    const v=k=>$('#e_'+k).value.trim(), name=v('name'), age=Number(v('age'));
    if(!name||!Number.isInteger(age)||age<0||age>120)return;
    state.pax[p.id]={...state.pax[p.id],name,age,contact:v('contact'),
      emp:{name:v('en'),rel:v('rel'),phone:v('phone')},notes:v('notes')};
    const updated=state.pax[p.id], changes=[
      ['Name',p.name,updated.name],['Age',p.age,updated.age],['Contact',p.contact,updated.contact],
      ['Emergency contact',JSON.stringify(p.emp),JSON.stringify(updated.emp)],['Notes',p.notes,updated.notes]
    ].filter(([,a,b])=>String(a??'')!==String(b??'')).map(([field,before,after])=>({field,before:String(before??'—'),after:String(after??'—')}));
    if(changes.length)WP.logAdd('passenger',name,'Passenger details edited',{action:'Edited passenger',targetType:'passenger',targetId:p.id,changes});
    WP.save();
    S.editing=false;WP.toast('Passenger updated');render();
  }
  function remove(p){
    const b=booking(p.booking);if(!b||b.status!=='pending')return;
    if(b.pax<=1){
      WP.modal({title:'Last Passenger',body:'<p>This is the last passenger on '+b.id+'. Cancel the whole booking instead?</p>',
        actions:[{label:'Keep Passenger'},{label:'Cancel Booking',cls:'danger-solid',onClick:()=>{location.href='admin-bookings.html?review='+b.id+'&cancel=1';}}]});
      return;
    }
    const pkg=WP.pkgById(b.pkg), before=pkg?.booked||0, after=Math.max(0,before-1), next=b.pax-1;
    const message='Removing '+esc(p.name)+' returns 1 slot ('+before+' / '+(pkg?.seats||0)+' booked becomes '+after+' / '+(pkg?.seats||0)+
      ') and the passenger count goes from '+b.pax+' to '+next+'. The total is recalculated because this booking is Pending.';
    WP.modal({title:'Remove Passenger?',body:'<p>'+message+'</p>',actions:[{label:'Keep Passenger'},
      {label:'Remove Passenger',cls:'danger-solid',onClick:()=>{
        const fresh=booking(b.id);if(!fresh||fresh.status!=='pending'||fresh.pax<=1)return false;
        const list=rows(), i=list.findIndex(x=>x.id===p.id), nextId=list[i+1]?.id||list[i-1]?.id||null;
        state.bookingAdjustments=state.bookingAdjustments||{};
        state.bookingAdjustments[b.id]={pax:fresh.pax-1,total:Math.round(fresh.total*(fresh.pax-1)/fresh.pax)};
        state.removed.push(p.id);if(pkg)pkg.booked=Math.max(0,pkg.booked-1);
        WP.logAdd('passenger',b.id,p.name+', slots +1',{action:'Removed passenger',targetType:'booking',targetId:b.id,
          changes:[{field:'Passenger',before:p.name,after:'Removed'},{field:'Slots',before:String(before),after:String(after)}]});WP.save();
        S.selected=nextId;WP.toast('Passenger removed');render();
      }}]});
  }
  $('#searchIcon').innerHTML=icon('search');
  $('#searchFieldIcon').innerHTML=icon('search');
  function searchOpen(open){
    $('#searchPanel').hidden=!open;
    $('#searchBtn').setAttribute('aria-expanded',String(open));
    if(open)$('#q').focus();
  }
  $('#searchBtn').onclick=()=>searchOpen($('#searchPanel').hidden);
  document.addEventListener('click',e=>{
    if(!e.target.closest('.passenger-list-heading'))searchOpen(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!$('#searchPanel').hidden){searchOpen(false);$('#searchBtn').focus();}
  });
  $('#pkg').innerHTML='<option value="">All Packages</option>'+WP.packages().map(p=>'<option value="'+esc(p.id)+'">'+esc(p.title)+'</option>').join('');
  $('#pkg').value=S.pkg;
  $('#pending').checked=S.pending;$('#closed').checked=S.closed;
  $('#pkg').onchange=e=>{S.pkg=e.target.value;S.date='';S.selected=null;S.editing=false;dates();render();};
  $('#dep').onchange=e=>{S.date=e.target.value;S.selected=null;S.editing=false;render();};
  $('#q').oninput=e=>{
    S.q=e.target.value;S.editing=false;
    $('#searchBtn').classList.toggle('has-filter',!!S.q.trim());render();
  };
  $('#pending').onchange=e=>{S.pending=e.target.checked;S.editing=false;render();};
  $('#closed').onchange=e=>{S.closed=e.target.checked;S.editing=false;render();};
  $('#list').onclick=e=>{
    if(e.target.closest('#clearFilters')){
      S.q='';S.pending=S.closed=false;$('#q').value='';$('#pending').checked=$('#closed').checked=false;
      $('#searchBtn').classList.remove('has-filter');
      S.editing=false;render();return;
    }
    const b=e.target.closest('[data-id]');if(b){S.selected=b.dataset.id;S.editing=false;render();}
  };
  setInterval(()=>{
    const el=$('.passenger-invoice');
    if(el&&!S.editing){
      const p=passenger(S.selected), b=p&&booking(p.booking);
      if(b?.status==='pending'&&b.expiresAt<=Date.now()){
        state.status[b.id]='expired';state.bookingDetails=state.bookingDetails||{};
        const d=state.bookingDetails[b.id]||(state.bookingDetails[b.id]={});d.statusAt=Date.now();
        if(!d.released){const pkg=WP.pkgById(b.pkg);if(pkg)pkg.booked=Math.max(0,pkg.booked-b.pax);d.released=true;}
        WP.logAdd('booking',b.id+' expired','System');WP.save();render();
      }else if(b?.status==='pending'){
        const mins=Math.max(0,Math.floor((b.expiresAt-Date.now())/60000));
        const deadline=el.querySelector('[data-deadline-value]');
        if(deadline)deadline.textContent=Math.floor(mins/60)+' h '+mins%60+' min left';
      }
    }
  },1000);
  dates();render();
})();

