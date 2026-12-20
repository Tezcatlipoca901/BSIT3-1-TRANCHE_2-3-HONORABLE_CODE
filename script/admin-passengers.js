(function(){
WP.boot('passengers').then(ok=>{if(ok)start();});
function start(){
  const {$,icon,esc,peso}=WP, params=new URLSearchParams(location.search);
  const S={pkg:WP.passengers()[0]?.pkg||WP.packages()[0]?.id||'',date:'',q:'',pending:false,closed:false,selected:null,editing:false};
  const initial=WP.passengers().find(p=>p.id===params.get('p'));
  if(initial){S.pkg=initial.pkg;S.date=initial.date||'';S.selected=initial.id;S.pending=initial.status==='pending';S.closed=['cancelled','expired'].includes(initial.status);}
  const initials=n=>n.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const label=s=>s[0].toUpperCase()+s.slice(1);
  const status=s=>'<span class="pill '+s+'"><i class="dot"></i>'+label(s)+'</span>';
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
    return WP.passengers().filter(p=>(!S.pkg||p.pkg===S.pkg)&&(!S.date||(byId.get(p.booking)?.departure||p.date)===S.date));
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
      '<li><button class="passenger-item '+(S.selected===p.id?'selected':'')+'" data-id="'+esc(p.id)+'" aria-pressed="'+(S.selected===p.id)+'">'+
      '<span class="passenger-item-copy"><b>'+esc(p.name)+'</b>'+
      '<small>'+p.cat+' · '+esc(p.booking)+'</small></span></button></li>').join(''):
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
    const canRemove=['pending','confirmed'].includes(b.status), removeTitle=canRemove?'Remove Passenger':'Booking is closed';
    const head='<section class="passenger-profile-head">'+
      '<div><h2>'+esc(p.name)+'</h2><div class="passenger-pills"><span class="pill">'+p.cat+', '+p.age+'</span>'+status(p.status)+'</div></div>'+
      '<div class="passenger-profile-actions">'+(S.editing?
        '<button class="btn primary" type="submit" form="passengerForm">Save Changes</button><button class="btn" id="cancelEdit">Cancel</button>':
        '<button class="passenger-icon-btn" id="edit" title="Edit" aria-label="Edit passenger">'+icon('edit')+'</button>'+
        '<span title="'+removeTitle+'"><button class="passenger-icon-btn" id="remove" title="'+removeTitle+'" aria-label="Remove Passenger" '+(canRemove?'':'disabled')+'>'+icon('trash')+'</button></span>')+'</div></section>';
    // The ERD stores a passenger's name, age and note. Contact details belong to the customer who booked.
    const personal=S.editing?
      '<div class="passenger-edit">'+input('e_name','Full Name',p.name,'text','required maxlength="60"')+input('e_age','Age',p.age,'number','required min="0" max="120"')+'</div>':
      '<dl>'+field('Full Name',p.name)+field('Age and Category',p.age+' years · '+p.cat)+'</dl>';
    const bookedBy='<dl>'+field('Name',p.booker)+field('Phone Number',p.phone)+field('Email',p.email)+'</dl>';
    const notes=S.editing?'<div class="passenger-edit"><label>Notes<textarea class="input" id="e_notes" maxlength="300">'+esc(p.notes||'')+'</textarea></label></div>':
      '<p class="passenger-muted">'+(p.notes?esc(p.notes):'No Notes Yet')+'</p>';
    const cards='<section class="passenger-card"><h3>Personal Details</h3>'+personal+'</section>'+
      '<section class="passenger-card"><h3>Booked By</h3>'+bookedBy+'</section>'+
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
    const ms=b.expiresAt?b.expiresAt-Date.now():0, paid=b.paymentStatus==='paid';
    const people=WP.passengers().filter(x=>x.booking===b.id);
    const position=people.findIndex(x=>x.id===p.id)+1;
    const minutes=Math.max(0,Math.floor(ms/60000)), left=WP.fmtLeft(minutes*60000)+' left';
    const iso=t=>new Date(t).toISOString().slice(0,10);
    const due=paid?'Paid':b.status==='pending'?WP.fmtDate(iso(b.deadlineAt)):label(b.status);
    const departure=b.departure||pkg.date;
    const unit=b.pax?b.total/b.pax:0;
    const invoiceStatus=paid?'Paid':b.status==='pending'?'Unpaid':label(b.status);
    return '<section class="passenger-card passenger-invoice">'+
      '<a class="invoice-open" href="admin-bookings.html?review='+encodeURIComponent(b.id)+'" title="Open booking" aria-label="Open booking">'+icon('upright')+'</a>'+
      '<div class="invoice-meta"><div><span>Invoice No.</span><b>'+esc(b.id)+'</b></div>'+
      '<div><span>Issued</span><b>'+esc(WP.fmtDate(iso(b.createdAt)))+'</b></div>'+
      '<div><span>Due Date</span><b>'+esc(due)+'</b>'+
      (b.status==='pending'?'<small data-deadline-value>'+left+'</small>':'')+'</div></div>'+
      '<div class="invoice-parties"><div><span>Billed To</span><b>'+esc(b.client)+'</b><small>'+esc(b.phone||'—')+'</small></div>'+
      '<div><span>From</span><b>waypointgo.</b><small>Tour Booking</small></div></div>'+
      '<div class="invoice-table"><div class="invoice-line-head"><span>#</span><span>Description</span><span>Qty</span><span>Price</span><span>Amount</span></div>'+
      '<div class="invoice-line"><span>1</span><div><b>'+esc(pkg.nation||'Tour package')+'</b><small>Departs '+(departure?esc(WP.fmtDate(departure)):'—')+'</small></div>'+
      '<span>'+b.pax+'</span><span>'+peso(unit)+'</span><b>'+peso(b.total)+'</b></div></div>'+
      '<p class="invoice-passenger-note">'+esc(p.name)+' is '+position+' of '+b.pax+' passengers on this invoice'+(people.length<b.pax?' ('+people.length+' entered so far)':'')+'.</p>'+
      '<div class="invoice-totals"><div><span>Subtotal</span><b>'+peso(b.total)+'</b></div>'+
      '<div><span>Tax</span><b>Included</b></div></div>'+
      '<div class="invoice-total"><b>Total</b><strong>'+peso(b.total)+'</strong></div>'+
      '<div class="invoice-payment"><div><span>Payment Method</span><b>'+esc(b.paymentMethod||'Not recorded')+'</b></div>'+
      '<div><span>Status</span><b class="pill '+(paid?'confirmed':b.status==='pending'?'pending':b.status)+'">'+esc(invoiceStatus)+'</b>'+
      '<small>'+esc(label(b.status))+'</small></div></div>'+
      '</section>';
  }
  let busy=false;
  function save(p){
    const v=k=>$('#e_'+k).value.trim(), name=v('name'), age=Number(v('age')), notes=v('notes');
    if(!name||!Number.isInteger(age)||age<0||age>120||busy)return;
    busy=true;
    WP.post('passenger_save',{passenger_id:p.pid,full_name:name,age,note:notes}).then(()=>WP.load('passengers')).then(()=>{
      busy=false;
      const changes=[['Name',p.name,name],['Age',p.age,age],['Notes',p.notes,notes]]
        .filter(([,a,b])=>String(a??'')!==String(b??'')).map(([field,before,after])=>({field,before:String(before||'—'),after:String(after||'—')}));
      if(changes.length)WP.logAdd('passenger',name,'Passenger details edited',{action:'Edited passenger',targetType:'passenger',targetId:p.id,changes});
      S.editing=false;WP.toast('Passenger updated');render();
    },e=>{busy=false;WP.toastError(e.message);});
  }
  function remove(p){
    const b=booking(p.booking);if(!b||!['pending','confirmed'].includes(b.status))return;
    const message='This removes '+esc(p.name)+' from the passenger list of '+esc(b.id)+'. The booking stays for '+b.pax+' traveler'+(b.pax===1?'':'s')+
      ', so the seats and the invoice total do not change. The customer can add the passenger again from My Bookings.';
    WP.modal({title:'Remove Passenger?',body:'<p>'+message+'</p>',actions:[{label:'Keep Passenger'},
      {label:'Remove Passenger',cls:'danger-solid',onClick:()=>{
        const list=rows(), i=list.findIndex(x=>x.id===p.id), nextId=list[i+1]?.id||list[i-1]?.id||null;
        WP.post('passenger_delete',{passenger_id:p.pid}).then(()=>WP.load('passengers')).then(()=>{
          WP.logAdd('passenger',b.id,p.name+' removed',{action:'Removed passenger',targetType:'booking',targetId:b.id,
            changes:[{field:'Passenger',before:p.name,after:'Removed'}]});
          S.selected=nextId;WP.toast('Passenger removed');render();
        },e=>WP.toastError(e.message));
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
      if(b?.status==='expired'&&el.querySelector('[data-deadline-value]'))render();
      else if(b?.status==='pending'){
        const deadline=el.querySelector('[data-deadline-value]');
        if(deadline)deadline.textContent=WP.fmtLeft(b.expiresAt-Date.now())+' left';
      }
    }
  },1000);
  dates();render();
}
})();

