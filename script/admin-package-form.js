(function(){
  'use strict';
WP.boot('packages').then(ok=>{if(ok)start();});
function start(){
  const {$,$$,esc,icon,peso}=WP;
  const id=new URLSearchParams(location.search).get('id');
  const embedded=new URLSearchParams(location.search).get('embed')==='1'&&window.parent!==window;
  const existing=id?WP.pkgById(id):null;
  const listUrl='admin-packages.html';
  if(id&&!existing){location.replace(listUrl);return;}
  // Price and Departures comes right after Basics: the number of days it sets is what the Itinerary step needs.
  const names=['Basics','Price and Departures','Itinerary','Places to Explore','Local Delicacies','Gallery','Review and Publish'];
  const BASICS=0, PRICE=1, ITINERARY=2, PLACES=3, DELICACIES=4, GALLERY=5, REVIEW=6;   // step numbers
  const GALLERY_MAX=6;                  // same limit as api/admin.php
  const inclusions=['Regional transport','Stays','Selected meals','Attraction passes'];
  const clone=x=>JSON.parse(JSON.stringify(x));
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const addDays=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const blankPhoto=()=>({src:'',alt:'',name:''});
  const day=()=>({title:'',description:'',hotel:'',noOvernight:false});
  const item=()=>({name:'',description:'',photo:blankPhoto(),card_back:blankPhoto()});
  const places={Mondstadt:1,Liyue:1,Inazuma:1,Sumeru:1,Natlan:1,Fontaine:1,Snezhnaya:1};
  // Turn a package from the database into the editor's shape. "What is included" has no column in the ERD,
  // so it always shows the four inclusions every expedition has and is not saved.
  function fromDb(p){
    const photo=(path,alt)=>({src:WP.assetSrc(path),alt:path?alt:'',name:path?path.split('/').pop():''});
    const item=x=>({id:x.id,x:x.x,y:x.y,name:x.name,description:x.description||'',photo:photo(x.image,x.name),card_back:photo(x.card_back||'',x.name+' (description card)')});
    const days=p.itinerary||[], h=p.hotel||{};
    return {header:photo(p.header,"Header"),footer:photo(p.footer,"Footer"),map:photo(p.map,"Destination map"),description:p.description||'',cover:photo(p.cover,'Cover image of '+p.nation),
      included:inclusions.slice(),hotel:{name:h.name||days.map(d=>d.hotel).find(Boolean)||'',photo:photo(h.image,h.name||'Hotel photo'),caption:h.caption||''},
      itinerary:days.map((d,i)=>({title:d.title,description:d.description,hotel:d.hotel||'',noOvernight:!d.hotel&&i===days.length-1})),
      places:(p.places||[]).map(item),delicacies:(p.delicacies||[]).map(item),
      gallery:(p.gallery||[]).map(g=>({id:g.id,caption:g.caption||'',photo:photo(g.image,g.caption||'Gallery photo')}))};
  }
  const empty={nation:'',title:'',subtitle:'',description:'',cover:blankPhoto(),header:blankPhoto(),footer:blankPhoto(),included:[],
    map:blankPhoto(),hotel:{name:'',photo:blankPhoto(),caption:''},itinerary:[],places:[],delicacies:[],gallery:[],
    days:'',nights:'',price:'',seats:'',departures:[],catalogStatus:'draft',archived:false};
  const data=existing?Object.assign(clone(empty),clone(existing),fromDb(existing)):clone(empty);
  if(existing){
    if(!data.subtitle)data.subtitle=existing.title||'';
    if(existing.imageData&&!existing.cover)data.cover={src:existing.imageData,alt:existing.nation+' cover image',name:existing.imageName||'Cover image'};
    if(existing.imageRemoved&&!existing.cover)data.cover=blankPhoto();
    data.catalogStatus=existing.catalogStatus||'active';
    // A departure with any booking (even a cancelled one) keeps its date: the bookings point at it.
    data.departures=(existing.departures||[]).map(d=>({id:d.id,start:d.start,end:d.end,seats:d.seats,booked:d.booked,
      locked:(d.bookings||0)>0,bookingCount:d.bookings||0,original:d.start,originalSeats:d.seats}));
    const last=existing.departures?.[existing.departures.length-1];
    data.seats=last?last.seats:10;
  }
  const hasBookings=!!existing?.bookingCount;
  // An old cached admin-shared.js does not load the gallery: then the editor must not save it, or it would
  // save an empty gallery over the real one. New packages always start with an empty gallery.
  const galleryLoaded=!existing||Array.isArray(existing.gallery);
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
    if(s===BASICS){
      if(!textOk(data.nation)||!textOk(data.subtitle))e.push('Add a nation and subtitle.');
      if(!textOk(data.description))e.push('Add a short description.');
      if(!photoOk(data.cover))e.push('Add a cover image and its description.');
      if(data.hotel.photo.src&&!textOk(data.hotel.photo.alt))e.push('Add a description for the hotel photo.');
      if(data.included.includes('Stays')&&(!textOk(data.hotel.name)||!photoOk(data.hotel.photo)||!textOk(data.hotel.caption)))e.push('Complete the hotel name, photo, image description and caption.');
    }
    if(s===ITINERARY){
      if(data.itinerary.length!==+data.days||!+data.days)e.push('Itinerary: '+data.itinerary.length+' of '+(data.days||'the required')+' days.');
      if(data.itinerary.some((d,i)=>!textOk(d.title)||!textOk(d.description)||d.description.length>1000||(!d.noOvernight&&!textOk(d.hotel))||(d.noOvernight&&i!==data.itinerary.length-1)))e.push('Complete each day’s title, description and overnight stay.');
    }
    if(s===PLACES||s===DELICACIES){
      const a=s===PLACES?data.places:data.delicacies, label=s===PLACES?'places':'delicacies';
      if(s===PLACES&&!data.map.src)e.push('Upload a destination map.');
      if(a.length<(s===PLACES?1:3)||a.length>4)e.push(s===PLACES?'Place 1 to 4 waypoints.':'Add 3 to 4 delicacies.');
      if(a.some(x=>!textOk(x.name)||(s===PLACES&&!textOk(x.description))||(x.description||'').length>300||!photoOk(x.photo)))
        e.push(s===PLACES?'Complete each item’s name, description, photo and image description.':'Complete each item’s name, photo and image description.');
    }
    if(s===GALLERY){
      if(data.gallery.length>GALLERY_MAX)e.push('A gallery can have up to '+GALLERY_MAX+' photos.');
      if(data.gallery.some(g=>!g.photo.src))e.push('Every gallery photo needs an image (or remove it).');
      if(data.gallery.some(g=>(g.caption||'').length>150))e.push('Gallery captions can be up to 150 characters.');
    }
    if(s===PRICE){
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
    if(d.start<=today()&&!d.locked&&d.start!==d.original)return 'Choose a date after today.';   // the server refuses new past dates
    if(data.departures.some((x,j)=>j!==i&&x.start===d.start))return 'Already added. Choose a different date.';
    return '';
  }
  const allComplete=()=>names.slice(0,REVIEW).every((n,s)=>!problems(s).length);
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
    const banner=path==='header'||path==='footer';
    if(banner||path==='cover'||path==='hotel.photo'||((path.startsWith('places.')||path.startsWith('delicacies.'))&&(path.endsWith('.photo')||path.endsWith('.card_back')))){
      return '<div class="wizard-section"><h3>'+esc(label)+'</h3><div class="wizard-cover-picture">'+
        (p.src?'<img alt="" src="'+esc(p.src)+'">':icon('box'))+
        '<div class="wizard-cover-actions">'+
        button(icon('edit'),'photo','data-photo="'+esc(path)+'" aria-label="'+(p.src?'Replace ':'Upload ')+esc(label)+'" title="'+(p.src?'Replace image':'Upload image')+'"')+
        (p.src?button(icon('trash'),'remove-photo','data-photo="'+esc(path)+'" aria-label="Remove '+esc(label)+'" title="Remove image"'):'')+
        '</div></div><input type="file" accept="image/png,image/jpeg" hidden data-upload="'+esc(path)+'">'+
        '<p class="wizard-hint">'+esc(p.name||'No image selected')+' · JPG or PNG, up to 5 MB.</p>'+
        (banner?'':field('Short image description for screen readers',path+'.alt',{max:160}))+'</div>';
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
    return '<h2>Basics</h2><p class="wizard-hint">"What is included" is not saved to the database yet (the ERD has no column for it). The hotel here is the "base for the expedition" box on the nation page; overnight stays are set per day in the itinerary.</p><div class="wizard-basics-columns"><div class="wizard-basics-fields"><div class="wizard-field"><label>Nation<input class="select" data-path="nation" list="nation-options" maxlength="30" value="'+esc(data.nation)+'" placeholder="Enter a unique nation"><datalist id="nation-options">'+
      nations.map(n=>'<option value="'+esc(n)+'"></option>').join('')+'</datalist></label></div>'+
      field('Subtitle','subtitle')+field('Description','description',{area:true,max:500})+'</div>'+
      '<div class="wizard-basics-cover">'+photoField('Cover image','cover')+'</div></div>'+
      '<div class="wizard-basics-columns">'+photoField('Header image (optional)','header')+photoField('Footer image (optional)','footer')+'</div>'+
      '<div class="wizard-section"><h3>What is included</h3><div class="wizard-checks">'+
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
        field('Description','itinerary.'+i+'.description',{area:true,max:1000})+
        (i===data.itinerary.length-1?check('No overnight stay','itinerary.'+i+'.noOvernight'):'')+
        (!d.noOvernight?field('Overnight stay (hotel name)','itinerary.'+i+'.hotel'):'')+'</article>').join('')+
      button(icon('plus')+' Add day','add','data-kind="itinerary"');
  }
  let editor, resizeMap, view;
  function mapField(){
    return '<div class="map-tools">'+button(data.map.src?'Replace map':'Upload map','photo','data-photo="map"')+
      '<input hidden type="file" data-upload="map" accept="image/jpeg,image/png,image/webp">'+
      (data.map.src?button('Reset view','reset-map',''):'')+'</div>'+
      '<p class="wizard-hint">JPG, PNG or WebP up to 5 MB. Click the map to add a place. Drag numbered pins to move them.</p>'+
      (data.map.src?'<div id="destinationMap" class="destination-map" aria-label="Destination map"></div>':'');
  }
  function mountMap(){
    const el=$('#destinationMap');
    if(!el)return;
    const img=new Image();
    img.onerror=()=>{el.textContent='Map unavailable. Please replace the image.';};
    img.onload=()=>{
      if(!el.isConnected)return;
      const w=img.naturalWidth,h=img.naturalHeight,bounds=L.latLngBounds([0,0],[h,w]);
      const map=editor=L.map(el,{crs:L.CRS.Simple,minZoom:-10,zoomSnap:0,attributionControl:false});
      L.imageOverlay(img,bounds).addTo(map);
      map.fitBounds(bounds);
      map.on('resetview',()=>map.fitBounds(bounds));
      const min=map.getZoom();
      map.setMinZoom(min).setMaxZoom(min+5).setMaxBounds(bounds.pad(.4));
      if(view)map.setView(view.center,view.zoom,{animate:false});
      resizeMap=new ResizeObserver(()=>map.invalidateSize());
      resizeMap.observe(el);
      const pct=n=>Math.max(0,Math.min(100,Math.round(n*10000)/100));
      const position=ll=>({x:pct(ll.lng/w),y:pct(1-ll.lat/h)});
      const point=p=>[h*(1-p.y/100),w*p.x/100];
      data.places.forEach((p,i)=>{
        const icon=L.divIcon({className:'map-number',html:String(i+1),iconSize:[30,30]});
        const pin=L.marker(point(p),{icon,draggable:true,title:'Place '+(i+1)}).addTo(map);
        pin.on('dragend',()=>{
          Object.assign(p,position(pin.getLatLng()));
          pin.setLatLng(point(p));
          drawNav();
        });
      });
      map.on('click',e=>{
        if(!bounds.contains(e.latlng))return;
        if(data.places.length>=4){notice('Four places already added. Drag a pin or remove a place.');return;}
        data.places.push({...item(),...position(e.latlng)});
        draw(false);
      });
    };
    img.src=data.map.src;
  }
  function collection(kind){
    const place=kind==='places', title=place?'Places to Explore':'Local Delicacies', singular=place?'place':'delicacy', a=data[kind];
    return '<h2>'+title+'</h2><p class="wizard-hint">'+a.length+' of 4</p>'+
      (place?mapField():'')+
      a.map((x,i)=>'<article class="wizard-card"><div class="wizard-card-head"><h3>'+(place?'Place ':'Delicacy ')+(i+1)+'</h3>'+
        reorderButtons(kind,i,a.length)+'</div>'+
        '<div class="wizard-basics-columns"><div class="wizard-basics-fields">'+
          field('Name',kind+'.'+i+'.name')+field('Description',kind+'.'+i+'.description',{area:true,max:300})+
          '</div><div class="wizard-basics-cover">'+photoField('Photo',kind+'.'+i+'.photo')+
          (place?'':photoField('Card Back (flip side)',kind+'.'+i+'.card_back'))+'</div></div></article>').join('')+
      (place?'':button(icon('plus')+' Add '+singular,'add','data-kind="'+kind+'"'+(a.length>=4?' disabled':'')));
  }
  let repeatOpen=false, repeat={start:'',frequency:'week',weekday:'',count:'4'};
  // Gallery: the photo carousel on the nation page, left to right. Optional; the caption is also the alt text.
  function gallery(){
    const a=data.gallery;
    if(!galleryLoaded)return '<h2>Gallery</h2><p class="wizard-banner">The gallery did not load because this page is using an old copy of its scripts. '+
      'Press Ctrl+F5 to reload it. Saving now keeps the gallery as it is.</p>';
    return '<h2>Gallery</h2><p class="wizard-hint">The photo carousel on the nation page, shown left to right. '+a.length+' of '+GALLERY_MAX+
      ' photos · JPG or PNG, up to 5 MB each. You can pick several photos at once.</p>'+
      (a.length?'<div class="wizard-gallery">'+a.map((g,i)=>'<article class="wizard-card wizard-gallery-card"><div class="wizard-card-head"><h3>Photo '+(i+1)+'</h3>'+
        reorderButtons('gallery',i,a.length)+'</div><div class="wizard-cover-picture">'+
        (g.photo.src?'<img alt="" src="'+esc(g.photo.src)+'">':icon('box'))+'<div class="wizard-cover-actions">'+
        button(icon('edit'),'photo','data-photo="gallery.'+i+'.photo" aria-label="Replace photo '+(i+1)+'" title="Replace image"')+'</div></div>'+
        '<input type="file" accept="image/png,image/jpeg" hidden data-upload="gallery.'+i+'.photo">'+
        field('Caption (also read by screen readers)','gallery.'+i+'.caption',{max:150})+'</article>').join('')+'</div>':
        '<p class="wizard-banner">No photos yet. The gallery on the nation page stays empty until you add some.</p>')+
      // Full gallery: say why "Add photos" is turned off (or how many to remove, if an older save has more).
      (a.length>GALLERY_MAX?'<p class="wizard-banner" role="status">This gallery has '+a.length+' photos, but a package can have only '+GALLERY_MAX+
        '. Remove '+(a.length-GALLERY_MAX)+' photo'+(a.length-GALLERY_MAX===1?'':'s')+' before saving.</p>':
       a.length===GALLERY_MAX?'<p class="wizard-banner" role="status">You can’t add any more photos. A gallery can have up to '+GALLERY_MAX+
        ' photos. Remove a photo first if you want to add a different one.</p>':'')+
      button(icon('plus')+' Add photos','add','data-kind="gallery"'+(a.length>=GALLERY_MAX?' disabled title="The gallery is full ('+GALLERY_MAX+' photos)"':''))+
      '<input type="file" accept="image/png,image/jpeg" multiple hidden data-gallery-add>';
  }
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
    return '<h2>Review and Publish</h2><div class="wizard-checklist">'+names.slice(0,REVIEW).map((n,s)=>{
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
      '</select></label></div>')+'<p class="wizard-hint">Sold out is calculated automatically from departure seats. The database stores only shown or hidden, so Draft and Inactive are both saved as hidden.</p></div>'+
      (existing?'<div class="wizard-section"><h3>Archive or Delete</h3><div class="wizard-actions">'+
        button(existing.catalogStatus==='active'?'Make inactive':'Make active','archive')+
        button('Delete package','delete',hasBookings?'disabled':'','danger')+'</div>'+
        '<p class="wizard-hint">'+(hasBookings?'Delete is not available because this package has bookings. Make it inactive to hide it and keep every record.':'Deleting permanently removes this package.')+'</p></div>':'');
  }
  function drawNav(){
    const title=$('#wizardTitle'), st=$('#wizardStatus');
    title.textContent=existing?'Edit package: '+(data.subtitle||data.nation||existing.title):'New package';
    st.textContent=statusLabel();st.className='pill '+status();
    const before=JSON.parse(initial), n=Object.keys(data).filter(k=>JSON.stringify(data[k])!==JSON.stringify(before[k])).length;
    $('#changes').textContent=n?n+' unsaved change'+(n===1?'':'s'):'';
    $('#steps').innerHTML=names.map((n,i)=>{
      const bad=attempted.has(i)&&i<REVIEW&&problems(i).length, complete=i<REVIEW&&!problems(i).length;
      return '<button class="wizard-step'+(step===i?' current':'')+'" data-step="'+i+'"'+(step===i?' aria-current="step"':'')+'>'+
        '<span class="step-number">'+(i+1)+'</span><span>'+esc(n)+'</span><span class="step-mark'+(bad?' error':'')+'">'+
        (bad?'✕':step===i?'●':complete?'✓':'')+'</span></button>';
    }).join('');
    $('#save').textContent=existing?'Save changes':'Save draft';
    $('#save').style.display=step===REVIEW?'none':'';
    $('#next').textContent=step===REVIEW?(existing?'Save changes':'Publish'):'Next: '+names[step+1];
  }
  function draw(reset=true){
    const content=$('#stepContent'), scroll=content.scrollTop;
    if(editor){
      view={center:editor.getCenter(),zoom:editor.getZoom()};
      resizeMap.disconnect();
      editor.remove();
      editor=null;
    }
    content.innerHTML=[basics,priceStep,itinerary,()=>collection('places'),()=>collection('delicacies'),gallery,review][step]();
    if(step===PLACES)mountMap();
    content.scrollTop=reset?0:scroll;drawNav();
  }
  function go(i){
    if(i<0||i>REVIEW)return;
    attempted.add(step);
    if(i===REVIEW)for(let n=0;n<REVIEW;n++)attempted.add(n);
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
  let saving=false;
  const imagePath=x=>{const s=x?.photo?.src||'';return s.startsWith('../')?s.slice(3):s;};
  const packItem=x=>({id:x.id||0,name:(x.name||'').trim(),description:(x.description||'').trim(),image:imagePath(x)});
  function persist(mode){
    if(saving)return;
    if(pendingImages){notice('Please wait for the images to finish loading.');return;}
    if(!textOk(data.nation)||!textOk(data.subtitle)){attempted.add(BASICS);go(BASICS);notice('Enter a nation and subtitle first.');return;}
    const full=mode==='publish'||(mode==='edit'&&status()!=='draft'&&status()!=='archived');
    if(full&&!allComplete()){
      for(let i=0;i<REVIEW;i++)attempted.add(i);
      go(REVIEW);notice('Complete the marked steps before saving.');return;
    }
    if(mode==='publish'&&data.catalogStatus==='draft')data.catalogStatus='active';
    if(mode==='draft')data.catalogStatus='draft';
    const before=JSON.parse(initial);
    const title=data.nation.trim()+' - '+data.subtitle.trim();
    const payload={package_id:existing?existing.pid:0,nation:data.nation.trim(),subtitle:data.subtitle.trim(),description:(data.description||'').trim(),
      days:+data.days||0,nights:+data.nights||0,price:+data.price||0,
      // The database stores only shown/hidden: Draft and Inactive are both saved as hidden.
      active:data.catalogStatus==='active'&&!data.archived,
      departures:data.departures.filter(d=>validDate(d.start)).map(d=>({id:d.id||0,start:d.start,seats:+d.seats||0})),
      itinerary:data.itinerary.map(d=>({title:(d.title||'').trim(),description:(d.description||'').trim(),hotel:d.noOvernight?'':(d.hotel||'').trim()})),
      map:imagePath({photo:data.map}),places:data.places.map(p=>({...packItem(p),x:p.x,y:p.y})),delicacies:data.delicacies.map(d=>({...packItem(d),card_back:imagePath({photo:d.card_back})})),
      cover:imagePath({photo:data.cover}),header:imagePath({photo:data.header}),footer:imagePath({photo:data.footer}),
      hotel:{name:(data.hotel.name||'').trim(),caption:(data.hotel.caption||'').trim(),image:imagePath({photo:data.hotel.photo})}};
    if(galleryLoaded)payload.gallery=data.gallery.filter(g=>g.photo.src).map(g=>({id:g.id||0,image:imagePath(g),caption:(g.caption||'').trim()}));
    // The server writes the Activity Log entry; this describes the change for the Before/After view.
    const changes=existing?['nation','subtitle','description','cover','header','footer','hotel','itinerary','map','places','delicacies','gallery','days','nights','price','departures','catalogStatus']
      .filter(k=>JSON.stringify(before[k])!==JSON.stringify(data[k])).map(k=>({field:k,before:typeof before[k]==='object'?'Previous':String(before[k]??'—'),after:typeof data[k]==='object'?'Updated':String(data[k]??'—')})):[];
    const priceChanged=existing&&+before.price!==+payload.price;
    payload.log={title,changes,detail:priceChanged?'Price '+WP.peso(before.price)+' to '+WP.peso(payload.price):
      existing?'Package details updated':mode==='draft'?'Draft saved':'Package published'};
    saving=true;$('#next').disabled=$('#save').disabled=true;
    WP.post('package_save',payload).then(()=>{
      returnToList(mode==='publish'?title+' is now live':mode==='draft'?'Draft saved':'Changes saved');
    },e=>{saving=false;$('#next').disabled=$('#save').disabled=false;notice(e.message);});
  }
  function archive(){
    if(!existing)return;
    const hidden=existing.catalogStatus!=='active';
    confirmModal({title:hidden?'Show package again?':'Make package inactive?',
      body:'<p>'+(hidden?'Customers will see this package in the catalog again.':'This hides the package from customers and keeps every booking record.')+'</p>',
      actions:[{label:'Keep package'},{label:hidden?'Make active':'Make inactive',cls:'primary',onClick:()=>{
        WP.post('package_status',{package_id:existing.pid,active:hidden,log:{title:existing.title,
            changes:[{field:'Status',before:hidden?'Inactive':'Active',after:hidden?'Active':'Inactive'}]}}).then(()=>{
          returnToList(hidden?'Package is active':'Package made inactive');
        },e=>notice(e.message));
      }}]});
  }
  function removePackage(){
    if(!existing||hasBookings)return;
    confirmModal({title:'Delete this package permanently?',body:'<p>This cannot be undone.</p>',actions:[
      {label:'Keep package'},{label:'Delete package',cls:'danger-solid',onClick:()=>{
        WP.post('package_delete',{package_id:existing.pid,log:{title:existing.title,changes:[{field:'Package',before:existing.title,after:'Deleted'}]}}).then(()=>{
          returnToList('Package deleted');
        },e=>notice(e.message));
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
  // Reads a JPG/PNG and shrinks it to at most `max` pixels on its longest side.
  function readImage(file,max,preserveTransparency=false){
    return new Promise((resolve,reject)=>{
      if(!['image/jpeg','image/png'].includes(file.type)&&!(max===2560&&file.type==='image/webp')||file.size>5*1024*1024){reject(new Error(max===2560?'Choose a JPG, PNG or WebP up to 5 MB.':'Choose a JPG or PNG up to 5 MB.'));return;}
      const reader=new FileReader();
      reader.onload=()=>{
        const img=new Image();
        img.onload=()=>{
          const canvas=document.createElement('canvas'), scale=Math.min(1,max/Math.max(img.width,img.height));
          canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
          canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
          if(preserveTransparency&&file.type==='image/png')return resolve(canvas.toDataURL('image/png'));
          let result=canvas.toDataURL('image/jpeg',max===2560?.9:max>800?.8:.7);
          if(max===2560&&result.length>4*1024*1024)result=canvas.toDataURL('image/jpeg',.72);
          resolve(result);
        };
        img.onerror=()=>reject(new Error('Unable to read the image.'));img.src=reader.result;
      };
      reader.onerror=()=>reject(new Error('Unable to read the image.'));reader.readAsDataURL(file);
    });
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
      pendingImages++;
      if(path==='map'&&data.places.length&&!confirm('Replace the map? Pins keep their relative positions. Check them before saving.')){
        pendingImages--;t.value='';return;
      }
      readImage(file,path==='map'?2560:['header','footer'].includes(path)?1920:path.startsWith('gallery.')?1200:800,path.startsWith('delicacies.')).then(src=>{
        if(path==='map'){if(editor){resizeMap.disconnect();editor.remove();editor=null;}view=null;}
        const old=get(path);set(path,{src,alt:old.alt||'',name:file.name});
      },err=>notice(err.message)).finally(()=>{pendingImages--;draw(false);});
      return;
    }
    if(t.hasAttribute('data-gallery-add')){   // several photos at once, added in the order picked
      const room=GALLERY_MAX-data.gallery.length, files=[...t.files].slice(0,Math.max(0,room));
      if(t.files.length>room)notice('Only '+room+' more photo'+(room===1?' fits':'s fit')+' (up to '+GALLERY_MAX+').');
      if(!files.length)return;
      pendingImages++;
      Promise.allSettled(files.map(f=>readImage(f,1200))).then(results=>{
        let bad=0;
        results.forEach((r,i)=>{
          if(r.status==='fulfilled')data.gallery.push({id:0,caption:'',photo:{src:r.value,alt:'',name:files[i].name}});else bad++;
        });
        if(bad)notice(bad+' file'+(bad===1?' was':'s were')+' skipped: choose JPG or PNG images up to 5 MB.');
        pendingImages--;draw(false);
      });
      return;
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
    if(a==='reset-map'){if(editor)editor.fire('resetview');return;}
    if(a==='photo'){$('[data-upload="'+b.dataset.photo+'"]',content).click();return;}
    if(a==='remove-photo'){set(b.dataset.photo,blankPhoto());draw(false);return;}
    if(a==='add'&&kind==='gallery'){const input=$('[data-gallery-add]',content);input.value='';input.click();return;}
    if(a==='add'&&['itinerary','places','delicacies'].includes(kind)){
      if(kind!=='itinerary'&&data[kind].length>=4)return;
      data[kind].push(kind==='itinerary'?day():item());draw(false);return;
    }
    if(['up','down','remove'].includes(a)&&['itinerary','places','delicacies','gallery'].includes(kind)){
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
  $('#next').onclick=()=>step<REVIEW?go(step+1):persist(existing?'edit':'publish');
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
}
})();
