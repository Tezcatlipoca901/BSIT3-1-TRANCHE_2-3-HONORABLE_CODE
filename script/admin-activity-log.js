(function(){
  'use strict';
WP.boot('activity').then(ok=>{if(ok)WP.loadLog().then(start,e=>WP.toastError('Could not load the Activity Log: '+e.message));});
function start(){
  const {$,icon,esc}=WP;
  if(WP.session()?.user!=='director'){
    $('#activityCard').hidden=true;$('#activityDenied').hidden=false;return;
  }
  const categories=[['all','All'],['booking','Bookings'],['package','Packages'],['passenger','Passengers'],
    ['inquiry','Questions'],['team','Team and settings'],['signin','Sign-ins'],['system','System']];
  const S={tab:'all',q:'',admin:'all',range:'all',page:1,expanded:new Set(),collapsed:new Set()};
  const size=20;
  const dayKey=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
  const today=dayKey(Date.now()), yesterday=(()=>{const d=new Date();d.setDate(d.getDate()-1);return dayKey(d);})();
  const dateText=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  const timeText=t=>new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false});
  const groupName=t=>dayKey(t)===today?'Today':dayKey(t)===yesterday?'Yesterday':
    new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  const cap=s=>String(s||'').replace(/^./,c=>c.toUpperCase());
  function normalize(l,index){
    const title=String(l.title||''), raw=String(l.action||title), lower=raw.toLowerCase();
    let type=l.type||'system';
    if(/expired|slots released|sold out/i.test(raw)&&(!l.actor||l.actor==='System'||/expired/i.test(raw)))type='system';
    if(!categories.some(c=>c[0]===type))type=type==='settings'||type==='team'?'team':'system';
    const invoice=(title+' '+(l.detail||'')).match(/INV-\d+/i)?.[0]?.toUpperCase();
    let action=raw;
    if(l.type==='booking'&&!l.action&&invoice){
      action=/confirmed/i.test(raw)?'Confirmed booking':/cancelled/i.test(raw)?'Cancelled booking':/expired/i.test(raw)?'Booking expired':cap(raw);
    }else if(l.action&&l.type==='booking'&&!/booking/i.test(raw)){
      action=lower==='confirmed'?'Confirmed booking':lower==='cancelled'?'Cancelled booking':lower==='expired'?'Booking expired':raw;
    }
    if(l.type==='package'&&!l.action){
      action=/updated|edited/i.test(raw)?'Edited package':/created|draft/i.test(raw)?'Created package as draft':
        /published/i.test(raw)?'Published package':/archived/i.test(raw)?'Archived package':
        /restored/i.test(raw)?'Restored package':/deleted/i.test(raw)?'Deleted package':raw;
    }
    if(l.type==='passenger'&&!l.action)action=/removed/i.test(raw)?'Removed passenger':/updated/i.test(raw)?'Edited passenger':raw;
    const actor=l.actor||(l.detail==='System'||type==='system'?'System':'Admin');
    const role=l.role??(actor==='System'||actor==='Unknown user'?'':'Admin');
    const targetType=l.targetType||(l.type==='booking'?'booking':l.type==='package'?'package':l.type==='passenger'?'passenger':'none');
    let targetId=l.targetId||(targetType==='booking'?invoice:'');
    let target=targetType==='booking'?(targetId||title):title;
    if(targetType==='package'&&targetId&&!l.missing){
      const current=WP.pkgById(targetId);if(current)target=current.title||current.nation;
    }
    if(!l.action&&l.type==='package'){
      const match=WP.packages().find(p=>p.title===title||p.title===String(l.detail||'').split(' · ')[0]);
      if(match){targetId=match.id;target=match.title;}
      else if(/package (updated|created|published|deleted|archived|restored|draft)/i.test(title))target=String(l.detail||'').split(' · ')[0]||title;
    }
    if(l.type==='passenger'&&!l.action){targetId=String(l.detail||'').match(/INV-\d+/i)?.[0]||'';target=String(l.detail||'').split(' · ')[0]||title;}
    if(targetType==='none')target='None';
    let detail=String(l.detail||'');
    if(/confirmed booking/i.test(action))detail='Invoice marked paid';
    else if(detail==='System')detail='Booking '+lower;
    else if(!l.action&&type==='package'&&target!==title)detail=String(l.detail||'').split(' · ').slice(1).join(' · ')||action;
    const tone=/failed|cancelled|removed|deleted|deactivated/i.test(action)?'red':
      /sign-in|signed in|signed out/i.test(action)?'blue':/confirmed|verified|published|active|restored/i.test(action)?'green':
      /edited|updated|added|changed/i.test(action)?'yellow':'neutral';
    return {...l,index,type,action,actor,role,targetType,targetId,target,detail,tone};
  }
  function targetLink(l){
    if(l.missing)return '';
    if(l.targetType==='booking'&&l.targetId&&WP.bookingById(l.targetId))return 'admin-bookings.html?review='+encodeURIComponent(l.targetId);
    if(l.targetType==='package'){
      const p=l.targetId?WP.pkgById(l.targetId):WP.packages().find(p=>p.title===l.target);
      if(p)return 'admin-packages.html?edit='+encodeURIComponent(p.id);
    }
    if(l.targetType==='passenger'){
      const p=WP.passengers().find(p=>p.id===l.targetId||p.name===l.target);
      if(p)return 'admin-passengers.html?p='+encodeURIComponent(p.id);
    }
    if(l.targetType==='inquiry'&&l.targetId&&WP.inquiries().some(i=>String(i.id)===l.targetId))return 'admin-inquiries.html?i='+encodeURIComponent(l.targetId);
    return '';
  }
  function entries(){return WP.log().map(normalize).sort((a,b)=>b.t-a.t||a.index-b.index);}
  function filters(){
    $('#activityTabs').innerHTML=categories.map(([id,name])=>'<button class="admin-filter-tab'+(S.tab===id?' active':'')+'" data-tab="'+id+'" aria-pressed="'+(S.tab===id)+'">'+esc(name)+'</button>').join('');
    const admins=[...new Set(entries().map(l=>l.actor).concat(['System']))].sort();
    $('#activityAdmin').innerHTML='<option value="all">All admins</option>'+admins.map(a=>'<option value="'+esc(a)+'"'+(S.admin===a?' selected':'')+'>'+esc(a)+'</option>').join('');
  }
  function matches(l){
    if(S.tab!=='all'&&l.type!==S.tab)return false;
    if(S.admin!=='all'&&l.actor!==S.admin)return false;
    const q=S.q.trim().toLowerCase();
    if(q&&![l.target,l.action,l.detail].join(' ').toLowerCase().includes(q))return false;
    const key=dayKey(l.t);
    if(S.range==='today'&&key!==today)return false;
    if(S.range==='week'||S.range==='month'){
      const d=new Date();d.setDate(d.getDate()-(S.range==='week'?6:29));if(key<dayKey(d)||key>today)return false;
    }
    if(S.range==='custom'){
      const from=$('#activityFrom').value,to=$('#activityTo').value;
      if((from&&key<from)||(to&&key>to))return false;
    }
    return true;
  }
  function details(l){
    const changes=Array.isArray(l.changes)&&l.changes.length?l.changes:[{field:'Change',before:'—',after:l.detail||l.action}];
    return '<div class="activity-detail-grid"><div><span>Before</span>'+changes.map(c=>'<p>'+esc(c.field)+'<b>'+esc(c.before??'—')+'</b></p>').join('')+
      '</div><div><span>After</span>'+changes.map(c=>'<p>'+esc(c.field)+'<b>'+esc(c.after??'—')+'</b></p>').join('')+'</div></div>'+
      (l.step?'<p class="activity-detail-note">'+esc(l.step)+'</p>':'');
  }
  function render(){
    const all=entries(), list=all.filter(matches), pages=Math.max(1,Math.ceil(list.length/size));
    S.page=Math.min(S.page,pages);
    const start=(S.page-1)*size, rows=list.slice(start,start+size);
    $('.activity-table thead').hidden=list.length===0;
    $('#activityCount').textContent=list.length+' entr'+(list.length===1?'y':'ies');
    $('#activityPage').textContent=list.length?(start+1)+' to '+(start+rows.length)+' of '+list.length:'0 entries';
    $('#activityPrev').disabled=S.page===1;$('#activityNext').disabled=S.page===pages;
    $('#activityRetention').textContent='Saved in the database: every admin action and sign-in, with the time and who did it. Shows the latest 2,000 entries.';
    let last='';
    $('#activityRows').innerHTML=rows.map(l=>{
      const key=dayKey(l.t), open=S.expanded.has(l.index), href=targetLink(l);
      const collapsed=S.collapsed.has(key);
      const group=key!==last?'<tr class="activity-day"><th colspan="6"><button class="activity-day-toggle" data-day="'+key+'" aria-expanded="'+!collapsed+'">'+
        icon('down')+'<span>'+esc(groupName(l.t))+'</span></button></th></tr>':'';last=key;
      if(collapsed)return group;
      const target=l.target==='None'?'<span class="activity-muted">None</span>':href?
        '<a href="'+esc(href)+'">'+esc(l.target)+'</a>':'<span class="activity-muted">'+esc(l.target)+'</span><small class="activity-muted">No longer exists</small>';
      return group+'<tr class="activity-entry" data-row="'+l.index+'">'+
        '<td><time title="'+esc(dateText(l.t)+' '+timeText(l.t))+'" datetime="'+new Date(l.t).toISOString()+'">'+timeText(l.t)+'</time></td>'+
        '<td>'+esc(l.actor)+(l.role?'<small>'+esc(l.role)+'</small>':'')+'</td>'+
        '<td><span class="activity-chip '+l.tone+'">'+esc(l.action)+'</span></td><td>'+target+'</td>'+
        '<td>'+esc(l.detail||'—')+'</td><td><button class="activity-expand" data-expand="'+l.index+'" aria-label="'+(open?'Collapse':'Expand')+' change" aria-expanded="'+open+'">'+
        icon('down')+'</button></td></tr>'+
        (open?'<tr class="activity-expanded"><td colspan="6">'+details(l)+'</td></tr>':'');
    }).join('')||'<tr><td colspan="6" class="activity-empty">'+(all.length?'No entries match your filters':'No activity yet')+'</td></tr>';
  }
  function reset(){S.page=1;S.expanded.clear();S.collapsed.clear();render();}
  function expand(i){if(S.expanded.has(i))S.expanded.delete(i);else S.expanded.add(i);render();}
  $('#activitySearchIcon').innerHTML=icon('search');
  $('#activityPrev').innerHTML=icon('left');$('#activityNext').innerHTML=icon('right');
  $('#activityTabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(!b)return;S.tab=b.dataset.tab;filters();reset();};
  $('#activitySearch').oninput=e=>{S.q=e.target.value;reset();};
  $('#activityAdmin').onchange=e=>{S.admin=e.target.value;reset();};
  $('#activityRange').onchange=e=>{S.range=e.target.value;$('#activityCustom').hidden=S.range!=='custom';reset();};
  $('#activityFrom').onchange=reset;$('#activityTo').onchange=reset;
  $('#activityPrev').onclick=()=>{S.page--;S.expanded.clear();render();};
  $('#activityNext').onclick=()=>{S.page++;S.expanded.clear();render();};
  $('#activityRows').onclick=e=>{
    const day=e.target.closest('[data-day]');
    if(day){
      const key=day.dataset.day;
      if(S.collapsed.has(key))S.collapsed.delete(key);else S.collapsed.add(key);
      render();$('#activityRows [data-day="'+key+'"]')?.focus();return;
    }
    if(e.target.closest('a'))return;
    const row=e.target.closest('[data-row]');if(row)expand(+row.dataset.row);
  };
  filters();render();
}
})();
