(function(){
  'use strict';
  if(!WP.mount('packages'))return;
  const {$,$$,esc,icon,peso}=WP;
  const id=new URLSearchParams(location.search).get('id');
  const embedded=new URLSearchParams(location.search).get('embed')==='1'&&window.parent!==window;
  const existing=id?WP.pkgById(id):null;
  const listUrl='admin-packages.html';
  if(id&&!existing){location.replace(listUrl);return;}
  const names=['Basics','Itinerary','Places to Explore','Local Delicacies','Price and Departures','Review and Publish'];
  const inclusions=['Regional transport','Stays','Selected meals','Attraction passes'];
  const clone=x=>JSON.parse(JSON.stringify(x));
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const addDays=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const blankPhoto=()=>({src:'',alt:'',name:''});
  const day=()=>({title:'',description:'',hotel:'',noOvernight:false});
  const item=()=>({name:'',description:'',photo:blankPhoto()});
  const places={
    Mondstadt:[['Windrise','Dawn Winery','Stormterror’s Lair'],['Sweet Madame','Northern Apple Stew','Mondstadt Hash Brown']],
    Liyue:[['Liyue Harbor','Qingce Village','Jueyun Karst'],['Mora Meat','Almond Tofu','Golden Shrimp Balls']],
    Inazuma:[['Narukami Shrine','Inazuma City','Tatarasuna'],['Sakura Mochi','Onigiri','Tricolor Dango']],
    Sumeru:[['Sumeru City','Pardis Dhyai','Aaru Village'],['Pita Pocket','Tandoori Roast Chicken','Samosa']],
    Natlan:[['Hot Spring Hills','Children of Echoes','Coastal Trails'],['Saurian Crackers','Fried Corn','Mountain Chili']],
    Fontaine:[['Court of Fontaine','Romaritime Harbor','Elynas'],['Fonta','Pate de Fruit','Fish and Chips']],
    Snezhnaya:[['Winter Harbor','Snowfield Ridge','Northern Tundra'],['Borscht','Pirozhki','Winter Stew']]
  };
  function sample(p){
    const slug=p.nation.toLowerCase(), src=['mondstadt','liyue','inazuma','sumeru','natlan','fontaine','snezhnaya'].includes(slug)?'../assets/'+slug+'.png':'';
    const photo=()=>({src,alt:'Landscape illustration of '+p.nation,name:src?slug+'.png':''});
    const sets=places[p.nation]||[[p.nation+' City','Scenic Trail','Harbor Walk'],['Local Soup','Market Rice','House Dessert']];
    return {description:'Explore '+p.nation+' with local guides and discover its most memorable sights.',cover:photo(),included:['Regional transport','Stays','Selected meals'],
      hotel:{name:p.nation+' Guest House',photo:photo(),caption:'Breakfast and Wi-Fi included'},
      itinerary:Array.from({length:p.days},(_,i)=>({title:i===p.days-1?'Departure':i===0?'Arrival in '+p.nation:'Explore '+sets[0][(i-1)%3],
        description:i===p.days-1?'Check out and return from the trip.':'Explore '+p.nation+' with the local guide.',hotel:i===p.days-1?'':p.nation+' Guest House',noOvernight:i===p.days-1})),
      places:sets[0].map(n=>({name:n,description:'Explore '+n+' with a local guide.',photo:photo()})),
      delicacies:sets[1].map(n=>({name:n,description:'A local dish served in '+p.nation+'.',photo:photo()}))};
  }
  const empty={nation:'',title:'',subtitle:'',description:'',cover:blankPhoto(),included:[],
    hotel:{name:'',photo:blankPhoto(),caption:''},itinerary:[],places:[],delicacies:[],
    days:'',nights:'',price:'',seats:'',departures:[],catalogStatus:'draft',archived:false};
  const data=existing?Object.assign(clone(empty),sample(existing),clone(existing)):clone(empty);
  if(existing){
    if(!data.subtitle)data.subtitle=existing.title||'';
    if(existing.imageData&&!existing.cover)data.cover={src:existing.imageData,alt:existing.nation+' cover image',name:existing.imageName||'Cover image'};
    if(existing.imageRemoved&&!existing.cover)data.cover=blankPhoto();
    data.catalogStatus=existing.catalogStatus||'active';
    const linked=WP.bookings().filter(b=>b.pkg===id);
    data.departures=(existing.departures||[{start:existing.date}]).map(d=>{
      const bookings=linked.filter(b=>b.departure===d.start);
      return {...d,seats:d.seats??existing.seats,booked:d.booked??bookings.filter(b=>['pending','confirmed'].includes(b.status)).reduce((n,b)=>n+b.pax,0),
        locked:bookings.length>0||!!d.booked,bookingCount:bookings.length||d.booked||0,original:d.start,originalSeats:d.seats??existing.seats};
    });
  }
  const linkedCount=existing?WP.bookings().filter(b=>b.pkg===id).length:0;
  const hasBookings=!!(linkedCount||existing?.booked);
  let step=0, attempted=new Set(), leaving=false, nightsManual=false, pendingImages=0;
  const initial=JSON.stringify(data);
  const get=path=>path.split('.').reduce((o,k)=>o?.[k],data);
  const set=(path,value)=>{const keys=path.split('.'), key=keys.pop();keys.reduce((o,k)=>o[k],data)[key]=value;};
  const dirty=()=>JSON.stringify(data)!==initial;
  const textOk=x=>typeof x==='string'&&x.trim().length>0;
  const photoOk=p=>!!p?.src&&textOk(p.alt);
  const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s));
  const status=()=>data.archived?'archived':data.catalogStatus||'draft';
  const statusLabel=()=>({draft:'Draft',active:'Active',inactive:'Inactive',archived:'Archived'}[status()]||'Draft');
  function problems(s){
    const e=[];
    if(s===0){
      if(!textOk(data.nation)||!textOk(data.subtitle))e.push('Add a nation and subtitle.');
      if(!textOk(data.description))e.push('Add a short description.');
      if(!photoOk(data.cover))e.push('Add a cover image and its description.');
      if(data.hotel.photo.src&&!textOk(data.hotel.photo.alt))e.push('Add a description for the hotel photo.');
      if(data.included.includes('Stays')&&(!textOk(data.hotel.name)||!photoOk(data.hotel.photo)||!textOk(data.hotel.caption)))e.push('Complete the hotel name, photo, image description and caption.');
    }
    if(s===1){
      if(data.itinerary.length!==+data.days||!+data.days)e.push('Itinerary: '+data.itinerary.length+' of '+(data.days||'the required')+' days.');
      if(data.itinerary.some((d,i)=>!textOk(d.title)||!textOk(d.description)||d.description.length>300||(!d.noOvernight&&!textOk(d.hotel))||(d.noOvernight&&i!==data.itinerary.length-1)))e.push('Complete each day’s title, description and overnight stay.');
    }
    if(s===2||s===3){
      const a=s===2?data.places:data.delicacies, label=s===2?'places':'delicacies';
      if(a.length<3||a.length>4)e.push('Add 3 to 4 '+label+'.');
      if(a.some(x=>!textOk(x.name)||!textOk(x.description)||x.description.length>300||!photoOk(x.photo)))e.push('Complete each item’s name, description, photo and image description.');
    }
    if(s===4){
      if(!Number.isInteger(+data.days)||+data.days<1||!Number.isInteger(+data.nights)||+data.nights<0)e.push('Enter valid days and nights.');
      if(!Number.isFinite(+data.price)||+data.price<=0)e.push('Price must be above 0.');
      if(data.seats===''||!Number.isInteger(+data.seats)||+data.seats<0)e.push('Enter a nonnegative default seat count.');
      if(!data.departures.length)e.push('Add at least one departure.');
      data.departures.forEach((d,i)=>{
        const msg=dateError(d,i);if(msg)e.push('Departure '+(i+1)+': '+msg);
        if(!Number.isInteger(+d.seats)||+d.seats<0||+d.seats<(d.booked||0))e.push('Departure '+(i+1)+': seats cannot be negative or below the booked count.');
      });
    }
    return [...new Set(e)];
  }
  function dateError(d,i){
    if(!validDate(d.start))return 'Choose a valid date.';
    if(d.start<today()&&!d.locked)return 'This date is in the past.';
    if(data.departures.some((x,j)=>j!==i&&x.start===d.start))return 'Already added. Choose a different date.';
    return '';
  }
  const allComplete=()=>[0,1,2,3,4].every(s=>!problems(s).length);
  const field=(label,path,options={})=>{
    const v=get(path)??'', type=options.type||'text', max=options.max;
    const attrs=' data-path="'+esc(path)+'"'+(max?' maxlength="'+max+'"':'')+(options.min!==undefined?' min="'+options.min+'"':'');
    const input=options.area?'<textarea class="input"'+attrs+' rows="3">'+esc(v)+'</textarea>':
      '<input class="input" type="'+type+'"'+attrs+' value="'+esc(v)+'">';
    return '<div class="wizard-field'+(options.full?' full':'')+'"><label>'+esc(label)+input+'</label>'+
      (max?'<div class="wizard-count" data-counter="'+esc(path)+'">'+String(v).length+' / '+max+'</div>':'')+'</div>';
  };
  const check=(label,path)=>'<label class="wizard-check"><input type="checkbox" data-path="'+esc(path)+'"'+(get(path)?' checked':'')+'> '+esc(label)+'</label>';
  const button=(label,action,attrs='',cls='')=>'<button type="button" class="btn '+cls+'" data-action="'+action+'" '+attrs+'>'+label+'</button>';
  function photoField(label,path){
    const p=get(path)||blankPhoto();
    if(path==='cover'||path==='hotel.photo'||((path.startsWith('places.')||path.startsWith('delicacies.'))&&path.endsWith('.photo'))){
      return '<div class="wizard-section"><h3>'+esc(label)+'</h3><div class="wizard-cover-picture">'+
        (p.src?'<img alt="" src="'+esc(p.src)+'">':icon('box'))+
        '<div class="wizard-cover-actions">'+
        button(icon('edit'),'photo','data-photo="'+esc(path)+'" aria-label="'+(p.src?'Replace ':'Upload ')+esc(label)+'" title="'+(p.src?'Replace image':'Upload image')+'"')+
        (p.src?button(icon('trash'),'remove-photo','data-photo="'+esc(path)+'" aria-label="Remove '+esc(label)+'" title="Remove image"'):'')+
        '</div></div><input type="file" accept="image/png,image/jpeg" hidden data-upload="'+esc(path)+'">'+
        '<p class="wizard-hint">'+esc(p.name||'No image selected')+' · JPG or PNG, up to 5 MB.</p>'+
        field('Short image description for screen readers',path+'.alt',{max:160})+'</div>';
    }
    return '<div class="wizard-section"><h3>'+esc(label)+'</h3><div class="wizard-image"><span class="wizard-image-preview">'+
      (p.src?'<img alt="" src="'+esc(p.src)+'">':icon('box'))+'</span><span>'+esc(p.name||'No image selected')+'</span>'+
      button(p.src?'Replace image':'Upload image','photo','data-photo="'+esc(path)+'"')+
      (p.src?button('Remove','remove-photo','data-photo="'+esc(path)+'"'):'')+
      '<input type="file" accept="image/png,image/jpeg" hidden data-upload="'+esc(path)+'"></div>'+
      '<p class="wizard-hint">JPG or PNG, up to 5 MB.</p>'+field('Short image description for screen readers',path+'.alt',{max:160})+'</div>';
  }
  function basics(){
    const nations=[...new Set([...Object.keys(places),...WP.packages().map(p=>p.nation),data.nation].filter(Boolean))].sort();
    return '<h2>Basics</h2><div class="wizard-basics-columns"><div class="wizard-basics-fields"><div class="wizard-field"><label>Nation<select class="select" data-path="nation"><option value="">Select a nation</option>'+
      nations.map(n=>'<option'+(n===data.nation?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label></div>'+
      field('Subtitle','subtitle')+field('Description','description',{area:true,max:500})+'</div>'+
      '<div class="wizard-basics-cover">'+photoField('Cover image','cover')+'</div></div><div class="wizard-section"><h3>What is included</h3><div class="wizard-checks">'+
      inclusions.map(x=>'<label><input type="checkbox" data-include="'+esc(x)+'"'+(data.included.includes(x)?' checked':'')+'> '+esc(x)+'</label>').join('')+
      '</div></div><div class="wizard-section"><h3>Hotel</h3><div class="wizard-basics-columns">'+
      '<div class="wizard-basics-fields">'+field('Hotel name','hotel.name')+field('Caption','hotel.caption')+'</div>'+
      '<div class="wizard-basics-cover">'+photoField('Hotel photo','hotel.photo')+'</div></div></div>';
  }
  function reorderButtons(kind,i,len){
    const a='data-kind="'+kind+'" data-index="'+i+'"';
    return '<div class="wizard-actions wizard-reorder-actions">'+
      button('<span class="wizard-up-icon">'+icon('down')+'</span>','up',a+' aria-label="Move up" title="Move up"'+(i===0?' disabled':''))+
      button(icon('down'),'down',a+' aria-label="Move down" title="Move down"'+(i===len-1?' disabled':''))+
      button(icon('trash'),'remove',a+' aria-label="Remove" title="Remove"')+'</div>';
  }
  function itinerary(){
    return '<h2>Itinerary</h2><p class="'+(data.itinerary.length===+data.days&&+data.days?'wizard-ok':'wizard-hint')+'">'+
      data.itinerary.length+' of '+(data.days||'—')+' days</p>'+
      data.itinerary.map((d,i)=>'<article class="wizard-card" data-drag-kind="itinerary" data-index="'+i+'"><div class="wizard-card-head"><h3 draggable="true" data-drag-handle="itinerary" data-index="'+i+'">Day '+(i+1)+'</h3>'+
        reorderButtons('itinerary',i,data.itinerary.length)+'</div>'+field('Title','itinerary.'+i+'.title')+
        field('Description','itinerary.'+i+'.description',{area:true,max:300})+
        (i===data.itinerary.length-1?check('No overnight stay','itinerary.'+i+'.noOvernight'):'')+
        (!d.noOvernight?field('Overnight stay (hotel name)','itinerary.'+i+'.hotel'):'')+'</article>').join('')+
      button(icon('plus')+' Add day','add','data-kind="itinerary"');
  }
  function collection(kind){
    const place=kind==='places', title=place?'Places to Explore':'Local Delicacies', singular=place?'place':'delicacy', a=data[kind];
    return '<h2>'+title+'</h2><p class="wizard-hint">'+a.length+' of 4</p>'+
      a.map((x,i)=>'<article class="wizard-card"><div class="wizard-card-head"><h3>'+(place?'Place ':'Delicacy ')+(i+1)+'</h3>'+
        reorderButtons(kind,i,a.length)+'</div>'+
        '<div class="wizard-basics-columns"><div class="wizard-basics-fields">'+
          field('Name',kind+'.'+i+'.name')+field('Description',kind+'.'+i+'.description',{area:true,max:300})+
          '</div><div class="wizard-basics-cover">'+photoField('Photo',kind+'.'+i+'.photo')+'</div></div></article>').join('')+
      button(icon('plus')+' Add '+singular,'add','data-kind="'+kind+'"'+(a.length>=4?' disabled':''));
  }
  let repeatOpen=false, repeat={start:'',frequency:'week',weekday:'',count:'4'};
  function priceStep(){
    const rows=data.departures.map((d,i)=>({d,i})).sort((a,b)=>(a.d.start||'9999').localeCompare(b.d.start||'9999'));
    return '<h2>Price and Departures</h2><div class="wizard-grid three">'+
      field('Days','days',{type:'number',min:1})+field('Nights','nights',{type:'number',min:0})+
      priceField()+'</div>'+
      '<p class="wizard-hint">Nights fill in from days and can be changed.</p>'+
      (existing&&+data.price!==+existing.price?'<p class="wizard-banner">Price changes apply to new bookings only. Existing invoices stay as they are.</p>':'')+
      '<div class="wizard-section"><div class="wizard-section-head"><h3>Departures · '+data.departures.length+' departures</h3></div>'+
      '<div class="wizard-repeat"><div class="wizard-section-head"><span>Generate dates for regular trips</span>'+button('Repeat helper','repeat')+'</div>'+
      (repeatOpen?'<div class="wizard-grid">'+
        repeatField('First date','start','date')+
        '<div class="wizard-field"><label>Repeat<select class="select" data-repeat="frequency">'+
          [['week','Every week'],['fortnight','Every 2 weeks'],['month','Every month']].map(x=>'<option value="'+x[0]+'"'+(repeat.frequency===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select></label></div>'+
        '<div class="wizard-field"><label>Weekday<select class="select" data-repeat="weekday"><option value="">Match first date</option>'+
        ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i)=>'<option value="'+i+'"'+(repeat.weekday===String(i)?' selected':'')+'>'+d+'</option>').join('')+'</select></label></div>'+
        repeatField('Number of departures','count','number')+button('Generate dates','generate')+'</div>':'')+'</div>'+
      field('Default seats for new departures','seats',{type:'number',min:1})+
      '<div class="wizard-dep-head"><span>Departure date</span><span>Seats</span><span>Booked</span><span>Status</span><span></span></div>'+
      rows.map(({d,i})=>{
        const err=dateError(d,i), changed=d.original&&(d.start!==d.original||+d.seats!==+d.originalSeats);
        const tag=+d.booked>=+d.seats?'Sold out':'Open', editTag=!d.original?'New':changed?'Edited':'';
        return '<div class="wizard-dep-row"><input type="date" class="input" aria-label="Departure date" data-dep="'+i+'" data-key="start" value="'+esc(d.start||'')+'"'+(d.locked?' disabled':'')+'>'+
          '<input type="number" class="input" aria-label="Seats" min="'+Math.max(0,+d.booked||0)+'" data-dep="'+i+'" data-key="seats" value="'+esc(d.seats)+'">'+
          '<span>'+((d.booked||0)+' / '+(d.seats||0))+'</span><span class="pill '+(tag==='Open'?'active':'sold-out')+'">'+tag+'</span>'+
          button(d.locked?icon('lock'):icon('trash'),'remove-dep','data-index="'+i+'" aria-label="'+(d.locked?'Date locked':'Remove departure')+'"'+(d.locked?' disabled':''))+
          (editTag?'<span class="wizard-row-tag">'+editTag+'</span>':'')+
          (err?'<p class="wizard-error">'+esc(err)+'</p>':'')+
          (d.locked?'<p class="wizard-hint">Date locked, '+(d.bookingCount||d.booked||1)+' bookings. Seats cannot go below '+(d.booked||0)+'.</p>':'')+'</div>';
      }).join('')+button(icon('plus')+' Add departure','add-dep')+'</div>';
  }
  function priceField(){
    const price=data.price===''?'':Number(data.price).toLocaleString('en-US');
    return '<div class="wizard-field"><label>Price per person (₱)<input class="input" inputmode="decimal" data-path="price" data-formatted-price value="'+esc(price)+'"></label></div>';
  }
  function repeatField(label,key,type){
    return '<div class="wizard-field"><label>'+label+'<input class="input" type="'+type+'" data-repeat="'+key+'" value="'+esc(repeat[key])+'"></label></div>';
  }
  function review(){
    return '<h2>Review and Publish</h2><div class="wizard-checklist">'+[0,1,2,3,4].map(s=>{
      const errors=problems(s);
      return '<button data-action="step" data-index="'+s+'"><span>'+esc(names[s])+(errors.length?'<small class="wizard-error"> · '+esc(errors[0])+'</small>':'')+'</span>'+
        '<b class="'+(errors.length?'wizard-error':'wizard-ok')+'">'+(errors.length?'✕':'✓')+'</b></button>';
    }).join('')+'</div>'+
      '<h3>Package Preview</h3><div class="wizard-summary">'+
      (data.cover.src?'<img alt="'+esc(data.cover.alt)+'" src="'+esc(data.cover.src)+'">':'<div class="wizard-summary-placeholder"></div>')+
      '<div><h3>'+esc(data.subtitle||'Untitled package')+'</h3><p>'+esc(data.nation||'No nation')+'</p>'+
      '<p>'+esc(data.days||0)+' days / '+esc(data.nights||0)+' nights · '+peso(+data.price||0)+' per person</p>'+
      '<p>Next departure: '+esc(data.departures.map(d=>d.start).filter(d=>d>=today()).sort()[0]||'None scheduled')+'</p></div></div>'+
      '<div class="wizard-section"><h3>Status</h3>'+
      (data.archived?'<p>Archived</p>':'<div class="wizard-field"><label>Package status<select class="select" data-path="catalogStatus">'+
        [['draft','Draft'],['active','Active'],['inactive','Inactive']].map(x=>'<option value="'+x[0]+'"'+(data.catalogStatus===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+
      '</select></label></div>')+'<p class="wizard-hint">Sold out is calculated automatically from departure seats.</p></div>'+
      (existing?'<div class="wizard-section"><h3>Archive or Delete</h3><div class="wizard-actions">'+
        button(data.archived?'Restore':'Archive package','archive')+
        button('Delete package','delete',hasBookings?'disabled':'','danger')+'</div>'+
        '<p class="wizard-hint">'+(hasBookings?'Delete is not available because this package has bookings. Archive it to hide it and keep every record.':'Deleting permanently removes this package.')+'</p></div>':'');
  }
  function drawNav(){
    const title=$('#wizardTitle'), st=$('#wizardStatus');
    title.textContent=existing?'Edit package: '+(data.subtitle||data.nation||existing.title):'New package';
    st.textContent=statusLabel();st.className='pill '+status();
    const before=JSON.parse(initial), n=Object.keys(data).filter(k=>JSON.stringify(data[k])!==JSON.stringify(before[k])).length;
    $('#changes').textContent=n?n+' unsaved change'+(n===1?'':'s'):'';
    $('#steps').innerHTML=names.map((n,i)=>{
      const bad=attempted.has(i)&&i<5&&problems(i).length, complete=i<5&&!problems(i).length;
      return '<button class="wizard-step'+(step===i?' current':'')+'" data-step="'+i+'"'+(step===i?' aria-current="step"':'')+'>'+
        '<span class="step-number">'+(i+1)+'</span><span>'+esc(n)+'</span><span class="step-mark'+(bad?' error':'')+'">'+
        (bad?'✕':step===i?'●':complete?'✓':'')+'</span></button>';
    }).join('');
    $('#save').textContent=existing?'Save changes':'Save draft';
    $('#save').style.display=step===5?'none':'';
    $('#next').textContent=step===5?(existing?'Save changes':'Publish'):'Next: '+names[step+1];
  }
  function draw(reset=true){
    const content=$('#stepContent'), scroll=content.scrollTop;
    content.innerHTML=[basics,itinerary,()=>collection('places'),()=>collection('delicacies'),priceStep,review][step]();
    content.scrollTop=reset?0:scroll;drawNav();
  }
  function go(i){
    if(i<0||i>5)return;
    attempted.add(step);
    if(i===5)for(let n=0;n<5;n++)attempted.add(n);
    step=i;draw();
  }
  function notice(message){WP.toast(message);}
  function confirmModal(options){
    const modal=WP.modal(options);
    modal.el.classList.add('wizard-confirm-centered');
    return modal;
  }
  function returnToList(message){
    if(embedded){leaving=true;window.parent.postMessage({type:'package-editor-finished',message:message||''},'*');return;}
    if(message)sessionStorage.setItem('wpg_package_notice',message);
    leaving=true;location.href=listUrl;
  }
  function leave(url){
    if(embedded){
      if(!dirty()){returnToList();return;}
      confirmModal({title:'You have unsaved changes',body:'<p>Discard your changes and close the editor?</p>',actions:[
        {label:'Keep editing'},{label:'Discard changes',cls:'danger-solid',onClick:()=>returnToList()}
      ]});return;
    }
    if(!dirty()){leaving=true;location.href=url;return;}
    confirmModal({title:'You have unsaved changes',body:'<p>Discard your changes and leave this page?</p>',actions:[
      {label:'Keep editing'},{label:'Discard changes',cls:'danger-solid',onClick:()=>{leaving=true;location.href=url;}}
    ]});
  }
  function persist(mode){
    if(pendingImages){notice('Please wait for the images to finish loading.');return;}
    if(!textOk(data.nation)||!textOk(data.subtitle)){attempted.add(0);go(0);notice('Enter a nation and subtitle first.');return;}
    const full=mode==='publish'||(mode==='edit'&&status()!=='draft'&&status()!=='archived');
    if(full&&!allComplete()){
      for(let i=0;i<5;i++)attempted.add(i);
      go(5);notice('Complete the marked steps before saving.');return;
    }
    if(mode==='publish'&&data.catalogStatus==='draft')data.catalogStatus='active';
    if(mode==='draft')data.catalogStatus='draft';
    const output=clone(data);
    output.nation=output.nation.trim();output.subtitle=output.subtitle.trim();
    output.title=output.nation+' - '+output.subtitle;
    output.days=+output.days||0;output.nights=+output.nights||0;output.price=+output.price||0;output.seats=+output.seats||0;
    output.departures=output.departures.slice().sort((a,b)=>a.start.localeCompare(b.start)).map(d=>({
      start:d.start,end:validDate(d.start)?addDays(d.start,Math.max(0,output.days-1)):d.start,
      seats:+d.seats||0,booked:+d.booked||0
    }));
    output.date=output.departures[0]?.start||'';
    output.archived=!!output.archived;
    output.booked=existing?.booked||0;
    output.cover=output.cover||blankPhoto();
    output.imageData=output.cover.src.startsWith('data:')?output.cover.src:'';
    output.imageRemoved=!output.cover.src;
    const backup=clone(WP.state());
    const savedId=id||'p'+Date.now().toString(36);
    if(existing)Object.assign(existing,output);
    else WP.packages().push(Object.assign({id:savedId},output));
    const changes=existing?['nation','title','subtitle','description','included','hotel','itinerary','places','delicacies','days','nights','price','seats','departures','catalogStatus','archived','cover'].filter(k=>{
      return JSON.stringify(JSON.parse(initial)[k])!==JSON.stringify(output[k]);
    }):[];
    const brief=v=>typeof v==='object'?'[updated content]':String(v??'—').slice(0,300);
    const before=JSON.parse(initial);
    function describeChanges(a,b,path){
      if(JSON.stringify(a)===JSON.stringify(b))return [];
      if(path.endsWith('.src'))return [{field:path.replace(/\.src$/,'')+' image',before:a?'Previous image':'None',after:b?'Updated image':'Removed'}];
      if(a&&b&&typeof a==='object'&&typeof b==='object'){
        return [...new Set([...Object.keys(a),...Object.keys(b)])]
          .filter(k=>!['locked','original','originalSeats','bookingCount'].includes(k))
          .flatMap(k=>describeChanges(a[k],b[k],path+'.'+k));
      }
      return [{field:path,before:brief(a),after:brief(b)}];
    }
    const fields=changes.flatMap(k=>describeChanges(before[k],output[k],k));
    const priceChanged=existing&&+before.price!==+output.price;
    const summary=priceChanged?'Price '+WP.peso(before.price)+' to '+WP.peso(output.price):
      existing?'Package details updated':mode==='draft'?'Draft saved':'Package published';
    if(!existing||fields.length)WP.logAdd('package',output.title,summary,{
      action:existing?'Edited package':mode==='draft'?'Created package as draft':'Published package',
      targetType:'package',targetId:savedId,changes:fields,
      step:priceChanged?'Price and departures. Applies to new bookings only.':''
    });
    if(existing){
      data.departures.forEach(d=>{
        if(!d.original)WP.logAdd('package',output.title,d.start,{action:'Added departure',targetType:'package',targetId:savedId,
          changes:[{field:'Departure',before:'—',after:d.start}]});
        else if(d.start!==d.original||+d.seats!==+d.originalSeats)WP.logAdd('package',output.title,'Departure edited',{action:'Edited departure',
          targetType:'package',targetId:savedId,changes:[{field:'Departure',before:d.original,after:d.start},{field:'Seats',before:String(d.originalSeats),after:String(d.seats)}]});
      });
      before.departures.filter(d=>d.original&&!data.departures.some(x=>x.original===d.original)).forEach(d=>
        WP.logAdd('package',output.title,d.original,{action:'Removed departure',targetType:'package',targetId:savedId,
          changes:[{field:'Departure',before:d.original,after:'Removed'}]}));
      if(before.catalogStatus!==output.catalogStatus)WP.logAdd('package',output.title,'Status changed',{action:'Changed package status',
        targetType:'package',targetId:savedId,changes:[{field:'Status',before:before.catalogStatus,after:output.catalogStatus}]});
    }
    if(!WP.save()){
      if(existing){
        const previous=backup.pkgs.find(p=>p.id===id);
        Object.keys(existing).forEach(k=>delete existing[k]);Object.assign(existing,previous);
      }else WP.state().pkgs=backup.pkgs;
      WP.state().log=backup.log;
      notice('Storage is full. Remove or replace some photos with smaller images and try again.');return;
    }
    returnToList(mode==='publish'?output.title+' is now live':mode==='draft'?'Draft saved':'Changes saved');
  }
  function archive(){
    if(!existing)return;
    const restoring=!!existing.archived;
    confirmModal({title:restoring?'Restore package?':'Archive package?',
      body:'<p>'+(restoring?'Restore this package to the catalog editor.':'This hides the package from customers and keeps every booking record.')+'</p>',
      actions:[{label:'Keep package'},{label:restoring?'Restore':'Archive',cls:'primary',onClick:()=>{
        const before=existing.archived?'Archived':existing.catalogStatus||'Active';
        existing.archived=!restoring;
        if(restoring)existing.catalogStatus=existing.catalogStatus==='active'?'active':'draft';
        WP.logAdd('package',existing.title,restoring?'Package restored':'Package archived',{
          action:restoring?'Restored package':'Archived package',targetType:'package',targetId:id,
          changes:[{field:'Status',before,after:restoring?existing.catalogStatus:'Archived'}]
        });
        WP.save();returnToList(restoring?'Package restored':'Package archived');
      }}]});
  }
  function removePackage(){
    if(!existing||hasBookings)return;
    confirmModal({title:'Delete this package permanently?',body:'<p>This cannot be undone.</p>',actions:[
      {label:'Keep package'},{label:'Delete package',cls:'danger-solid',onClick:()=>{
        WP.state().pkgs=WP.packages().filter(p=>p.id!==id);
        WP.logAdd('package',existing.title,'Package deleted',{action:'Deleted package',targetType:'package',targetId:id,missing:true,
          changes:[{field:'Package',before:existing.title,after:'Deleted'}]});
        WP.save();returnToList('Package deleted');
      }}
    ]});
  }
  function generate(){
    if(!validDate(repeat.start)||!Number.isInteger(+repeat.count)||+repeat.count<1||+repeat.count>52){notice('Choose a first date and 1 to 52 departures.');return;}
    let first=repeat.start;
    if(repeat.weekday!==''){
      const dayOfWeek=new Date(first+'T12:00:00').getDay();
      first=addDays(first,(+repeat.weekday-dayOfWeek+7)%7);
    }
    for(let i=0;i<+repeat.count;i++){
      let start;
      if(repeat.frequency==='month'){
        const d=new Date(first+'T12:00:00'), originalDay=d.getDate();
        d.setDate(1);d.setMonth(d.getMonth()+i);
        const max=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(originalDay,max));
        start=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
        if(repeat.weekday!=='')start=addDays(start,(+repeat.weekday-d.getDay()+7)%7);
      }else start=addDays(first,i*(repeat.frequency==='fortnight'?14:7));
      data.departures.push({start,seats:data.seats===''?1:+data.seats,booked:0,locked:false});
    }
      repeatOpen=false;draw(false);
  }
  function syncInput(e){
    const t=e.target;
    if(t.dataset.path){
      const path=t.dataset.path, value=t.type==='checkbox'?t.checked:t.hasAttribute('data-formatted-price')?t.value.replace(/,/g,''):t.value;
      set(path,value);
      if(path==='days'&&!nightsManual){data.nights=Math.max(0,+value-1);const n=$('[data-path="nights"]');if(n)n.value=data.nights;}
      if(path==='nights')nightsManual=true;
      const counter=$('[data-counter="'+path+'"]');
      if(counter)counter.textContent=String(value).length+' / '+(t.maxLength>0?t.maxLength:'');
    }
    if(t.dataset.include){
      data.included=t.checked?[...new Set([...data.included,t.dataset.include])]:data.included.filter(x=>x!==t.dataset.include);
    }
    if(t.dataset.dep!==undefined){
      const d=data.departures[+t.dataset.dep];if(d&&!d.locked||d&&t.dataset.key==='seats')d[t.dataset.key]=t.value;
    }
    if(t.dataset.repeat)repeat[t.dataset.repeat]=t.value;
    drawNav();
  }
  const content=$('#stepContent');
  content.addEventListener('input',syncInput);
  content.addEventListener('change',e=>{
    const t=e.target;
    if(t.hasAttribute('data-formatted-price')&&t.value.trim()&&Number.isFinite(+data.price))t.value=Number(data.price).toLocaleString('en-US');
    if(t.dataset.upload){
      const file=t.files[0], path=t.dataset.upload;if(!file)return;
      if(!['image/jpeg','image/png'].includes(file.type)||file.size>5*1024*1024){notice('Choose a JPG or PNG up to 5 MB.');return;}
      pendingImages++;
      const reader=new FileReader();
      reader.onload=()=>{
        const img=new Image();
        img.onload=()=>{
          const canvas=document.createElement('canvas'), scale=Math.min(1,800/Math.max(img.width,img.height));
          canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
          canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
          const old=get(path);set(path,{src:canvas.toDataURL('image/jpeg',.7),alt:old.alt||'',name:file.name});pendingImages--;draw(false);
        };
        img.onerror=()=>{pendingImages--;notice('Unable to read the image.');};img.src=reader.result;
      };
      reader.onerror=()=>{pendingImages--;notice('Unable to read the image.');};reader.readAsDataURL(file);return;
    }
    if(t.dataset.dep!==undefined||t.dataset.path==='catalogStatus'||t.dataset.path?.endsWith('.noOvernight'))draw(false);
    else if(t.dataset.path==='price'){
      const note=$('.wizard-price-note',content);
      if(!note&&existing&&+data.price!==+existing.price)draw(false);
    }
  });
  content.addEventListener('click',e=>{
    const b=e.target.closest('[data-action]');if(!b)return;
    const a=b.dataset.action, kind=b.dataset.kind, i=+b.dataset.index;
    if(a==='step'){go(i);return;}
    if(a==='photo'){$('[data-upload="'+b.dataset.photo+'"]',content).click();return;}
    if(a==='remove-photo'){set(b.dataset.photo,blankPhoto());draw(false);return;}
    if(a==='add'&&['itinerary','places','delicacies'].includes(kind)){
      if(kind!=='itinerary'&&data[kind].length>=4)return;
      data[kind].push(kind==='itinerary'?day():item());draw(false);return;
    }
    if(['up','down','remove'].includes(a)&&['itinerary','places','delicacies'].includes(kind)){
      const arr=data[kind];
      if(a==='remove')arr.splice(i,1);
      else {const j=i+(a==='up'?-1:1);if(j>=0&&j<arr.length)[arr[i],arr[j]]=[arr[j],arr[i]];}
      if(kind==='itinerary')arr.forEach((d,j)=>{if(j!==arr.length-1)d.noOvernight=false;});
      draw(false);return;
    }
    if(a==='add-dep'){data.departures.push({start:'',seats:data.seats===''?1:+data.seats,booked:0,locked:false});draw(false);return;}
    if(a==='remove-dep'){if(!data.departures[i].locked)data.departures.splice(i,1);draw(false);return;}
    if(a==='repeat'){repeatOpen=!repeatOpen;draw(false);return;}
    if(a==='generate'){generate();return;}
    if(a==='archive'){archive();return;}
    if(a==='delete'){removePackage();return;}
  });
  let dragging=null;
  content.addEventListener('dragstart',e=>{
    const h=e.target.closest('[data-drag-handle]');if(!h)return;
    dragging=+h.dataset.index;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(dragging));
  });
  content.addEventListener('dragover',e=>{if(dragging!==null&&e.target.closest('[data-drag-kind="itinerary"]'))e.preventDefault();});
  content.addEventListener('drop',e=>{
    const card=e.target.closest('[data-drag-kind="itinerary"]');if(dragging===null||!card)return;
    e.preventDefault();const target=+card.dataset.index, moved=data.itinerary.splice(dragging,1)[0];
    data.itinerary.splice(target,0,moved);data.itinerary.forEach((d,j)=>{if(j!==data.itinerary.length-1)d.noOvernight=false;});
    dragging=null;draw(false);
  });
  content.addEventListener('dragend',()=>{dragging=null;});
  $('#steps').addEventListener('click',e=>{const b=e.target.closest('[data-step]');if(b)go(+b.dataset.step);});
  $('#back').onclick=()=>step?go(step-1):leave(listUrl);
  $('#save').onclick=()=>persist(existing?'edit':'draft');
  $('#next').onclick=()=>step<5?go(step+1):persist(existing?'edit':'publish');
  document.addEventListener('click',e=>{
    if(e.target.closest('#signOut')&&dirty()){
      e.preventDefault();e.stopImmediatePropagation();
      confirmModal({title:'You have unsaved changes',body:'<p>Discard your changes and sign out?</p>',actions:[
        {label:'Keep editing'},{label:'Discard changes',cls:'danger-solid',onClick:()=>{leaving=true;WP.signOut();}}
      ]});return;
    }
    const a=e.target.closest('a[href]');
    if(!a||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||a.getAttribute('href')==='#'||a.target==='_blank')return;
    e.preventDefault();leave(a.href);
  },true);
  window.addEventListener('message',e=>{
    if(embedded&&e.source===window.parent&&e.data?.type==='package-editor-close')leave(listUrl);
  });
  document.addEventListener('keydown',e=>{
    if(embedded&&e.key==='Escape'&&!document.querySelector('.overlay')){e.preventDefault();leave(listUrl);}
  });
  window.addEventListener('beforeunload',e=>{if(!leaving&&dirty()){e.preventDefault();e.returnValue='';}});
  draw();
})();
