(function(){
  'use strict';
WP.boot('settings').then(ok=>{if(ok)start();});
function start(){
  const {$,icon,esc}=WP, state=WP.state(), session=WP.session(), director=session.user==='director';
  // "My account" is saved to the users table. Booking rules and payment instructions have no table in the
  // ERD yet, so they are kept in this browser tab only. Defaults match the database: 72 h hold, 1-day cutoff.
  const nameParts=(session.name||'').trim().split(/\s+/).filter(Boolean);
  const defaults={
    account:{first:nameParts[0]||'',middle:nameParts.slice(1,-1).join(' '),surname:nameParts.length>1?nameParts[nameParts.length-1]:'',
      email:session.email||'',contact:session.phone||''},
    booking:{window:72,cutoff:1,maxPax:10,almostFull:2,received:true,reminder:true,reminderHours:6,
      confirmed:true,cancelled:true,expired:true,amberHours:8,redHours:2},
    payment:{instructions:'Send the total to one of the accounts below, then upload your receipt or enter the reference number.',receipt:true,reference:true,invoiceNote:true,
      methods:[
        {type:'E-wallet',name:'GCash',account:'Maria Dela Cruz',number:'0917 555 0100',active:true},
        {type:'Bank transfer',name:'Bank transfer',account:'waypointgo Travel',number:'4821',bank:'BDO',active:true},
        {type:'E-wallet',name:'Maya',account:'Maria Dela Cruz',number:'0917 555 0120',active:false}
      ]}
  };
  const stored=()=>state.settings||{};
  const read=key=>{
    if(key==='account')return JSON.parse(JSON.stringify(defaults.account));
    const value=JSON.parse(JSON.stringify(stored()[key]||defaults[key]));
    if(key==='booking'){
      const merged={...defaults.booking,...value};
      if(value.unit==='days')merged.window=Number(value.window)*24;
      delete merged.unit;return merged;
    }
    if(key==='payment')return {...JSON.parse(JSON.stringify(defaults.payment)),...value};
    if(key!=='account')return value;
    const parts=(value.name||'').trim().split(/\s+/).filter(Boolean);
    return {first:value.first??parts[0]??defaults.account.first,middle:value.middle??parts.slice(1,-1).join(' '),
      surname:value.surname??parts.slice(1).join(' ')??defaults.account.surname,
      email:value.email||'',contact:value.contact||''};
  };
  const sections=[
    ['account','My account','Update your account details.','Every signed-in user','users'],
    ['booking','Booking rules','Set the payment window and customer email preferences.','Director only','ticket'],
    ['payment','Payment instructions','Set the instructions customers see when submitting payment.','Director only','card']
  ];
  const requested=new URLSearchParams(location.search).get('section')||'account';
  let section=sections.some(s=>s[0]===requested)?requested:'account', draft=read(section), baseline=read(section);
  const dirty=()=>JSON.stringify(draft)!==JSON.stringify(baseline);
  const current=()=>sections.find(s=>s[0]===section);
  const allowed=key=>key==='account'||director;
  const field=(label,key,type='text',help='')=>'<div class="settings-field"><label for="setting_'+key+'">'+esc(label)+'</label>'+
    '<input class="input" id="setting_'+key+'" data-key="'+key+'" type="'+type+'" value="'+esc(draft[key]??'')+'">'+
    (help?'<p class="settings-help">'+esc(help)+'</p>':'')+'<p class="settings-error" data-error="'+key+'" hidden></p></div>';
  function menu(){
    $('#settingsMenu').innerHTML=sections.filter(s=>allowed(s[0])).map(([id,name,,,ic])=>
      '<button class="'+(section===id?'active':'')+'" data-section="'+id+'" aria-current="'+(section===id?'page':'false')+'">'+icon(ic)+esc(name)+'</button>').join('');
  }
  function account(){
    return '<div class="settings-fields settings-account-fields"><div class="settings-account-names">'+field('First name','first')+
      field('Middle name','middle')+field('Surname','surname')+'</div>'+
      '<div class="settings-account-contact">'+field('Email','email','email')+field('Contact number','contact','tel')+'</div></div>';
  }
  function numberControl(key,label,min,max){
    return '<span class="settings-number"><input class="input" type="number" id="setting_'+key+'" data-key="'+key+'" min="'+min+'" max="'+max+'" step="1" aria-label="'+esc(label)+'" value="'+esc(draft[key])+'">'+
      '<span class="settings-number-steps"><button type="button" data-number="'+key+'" data-direction="up" aria-label="Increase '+esc(label)+'">'+icon('down')+'</button>'+
      '<button type="button" data-number="'+key+'" data-direction="down" aria-label="Decrease '+esc(label)+'">'+icon('down')+'</button></span></span>';
  }
  function ruleNumber(key,label,unit,min,max,help,scope){
    return '<div class="settings-field"><div class="rule-label"><label for="setting_'+key+'">'+esc(label)+'</label>'+
      (scope?'<span class="rule-scope">'+esc(scope)+'</span>':'')+'</div>'+
      '<div class="settings-inline">'+numberControl(key,label,min,max)+'<span>'+esc(unit)+'</span></div>'+
      (help?'<p class="settings-help">'+esc(help)+'</p>':'')+'<p class="settings-error" data-error="'+key+'" hidden></p></div>';
  }
  function booking(){
    const newOnly='Applies to new bookings only', immediate='Applies immediately';
    const emails=[
      ['received','Booking received','Sent when a booking is submitted. Includes the payment instructions and the deadline.'],
      ['reminder','Payment reminder','Sent before a Pending booking expires.'],
      ['confirmed','Booking confirmed','Sent when the director confirms the booking.'],
      ['cancelled','Booking cancelled','Sent when a booking is cancelled, with the reason.'],
      ['expired','Booking expired','Sent when a booking expires and its slots are released.']
    ];
    return '<div class="booking-rules">'+
      '<section class="rule-block"><h3>Payment and deadlines</h3>'+
      ruleNumber('window','Payment window','hours',1,168,'How long a Pending booking keeps its slots before it expires.',newOnly)+
      ruleNumber('cutoff','Booking cutoff','days before departure',0,60,'Customers cannot book a departure this close to its date. 0 means bookings stay open until the day of departure. A Pending booking never stays open past the cutoff: it expires at the cutoff time if that comes before the end of the payment window.',newOnly)+
      '<p class="rule-note">'+WP.pendingCount()+' Pending bookings keep their original deadlines.</p></section>'+
      '<section class="rule-block"><h3>Booking limits</h3>'+
      ruleNumber('maxPax','Maximum passengers per booking','passengers',1,50,'A booking cannot have more passengers than this.',newOnly)+
      ruleNumber('almostFull','Almost full threshold','seats left',1,10,'A departure shows as almost full when this many seats or fewer are left. This is used on the dashboard and on package tiles.',immediate)+'</section>'+
      '<section class="rule-block"><h3>Customer emails</h3><div class="rule-emails">'+emails.map(([key,label,help])=>
        '<div class="rule-email-row"><div><label><input type="checkbox" role="switch" data-key="'+key+'"'+(draft[key]?' checked':'')+'> '+esc(label)+'</label>'+
        '<p class="settings-help">'+esc(help)+'</p>'+
        (key==='reminder'?'<div class="rule-reminder" id="reminderFields"'+(draft.reminder?'':' hidden')+'>'+
          '<div class="settings-inline"><span>Send</span>'+numberControl('reminderHours','Reminder hours',1,48)+'<span>hours before it expires</span></div>'+
          '<p class="settings-error" data-error="reminderHours" hidden></p></div>':'')+'</div></div>').join('')+'</div></section>'+
      '<section class="rule-block"><h3>Display</h3><div class="settings-field"><span class="settings-label">Time zone</span>'+
      '<b>Asia/Manila</b><p class="settings-help">All deadlines, expiry times and the booking cutoff use this time zone.</p></div>'+
      '<div class="rule-label"><span class="settings-label">Time-left colours</span><span class="rule-scope">'+immediate+'</span></div>'+
      '<div class="rule-colours">'+ruleNumber('amberHours','Show time left in amber under','hours',1,168,'','')+
      ruleNumber('redHours','Show time left in red under','hours',1,168,'','')+'</div>'+
      '<p class="settings-help">Used on the dashboard and on booking tiles.</p></section></div>';
  }
  function payment(){
    return '<div class="payment-settings"><div class="payment-form">'+
      '<section><div class="payment-warning" id="methodWarning" hidden>No payment method yet. Customers cannot book until you add one.</div><h3>Payment methods</h3><div id="methodList"></div>'+
      '<button class="btn" type="button" data-method-add>+ Add payment method</button></section>'+
      '<section class="settings-field"><label for="setting_instructions">General steps</label>'+
      '<textarea class="input" id="setting_instructions" data-key="instructions" maxlength="2000" placeholder="Send the total to one of the accounts below, then upload your receipt or enter the reference number.">'+esc(draft.instructions)+'</textarea>'+
      '<div class="settings-count" id="instructionCount"></div>'+
      '<label class="payment-check"><input type="checkbox" data-key="invoiceNote"'+(draft.invoiceNote?' checked':'')+'> Ask customers to put their invoice number in the transfer note</label></section>'+
      '<section class="settings-field"><span class="settings-label">Accepted proof of payment</span><div class="settings-checks">'+
      [['receipt','Receipt upload'],['reference','Reference number']].map(([k,l])=>'<label><input type="checkbox" data-key="'+k+'"'+(draft[k]?' checked':'')+'> '+l+'</label>').join('')+
      '</div><p class="settings-help">Receipts: JPG, PNG or PDF, up to 5 MB.</p><p class="settings-error" data-error="proof" hidden></p></section></div>'+
      '<aside class="settings-preview payment-preview"><p class="settings-help">Customer preview · updates as you type</p><h3>How to pay</h3><div id="paymentPreview"></div></aside></div>';
  }
  function methodNumber(m){
    return m.type==='Bank transfer'?(m.bank||'Bank')+' ••••'+m.number.slice(-4):m.number;
  }
  function renderMethods(){
    const list=$('#methodList');if(!list)return;
    $('#methodWarning').hidden=draft.methods.some(m=>m.active);
    list.innerHTML=draft.methods.length?'': '<p class="settings-help">No payment methods added.</p>';
    draft.methods.forEach((m,i)=>{
      list.insertAdjacentHTML('beforeend','<div class="payment-method'+(m.active?'':' off')+'"><div><strong>'+esc(m.name)+'</strong><p>'+esc(m.active?m.account+' · '+methodNumber(m):'Turned off · customers do not see it')+'</p></div>'+
        '<div class="method-actions"><input type="checkbox" role="switch" aria-label="Enable '+esc(m.name)+'" data-method-toggle="'+i+'"'+(m.active?' checked':'')+'>'+
        '<button class="btn icon-btn" type="button" title="Edit method" aria-label="Edit method" data-method-edit="'+i+'">'+icon('edit')+'</button>'+
        '<button class="btn icon-btn" type="button" title="Remove method" aria-label="Remove method" data-method-remove="'+i+'">'+icon('trash')+'</button></div></div>');
    });
  }
  function preview(){
    if(section!=='payment'||!allowed(section))return;
    const hours=Number(stored().booking?.window)||24;
    const deadline=new Date(Date.now()+hours*3600000);
    const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(deadline);
    const active=draft.methods.filter(m=>m.active);
    $('#paymentPreview').innerHTML='<div class="preview-amount">Amount to pay <strong>₱37,500</strong></div>'+
      '<p class="settings-help">Pay within '+hours+' hours (by '+esc(date)+')</p>'+
      (active.length?active.map((m,i)=>'<div class="preview-method"><div><strong>'+esc(m.name)+'</strong><p>'+esc(methodNumber(m)+' · '+m.account)+'</p>'+
        (m.qr?'<img class="preview-qr" src="'+esc(m.qr)+'" alt="'+esc(m.qrDescription||'Payment QR code')+'">':'')+'</div>'+
        '<button class="btn icon-btn" type="button" title="Copy number" aria-label="Copy number" data-copy-method="'+draft.methods.indexOf(m)+'">'+icon('copy')+'</button></div>').join(''):
        '<p class="settings-help">Payment methods will appear here.</p>')+
      '<p class="preview-steps">'+esc(draft.instructions||'')+'</p>'+
      (draft.invoiceNote?'<p><strong>Put INV-0412 in the transfer note.</strong></p>':'')+
      '<p class="settings-help">Send proof: '+[draft.receipt?'Receipt upload':'',draft.reference?'Reference number':''].filter(Boolean).join(', ')+'</p>';
    $('#instructionCount').textContent=draft.instructions.length.toLocaleString('en-US')+' / 2,000';
  }
  function methodForm(index){
    const existing=index==null?null:draft.methods[index];
    const m=existing||{type:'E-wallet',name:'',account:'',number:'',bank:'',qr:'',qrDescription:''};
    let qr=m.qr||'';
    const dialog=WP.modal({title:existing?'Edit payment method':'Add payment method',body:
      '<form class="method-form"><label>Type<select class="select" name="type">'+
      ['E-wallet','Bank transfer','Other'].map(t=>'<option'+(t===m.type?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
      [['Method name','name'],['Account name','account'],['Account or mobile number','number']].map(([label,key])=>
        '<label>'+label+'<input class="input" name="'+key+'" value="'+esc(m[key]||'')+'" required></label>').join('')+
      '<label>Bank name (if applicable)<input class="input" name="bank" value="'+esc(m.bank||'')+'"></label>'+
      '<label>QR image (optional)<input type="file" name="qr" accept="image/*"></label>'+
      '<label>Image description<input class="input" name="qrDescription" value="'+esc(m.qrDescription||'')+'"></label>'+
      '<p class="settings-error" data-file-error hidden></p></form>',
      actions:[{label:'Cancel'},{label:existing?'Save method':'Add method',cls:'primary',onClick:ov=>{
        const form=$('.method-form',ov);if(!form.reportValidity())return false;
        if(form.elements.qr.files.length&&!qr)return false;
        const updated=Object.fromEntries(['type','name','account','number','bank','qrDescription'].map(k=>[k,form.elements[k].value.trim()]));
        if(!updated.name||!updated.account||!updated.number){
          const err=$('[data-file-error]',ov);err.textContent='Enter a method name, account name and number.';err.hidden=false;return false;
        }
        updated.qr=qr;updated.active=existing?existing.active:true;
        if(existing)draft.methods[index]=updated;else draft.methods.push(updated);
        renderMethods();preview();buttons();
      }}]});
    const file=$('[name="qr"]',dialog.el),err=$('[data-file-error]',dialog.el);
    file.onchange=()=>{
      const chosen=file.files[0];if(!chosen){qr=m.qr||'';return;}
      if(!chosen.type.startsWith('image/')||chosen.size>5*1024*1024){
        file.value='';qr=m.qr||'';err.textContent='Choose an image up to 5 MB.';err.hidden=false;return;
      }
      qr='';const reader=new FileReader();reader.onload=()=>{qr=String(reader.result);err.hidden=true;};reader.readAsDataURL(chosen);
    };
  }
  function error(key,msg){
    const el=$('[data-error="'+key+'"]');if(el){el.textContent=msg;el.hidden=!msg;}
  }
  function validate(){
    let ok=true;
    const fail=(k,m)=>{error(k,m);ok=false;};
    if(section==='account'){
      error('first','');error('surname','');error('email','');
      if(!draft.first.trim())fail('first','Enter your first name.');
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim()))fail('email','Enter a valid email address.');
    }
    if(section==='booking'){
      const ranges={window:[1,168],cutoff:[0,60],maxPax:[1,50],almostFull:[1,10],amberHours:[1,168],redHours:[1,168]};
      if(draft.reminder)ranges.reminderHours=[1,48];
      else error('reminderHours','');
      Object.entries(ranges).forEach(([key,[min,max]])=>{
        error(key,'');const n=draft[key];
        if(!Number.isInteger(n)||n<min||n>max)fail(key,'Enter a number from '+min+' to '+max+'.');
      });
      if(draft.reminder&&Number.isInteger(draft.reminderHours)&&Number.isInteger(draft.window)&&draft.reminderHours>=draft.window)
        fail('reminderHours','The reminder must be earlier than the payment window ('+draft.window+' hours).');
      if(Number.isInteger(draft.redHours)&&Number.isInteger(draft.amberHours)&&draft.redHours>=draft.amberHours)
        fail('redHours','Red must be lower than amber.');
    }
    if(section==='payment'){
      error('proof','');if(!draft.receipt&&!draft.reference)fail('proof','Customers need at least one way to send proof.');
    }
    return ok;
  }
  function buttons(){
    const valid=validate();
    $('#saveSettings').disabled=!dirty()||!valid||!allowed(section);
    $('#discardSettings').disabled=!dirty();
  }
  function render(){
    menu();const [,name,description]=current();
    $('#sectionTitle').textContent=name;$('#sectionDescription').textContent=description;
    $('#settingsContent').innerHTML=allowed(section)?({account,booking,payment}[section])():
      '<p>You do not have access to Settings.</p><a class="btn" href="admin-dashboard.html">Back to dashboard</a>';
    $('#paymentMeta').hidden=section!=='payment'||!allowed(section);
    $('.settings-footer > span').textContent=section==='account'?'Saved to your admin account in the database.':
      'Saved in this browser tab only. The database does not store '+(section==='payment'?'payment instructions':'booking rules')+' yet.';
    if(section==='payment'&&allowed(section))renderMethods();
    preview();buttons();
  }
  function confirmDiscard(next){
    if(!dirty()){next();return;}
    WP.modal({title:'You have unsaved changes',body:'<p>Discard your changes?</p>',actions:[
      {label:'Keep editing'},{label:'Discard changes',cls:'danger-solid',onClick:()=>{draft=read(section);baseline=read(section);next();}}
    ]});
  }
  function open(key){
    if(key===section)return;
    confirmDiscard(()=>{
      section=key;draft=read(key);baseline=read(key);
      history.replaceState(null,'','?section='+encodeURIComponent(key));render();
    });
  }
  $('#settingsMenu').onclick=e=>{const b=e.target.closest('[data-section]');if(b)open(b.dataset.section);};
  $('#settingsContent').addEventListener('input',e=>{
    const t=e.target;if(!t.dataset.key)return;
    draft[t.dataset.key]=t.type==='checkbox'?t.checked:t.type==='number'?t.valueAsNumber:t.value;
    if(section==='booking'&&t.dataset.key==='reminder')$('#reminderFields').hidden=!draft.reminder;
    preview();buttons();
  });
  $('#settingsContent').addEventListener('change',e=>{
    const toggle=e.target.closest('[data-method-toggle]');
    if(toggle){draft.methods[Number(toggle.dataset.methodToggle)].active=toggle.checked;renderMethods();preview();buttons();return;}
    const t=e.target;if(!t.dataset.key)return;
    draft[t.dataset.key]=t.type==='checkbox'?t.checked:t.type==='number'?t.valueAsNumber:t.value;
    if(section==='booking'&&t.dataset.key==='reminder')$('#reminderFields').hidden=!draft.reminder;
    preview();buttons();
  });
  $('#settingsContent').addEventListener('click',e=>{
    if(e.target.closest('[data-method-add]')){methodForm(null);return;}
    const edit=e.target.closest('[data-method-edit]');if(edit){methodForm(Number(edit.dataset.methodEdit));return;}
    const remove=e.target.closest('[data-method-remove]');
    if(remove){
      const i=Number(remove.dataset.methodRemove),name=draft.methods[i].name;
      WP.modal({title:'Remove '+esc(name)+'?',body:'<p>Customers will no longer see it. You can add it again later.</p>',
        actions:[{label:'Keep'},{label:'Remove',cls:'danger-solid',onClick:()=>{draft.methods.splice(i,1);renderMethods();preview();buttons();}}]});return;
    }
    const copy=e.target.closest('[data-copy-method]');
    if(copy){navigator.clipboard?.writeText(methodNumber(draft.methods[Number(copy.dataset.copyMethod)]));return;}
    const button=e.target.closest('[data-number]');if(!button)return;
    const input=$('#setting_'+button.dataset.number);if(!input)return;
    const current=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:Number(input.min);
    input.value=String(Math.min(Number(input.max),Math.max(Number(input.min),current+(button.dataset.direction==='up'?1:-1))));
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  $('#discardSettings').onclick=()=>{draft=read(section);baseline=read(section);render();};
  function saveAccount(){
    const full=[draft.first,draft.middle,draft.surname].map(s=>s.trim()).filter(Boolean).join(' '), before=read('account');
    $('#saveSettings').disabled=true;
    WP.post('account_save',{full_name:full,email:draft.email.trim(),phone:(draft.contact||'').trim()}).then(r=>{
      WP.setMe(r.user);
      const s=WP.session();
      defaults.account={first:draft.first.trim(),middle:draft.middle.trim(),surname:draft.surname.trim(),email:s.email,contact:s.phone||''};
      const changes=Object.keys(draft).filter(k=>draft[k]!==before[k]).map(k=>({field:k,before:String(before[k]||'—'),after:String(draft[k]||'—')}));
      WP.logAdd('team','Account details updated','Account details updated',{action:'Account details updated',targetType:'none',changes});
      const b=$('#topbar .profile-copy b');if(b)b.textContent=s.name;
      baseline=read(section);draft=read(section);render();WP.toast('Account details saved');
    },e=>{WP.toastError(e.message);buttons();});
  }
  function save(){
    if(!allowed(section)||!dirty()||!validate())return;
    if(section==='account'){saveAccount();return;}
    const key=section==='account'?'account_'+session.user:section, before=read(section);
    state.settings=state.settings||{};state.settings[key]=JSON.parse(JSON.stringify(draft));
    if(section==='account')state.settings[key].name=[draft.first,draft.middle,draft.surname].map(s=>s.trim()).filter(Boolean).join(' ');
    const changes=Object.keys(draft).filter(k=>draft[k]!==before[k]).map(k=>({
      field:({instructions:'Payment instructions',window:'Payment window',cutoff:'Booking cutoff',maxPax:'Maximum passengers per booking',
        almostFull:'Almost full threshold',received:'Booking received',reminder:'Payment reminder',reminderHours:'Reminder hours',
        confirmed:'Booking confirmed',cancelled:'Booking cancelled',expired:'Booking expired',amberHours:'Amber threshold',redHours:'Red threshold'})[k]||k,
      before:k==='methods'?'Payment methods':k==='instructions'?'Previous instructions':String(before[k]??'—'),
      after:k==='methods'?'Updated payment methods':k==='instructions'?'Updated instructions':String(draft[k]??'—')
    }));
    const label={account:'Account details',booking:'Booking rules',payment:'Payment instructions'}[section];
    WP.logAdd('team',label+' updated',label+' updated',{action:label+' updated',targetType:'none',changes});
    WP.save();baseline=read(section);draft=read(section);render();WP.toast(label+' saved');
  }
  $('#saveSettings').onclick=save;
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]');if(!a||!dirty()||a.target==='_blank'||a.getAttribute('href')==='#'||e.ctrlKey||e.metaKey)return;
    e.preventDefault();confirmDiscard(()=>{leaving=true;location.href=a.href;});
  },true);
  let leaving=false;
  window.addEventListener('beforeunload',e=>{if(dirty()&&!leaving){e.preventDefault();e.returnValue='';}});
  render();
}
})();
