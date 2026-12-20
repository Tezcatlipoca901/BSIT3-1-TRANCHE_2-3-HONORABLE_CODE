(function(){
  'use strict';
  window.openPackageEditor=function(id,onSave,defaultDescription){
    const {$,icon,esc}=WP;
    const p=id?WP.pkgById(id):{nation:'',title:'',subtitle:'',days:5,nights:4,price:40000,seats:12,booked:0,archived:false,date:'2027-05-01'};
    const bookings=id?WP.bookings().filter(b=>b.pkg===id):[];
    const hasBookings=!!(bookings.length||p.booked);
    const originalDates=p.departures?.length?p.departures:[{start:p.date}];
    let rows=originalDates.map(d=>{
      const linked=bookings.filter(b=>b.departure===d.start);
      const booked=d.booked??linked.filter(b=>['pending','confirmed'].includes(b.status)).reduce((n,b)=>n+b.pax,0);
      return {start:d.start,seats:d.seats??p.seats,booked,locked:linked.length>0||booked>0,original:d.start};
    });
    let imageData=p.imageData||'', imageRemoved=!!p.imageRemoved;
    let imageName=p.imageName||(!imageRemoved&&p.nation?p.nation.toLowerCase()+'.png':'');
    let imagePending=false;
    const included=['Regional transport','Stays','Selected meals','Attraction passes'];
    const body='<div class="pk-editor">'+
      (hasBookings?'<p class="pk-editor-notice">This package has bookings. Departure dates with bookings are locked to preserve their records.</p>':'')+
      '<section><h3>Package Details</h3><div class="pk-editor-grid">'+
      '<div><label for="pe_nation">Nation</label><input class="input" id="pe_nation" value="'+esc(p.nation)+'"></div>'+
      '<div><label for="pe_title">Title</label><input class="input" id="pe_title" value="'+esc(p.title)+'"></div>'+
      '<div class="full"><label for="pe_subtitle">Subtitle</label><input class="input" id="pe_subtitle" value="'+esc(p.subtitle||'')+'"></div>'+
      '<div class="full"><label for="pe_description">Description</label><textarea class="input" id="pe_description" rows="3">'+esc(defaultDescription(p))+'</textarea></div></div>'+
      '<div class="pk-image-control"><span class="pk-image-preview">'+icon('box')+'</span><div class="pk-image-name"></div><button type="button" class="btn" data-pe="image">Replace Image</button><button type="button" class="btn" data-pe="remove-image">Remove</button><input type="file" id="pe_image" accept="image/png,image/jpeg" hidden></div>'+
      '<div class="pk-included"><span>What Is Included</span><div>'+included.map((x,i)=>'<label><input type="checkbox" id="pe_inc'+i+'"'+((p.included||[]).includes(x)?' checked':'')+'> '+x+'</label>').join('')+'</div></div></section>'+
      '<section><h3>Duration and Price</h3><div class="pk-editor-grid three">'+
      '<div><label for="pe_days">Days</label><input class="input" type="number" min="1" id="pe_days" value="'+p.days+'"></div>'+
      '<div><label for="pe_nights">Nights</label><input class="input" type="number" min="0" id="pe_nights" value="'+(p.nights??Math.max(0,p.days-1))+'"></div>'+
      '<div><label for="pe_price">Price per Pax (₱)</label><input class="input" type="number" min="0" id="pe_price" value="'+p.price+'"></div></div>'+
      '<p class="pk-editor-help">Nights fill in from days and can be changed. Price changes apply to new bookings only. Existing invoices stay as they are.</p></section>'+
      '<section><h3>Departures <small id="pe_count"></small></h3>'+
      '<div class="pk-repeat"><span>Repeat Helper</span><button type="button" class="btn" data-pe="repeat">Repeat Helper</button></div>'+
      '<div class="pk-repeat-fields" hidden><div><label for="pe_repeat_start">Start Date</label><input class="input" type="date" id="pe_repeat_start"></div><div><label for="pe_repeat_count">Weekly Departures</label><input class="input" type="number" min="1" max="52" value="4" id="pe_repeat_count"></div><button type="button" class="btn" data-pe="apply-repeat">Add Dates</button></div>'+
      '<div class="pk-default-seats"><label for="pe_seats">Default Seats for New Departures</label><input class="input" type="number" min="1" id="pe_seats" value="'+p.seats+'"></div>'+
      '<div class="pk-departure-head"><span>Departure Date</span><span>Seats</span><span>Booked</span><span>Status</span><span></span></div><div id="pe_rows"></div>'+
      '<button type="button" class="btn" data-pe="add">'+icon('plus')+' Add Departure</button><p class="pk-editor-error" id="pe_error" hidden></p></section>'+
      '<section><h3>Status</h3><label class="pk-active-label"><input type="checkbox" id="f_visible" role="switch"'+(p.archived?'':' checked')+'> Active <span class="pill active" id="pe_visibility"></span></label>'+
      '<p class="pk-editor-help">Sold out is shown when every departure has no seats left. Inactive hides the package from the catalog.</p></section>'+
      (id?'<section><h3>Archive or Delete</h3><div class="pk-editor-buttons"><button type="button" class="btn" data-pe="archive">Archive Package</button><button type="button" class="btn danger" data-pe="delete"'+(hasBookings?' disabled':'')+'>Delete Package</button></div><p class="pk-editor-help">'+(hasBookings?'Delete is unavailable because this package has bookings. Archive it to hide it and keep every record.':'Deleting removes this package from the catalog.')+'</p></section>':'')+
      '</div>';
    const editor=WP.modal({title:id?'Edit Package':'New Package',body,wide:true,actions:[
      {label:'Cancel'},
      {label:id?'Save Changes':'Create Package',cls:'primary',onClick:save}
    ]});
    editor.el.classList.add('pk-editor-overlay');
    const root=editor.el, q=s=>$(s,root), val=s=>q('#pe_'+s).value.trim();
    const error=msg=>{const e=q('#pe_error');e.textContent=msg;e.hidden=!msg;};
    const datePlus=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
    function drawRows(){
      q('#pe_count').textContent='· '+rows.length+' departures';
      q('#pe_rows').innerHTML=rows.map((r,i)=>{
        const status=r.booked>=r.seats?'Sold Out':!r.original?'New':'Open';
        return '<div class="pk-departure-row" data-row="'+i+'">'+
          '<input class="input" type="date" aria-label="Departure date" data-field="start" value="'+esc(r.start)+'"'+(r.locked?' disabled':'')+'>'+
          '<input class="input" type="number" min="'+Math.max(1,r.booked)+'" aria-label="Seats" data-field="seats" value="'+r.seats+'">'+
          '<span>'+r.booked+' / '+r.seats+'</span><span class="pk-row-status">'+status+'</span>'+
          '<button type="button" class="btn" data-pe="remove" aria-label="'+(r.locked?'Departure locked':'Remove departure')+'"'+(r.locked?' disabled':'')+'>'+(r.locked?'🔒':icon('trash'))+'</button>'+
          (r.locked?'<small>Date locked, '+r.booked+' booked. Seats cannot go below the booked count.</small>':'')+'</div>';
      }).join('');
    }
    function drawImage(){
      q('.pk-image-name').textContent=imageName||'No image selected';
      q('[data-pe="remove-image"]').disabled=!imageName&&!imageData;
      const preview=q('.pk-image-preview');
      const slug=p.nation.toLowerCase(), assetNames=['mondstadt','liyue','inazuma','sumeru','natlan','fontaine','snezhnaya'];
      const src=imageData||(!imageRemoved&&assetNames.includes(slug)?'../assets/'+slug+'.png':'');
      preview.innerHTML=src?'<img alt="" src="'+esc(src)+'">':icon('box');
    }
    function drawStatus(){
      const active=q('#f_visible').checked;
      q('#pe_visibility').textContent=active?'Shown in the Catalog':'Hidden from the Catalog';
      q('#pe_visibility').className='pill '+(active?'active':'archived');
    }
    function snapshot(){
      return [...['nation','title','subtitle','description','days','nights','price','seats'].map(val),
        ...included.map((_,i)=>q('#pe_inc'+i).checked),q('#f_visible').checked,JSON.stringify(rows),imageData,imageRemoved];
    }
    drawRows();drawImage();drawStatus();
    const initial=snapshot();
    const count=document.createElement('span');count.className='pk-change-count';
    q('.m-head .m-x').before(count);
    const heading=q('.m-head > div');
    if(id){
      const name=document.createElement('span');name.className='pk-editor-heading-name';name.textContent=p.nation;
      const status=document.createElement('span');status.className='pill '+WP.pkgStatus(p);status.textContent=WP.pkgStatus(p)==='sold-out'?'Sold Out':p.archived?'Archived':'Active';
      heading.append(name,status);
    }
    function changes(){
      const n=snapshot().reduce((n,v,i)=>n+(v!==initial[i]?1:0),0);
      count.textContent=n?n+' unsaved change'+(n===1?'':'s'):'';
    }
    root.addEventListener('input',e=>{
      const row=e.target.closest('[data-row]');
      if(row&&e.target.dataset.field){rows[+row.dataset.row][e.target.dataset.field]=e.target.dataset.field==='seats'?+e.target.value:e.target.value;}
      if(e.target.id==='pe_days')q('#pe_nights').value=Math.max(0,+e.target.value-1);
      changes();
    });
    root.addEventListener('change',e=>{
      if(e.target.id==='f_visible')drawStatus();
      if(e.target.closest('[data-row]'))drawRows();
      changes();
    });
    root.addEventListener('click',e=>{
      const b=e.target.closest('[data-pe]');if(!b)return;
      const action=b.dataset.pe;
      if(action==='image')q('#pe_image').click();
      if(action==='remove-image'){imageData='';imageName='';imageRemoved=true;drawImage();}
      if(action==='add'){rows.push({start:'',seats:Math.max(1,+val('seats')||1),booked:0,locked:false});drawRows();}
      if(action==='remove'){const i=+b.closest('[data-row]').dataset.row;if(!rows[i].locked)rows.splice(i,1);drawRows();}
      if(action==='repeat'){q('.pk-repeat-fields').hidden=!q('.pk-repeat-fields').hidden;if(!q('#pe_repeat_start').value)q('#pe_repeat_start').value=p.date||'';}
      if(action==='apply-repeat'){
        const start=val('repeat_start'), n=+val('repeat_count');
        if(!start||!Number.isInteger(n)||n<1||n>52){error('Choose a start date and 1 to 52 departures.');return;}
        for(let i=0;i<n;i++){const d=datePlus(start,i*7);if(!rows.some(r=>r.start===d))rows.push({start:d,seats:Math.max(1,+val('seats')||1),booked:0,locked:false});}
        q('.pk-repeat-fields').hidden=true;error('');drawRows();
      }
      if(action==='archive'){q('#f_visible').checked=false;drawStatus();}
      if(action==='delete'&&!hasBookings){
        WP.modal({title:'Delete Package?',sub:esc(p.nation),body:'<p>This removes the package from the catalog.</p>',actions:[
          {label:'Keep Package'},{label:'Delete Package',cls:'danger-solid',onClick:()=>{
            WP.state().pkgs=WP.packages().filter(x=>x.id!==id);WP.logAdd('package','Package deleted',p.title);WP.save();editor.close();onSave();WP.toast('Package deleted');
          }}
        ]});
      }
      changes();
    });
    q('#pe_image').addEventListener('change',e=>{
      const file=e.target.files[0];if(!file)return;
      if(!['image/png','image/jpeg'].includes(file.type)||file.size>5*1024*1024){error('Choose a JPG or PNG image up to 5 MB.');return;}
      imagePending=true;
      const reader=new FileReader();
      reader.onload=()=>{
        const img=new Image();
        img.onload=()=>{
          const canvas=document.createElement('canvas'), scale=Math.min(1,800/Math.max(img.width,img.height));
          canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
          canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
          imageData=canvas.toDataURL('image/jpeg',.75);imageName=file.name;imageRemoved=false;imagePending=false;drawImage();error('');changes();
        };
        img.onerror=()=>{imagePending=false;error('Unable to read this image.');};img.src=reader.result;
      };
      reader.onerror=()=>{imagePending=false;error('Unable to read this image.');};reader.readAsDataURL(file);
    });
    function save(){
      if(imagePending){error('Please wait for the image to finish loading.');return false;}
      const nation=val('nation'), title=val('title'), days=+val('days'), nights=+val('nights'), price=+val('price'), seats=+val('seats');
      if(!nation||!title||!Number.isInteger(days)||days<1||!Number.isInteger(nights)||nights<0||!Number.isFinite(price)||price<0||!Number.isInteger(seats)||seats<1){error('Complete the package details, duration, price and default seats.');return false;}
      if(!rows.length||rows.some(r=>!/^\d{4}-\d{2}-\d{2}$/.test(r.start)||!Number.isFinite(Date.parse(r.start))||!Number.isInteger(r.seats)||r.seats<Math.max(1,r.booked))){error('Enter valid dates and seats. Seats cannot be below the booked count.');return false;}
      if(new Set(rows.map(r=>r.start)).size!==rows.length){error('Already added. Choose a different date.');return false;}
      const departures=rows.slice().sort((a,b)=>a.start.localeCompare(b.start)).map(r=>({start:r.start,end:datePlus(r.start,days-1),seats:r.seats,booked:r.booked}));
      const data={nation,title,subtitle:val('subtitle'),description:val('description'),days,nights,price,seats,date:departures[0].start,departures,
        included:included.filter((_,i)=>q('#pe_inc'+i).checked),archived:!q('#f_visible').checked,imageData,imageName,imageRemoved};
      if(id)Object.assign(p,data);
      else WP.packages().push(Object.assign({id:'p'+Date.now().toString(36),booked:0},data));
      WP.logAdd('package',id?'Package updated':'Package created',title+' · '+nation);WP.save();onSave();WP.toast(id?'Package updated':'Package created');
    }
  };
})();
