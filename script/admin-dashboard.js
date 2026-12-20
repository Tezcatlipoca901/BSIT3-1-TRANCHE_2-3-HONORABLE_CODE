(function(){
WP.boot('dashboard').then(ok=>{if(ok)WP.loadLog().catch(()=>[]).then(start);});
function start(){
  const {$,icon,esc,peso}=WP;
  const admin=false, empty=false, busy=false;
  const pending=WP.pendingCount();
  let periodValue='month';
  const nations=WP.packages().map(p=>p.nation);
  // Period start/end (by booking date) for the Today / This Week / This Month / Last Month picker.
  function range(period){
    const now=new Date(), start=new Date(now);start.setHours(0,0,0,0);
    if(period==='week')start.setDate(start.getDate()-6);
    if(period==='month')start.setDate(1);
    if(period==='last')start.setMonth(start.getMonth()-1,1);
    const end=period==='last'?new Date(now.getFullYear(),now.getMonth(),1):new Date(8640000000000000);
    return [+start,+end];
  }
  function figures(period){
    const [from,to]=range(period), all=WP.bookings();
    const confirmed=all.filter(b=>b.status==='confirmed'&&b.createdAt>=from&&b.createdAt<to);
    return {confirmed:confirmed.length,revenue:peso(confirmed.reduce((n,b)=>n+b.total,0)),
      chart:nations.map(n=>confirmed.filter(b=>b.nation===n).length)};
  }
  const awaiting=peso(WP.bookings().filter(b=>b.status==='pending').reduce((n,b)=>n+b.total,0));
  // Each package's next departure, fewest seats left first.
  const capacity=()=>WP.packages().filter(p=>['active','sold-out'].includes(WP.pkgStatus(p)))
    .map(p=>[p,(p.departures||[]).find(d=>d.start>=WP.today())]).filter(([,d])=>d)
    .sort((a,b)=>(a[1].seats-a[1].booked)-(b[1].seats-b[1].booked)).slice(0,4)
    .map(([p,d])=>[esc(p.nation)+' · '+WP.fmtDate(d.start),d.booked,d.seats]);
  const stat=(ic,label,value,note,extra='',revenue=false,url='')=>`<article class="dashboard-stat overview-stat${revenue?' revenue':''}"><span class="dashboard-stat-icon">${icon(ic)}</span><div class="stat-text"><div class="dashboard-stat-label">${label}</div>${url?`<a class="stat-open" href="${url}" aria-label="Open ${label}">${icon('upright')}</a>`:''}<div class="dashboard-stat-number">${value}</div><p class="dashboard-note">${note}${extra?' · '+extra:''}</p></div></article>`;
  const head=(title,link='',url='')=>`<div class="dashboard-card-head"><h2>${title}</h2>${link?`<a class="dashboard-link" href="${url}" title="${link}" aria-label="${link}">${icon('upright')}</a>`:''}</div>`;
  const nothing=text=>`<div class="dashboard-empty">${icon('check')}<span>${text}</span></div>`;
  function stats(p){
    const activePackages=WP.packages().filter(x=>['active','sold-out'].includes(WP.pkgStatus(x)));
    const almost=activePackages.filter(x=>x.seats-x.booked>0&&x.seats-x.booked<=WP.bookingRules().almostFull).length;
    const urgent=WP.bookings().filter(b=>b.status==='pending'&&b.minutes<WP.bookingRules().redHours*60).length;
    $('#stats').style.gridTemplateColumns=admin?'repeat(3,minmax(0,1fr))':'';
    $('#stats').innerHTML=[
      stat('clock','Pending Now',pending,pending?urgent+' expire within '+WP.bookingRules().redHours+' hours':'No bookings waiting','',false,'admin-bookings.html'),
      stat('ticket','Confirmed',empty?0:p.confirmed,({today:'today',week:'this week',month:'this month',last:'last month'})[periodValue],'',false,'admin-bookings.html'),
      stat('box','Active Packages',empty?0:activePackages.length,empty?'No active packages':almost+' almost full','',false,'admin-packages.html'),
      ...(!admin?[stat('wallet','Total Revenue',empty?'₱0':p.revenue,'Confirmed bookings only',awaiting+' awaiting confirmation',true)]:[])
    ].join('');
  }
  function attention(){
    const url=busy?'admin-bookings.html?state=busy':'admin-bookings.html';
    const title=head('To Review',pending?`View All ${pending}`:'',url);
    if(!pending){$('#attention').innerHTML=title+nothing('Nothing waiting');return;}
    const rows=WP.bookings().filter(b=>b.status==='pending').sort((a,b)=>a.minutes-b.minutes).slice(0,5);
    $('#attention').innerHTML=title+'<div class="dashboard-list">'+rows.map(b=>{
      const m=b.minutes, text=WP.fmtLeft(m*60000);
      const tone=WP.timeTone(m*60000), cls=tone==='pending'?'neutral':tone;
      return `<div class="dashboard-booking"><div><b>${esc(b.id)}</b><div class="dashboard-sub">${esc(b.client)}</div></div><span class="dashboard-package dashboard-sub">${esc(WP.pkgById(b.pkg)?.title||'')}</span><span class="dashboard-chip ${cls}">${text}</span><a class="dashboard-review" href="admin-bookings.html?review=${encodeURIComponent(b.id)}" title="Review booking" aria-label="Review ${esc(b.id)}">${icon('externalLink')}</a></div>`;
    }).join('')+'</div>';
  }
  function activity(){
    $('#activity').hidden=admin;
    if(admin){document.querySelector('#activity').parentElement.classList.add('single');return;}
    const period=periodValue, now=new Date(), start=new Date(now);
    start.setHours(0,0,0,0);
    if(period==='week') start.setDate(start.getDate()-6);
    if(period==='month') start.setDate(1);
    if(period==='last') start.setMonth(start.getMonth()-1,1);
    const end=period==='last'?new Date(now.getFullYear(),now.getMonth(),1):new Date(8640000000000000);
    const rows=empty?[]:WP.log().filter(l=>l.type!=='signin'&&l.t>=+start&&l.t<+end).slice(0,4);   // sign-ins are on the Activity Log page
    $('#activity').innerHTML=head('Recent Activity','View Log','admin-activity-log.html')+
      (rows.length?'<div class="dashboard-list">'+rows.map(l=>{
        const cls=/^confirmed/i.test(l.action)?'confirmed':/^(cancelled|deleted|removed)/i.test(l.action)?'cancelled':'neutral';
        return `<div class="dashboard-activity"><span class="dashboard-chip ${cls}">${esc(l.action||'Updated')}</span><b>${esc(l.title)}</b><span class="dashboard-sub">${esc((l.detail?l.detail+' · ':'')+l.actor+' · '+WP.ago(l.t))}</span></div>`;
      }).join('')+'</div>':nothing('No activity yet'));
  }
  function chart(p){
    const vals=p.chart, max=Math.max(4,...vals);
    const title=`<div class="dashboard-card-head"><h2>Bookings by Nation</h2><label><span class="sr-only">Date Range</span><select id="period" class="select">${[['today','Today'],['week','This Week'],['month','This Month'],['last','Last Month']].map(([v,label])=>`<option value="${v}"${v===periodValue?' selected':''}>${label}</option>`).join('')}</select></label></div><p class="dashboard-chart-caption">Confirmed bookings only</p>`;
    if(!vals.some(Boolean)){$('#nation').innerHTML=title+nothing('No confirmed bookings in this period');return;}
    $('#nation').innerHTML=title+`<div class="dashboard-chart"><div class="dashboard-y">${[4,3,2,1,0].map(i=>`<span>${Math.round(max*i/4)}</span>`).join('')}</div><div class="dashboard-plot" role="img" aria-label="Confirmed bookings by nation: ${nations.map((n,i)=>n+' '+vals[i]).join(', ')}">`+
      [0,25,50,75,100].map(y=>`<span class="dashboard-gridline" style="bottom:${y}%"></span>`).join('')+
      vals.map(v=>`<div class="dashboard-column"><div class="dashboard-bar" style="height:${v/max*100}%"><b>${v}</b></div></div>`).join('')+
      `</div><div class="dashboard-x">${nations.map(n=>`<span>${n}</span>`).join('')}</div></div>`;
  }
  function packages(){
    $('#capacity').innerHTML=head('Low Availability','Packages','admin-packages.html')+
      (empty?'<div class="dashboard-empty">No active packages yet <a class="dashboard-review" href="admin-packages.html?new=1">+ New Package</a></div>':
      '<div class="dashboard-list">'+capacity().map(([name,n,total])=>{
        const cls=n===total?'sold':total-n<=WP.bookingRules().almostFull?'amber':'';
        return `<div class="dashboard-capacity"><div class="dashboard-capacity-name">${name}${n===total?'<span class="dashboard-chip neutral">Sold Out</span>':''}</div><div class="dashboard-capacity-line"><div class="dashboard-track" role="progressbar" aria-label="${name}" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="${total}"><div class="dashboard-fill ${cls}" style="width:${n/total*100}%"></div></div><span>${n} / ${total} booked</span></div></div>`;
      }).join('')+'</div>');
  }
  function render(){const p=figures(periodValue);stats(p);attention();activity();chart(p);packages();}
  $('#nation').addEventListener('change',e=>{if(e.target.id==='period'){periodValue=e.target.value;render();}});
  render();
}
})();


