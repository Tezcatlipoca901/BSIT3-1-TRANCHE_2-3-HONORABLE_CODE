(function(){
WP.boot('dashboard', ['dashboard']).then(ok => { if (ok) start(); });

function start(){
  const {$,icon,esc,peso} = WP, D = WP.cache.dashboard;
  $('#icChart').innerHTML=icon('chart'); $('#icWallet').innerHTML=icon('wallet'); $('#icClock').innerHTML=icon('clock');
  $('#icBox').innerHTML=icon('box'); $('#icArrow').innerHTML=icon('arrow'); $('#icShield').innerHTML=icon('shield');
  $('#shieldTxt').innerHTML=icon('shield')+'Paid bookings only';

  /* KPI cards (v_admin_kpis) */
  const K = D.kpis;
  $('#kpis').innerHTML = [['Total bookings', K.total_bookings.toLocaleString('en-US')], ['Pending', K.pending_bookings.toLocaleString('en-US')],
    ['Confirmed', K.confirmed_bookings.toLocaleString('en-US')], ['Active packages', K.active_packages.toLocaleString('en-US')], ['Total revenue', peso(K.total_revenue)]]
    .map(k => `<div class="kpi"><small>${k[0]}</small><b>${k[1]}</b></div>`).join('');

  const COLORS=[['#2f9b83','#08795a'],['#5aa994','#2c8a70'],['#7fbba8','#3f9a80'],['#3a9d85','#12805f'],['#9ccdb9','#62b097'],['#74b8a2','#3a977d'],['#4fa58d','#1d8566']];
  let period='month';
  const niceStep=max=>{for(const m of [1,2,2.5,5,10,20,25,50,100,200,250,500]) if(max/m<=4) return m; return 1000;};
  const shortDate=iso=>new Date(iso+'T00:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
  function drawChart(){
    const P=D.periods[period], max=Math.max(1,...P.vals), step=niceStep(max), top=Math.ceil(max/step)*step||step, n=Math.round(top/step);
    $('#yax').innerHTML=Array.from({length:n+1},(_,i)=>`<span style="bottom:${i/n*100}%">${i*step}</span>`).join('');
    const gl=Array.from({length:n+1},(_,i)=>`<div class="gl" style="bottom:${i/n*100}%"></div>`).join('');
    $('#plot').innerHTML=gl+`<div class="bars">${P.vals.map((v,i)=>`<div class="bcol"><div class="bar" data-h="${v/top*100}" data-tip="${esc(P.nations[i])}: ${v} bookings" style="--t:${COLORS[i%COLORS.length][0]};--b:${COLORS[i%COLORS.length][1]}"><b>${v}</b></div></div>`).join('')}</div>`;
    $('#xax').innerHTML=P.nations.map(x=>`<span>${esc(x)}</span>`).join('');
    requestAnimationFrame(()=>requestAnimationFrame(()=>WP.$$('.bar').forEach(b=>b.style.height=b.dataset.h+'%')));
    $('#bnTotal').textContent=P.vals.reduce((a,b)=>a+b,0).toLocaleString('en-US');
    $('#range').innerHTML=icon('cal')+(P.from===P.to?shortDate(P.to):shortDate(P.from)+' – '+shortDate(P.to));
    $('#amt').textContent=peso(P.earned);
    // cumulative paid earnings across the period (solid) and the daily amounts (dashed)
    const W=372, H=120, T=P.trend, top2=Math.max(1,T[T.length-1]), pts=T.length>1?T:[0,T[0]];
    const x=i=>(i/(pts.length-1)*W).toFixed(1), y=v=>(H-12-(v/top2)*(H-26)).toFixed(1);
    const line=pts.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v)).join(' ');
    const daily=pts.map((v,i)=>(i?'L':'M')+x(i)+' '+y(i?v-pts[i-1]:v)).join(' ');
    $('#trend').innerHTML=`<defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe0a8" stop-opacity=".35"/><stop offset="1" stop-color="#8fe0a8" stop-opacity="0"/></linearGradient></defs>
      <g stroke="#fff" stroke-opacity=".22" stroke-dasharray="4 5"><line x1="0" x2="${W}" y1="14" y2="14"/><line x1="0" x2="${W}" y1="56" y2="56"/><line x1="0" x2="${W}" y1="98" y2="98"/></g>
      <path d="${line} L${W} ${H-12} L0 ${H-12}Z" fill="url(#ag)"/>
      <path d="${daily}" fill="none" stroke="#e0efe8" stroke-opacity=".7" stroke-dasharray="5 4" stroke-width="1.6"/>
      <path d="${line}" fill="none" stroke="#c7f4a7" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${W}" cy="${y(pts[pts.length-1])}" r="4.5" fill="#d6f9b8"/>`;
  }
  WP.$$('#seg button').forEach(b=>b.addEventListener('click',()=>{period=b.dataset.p;WP.$$('#seg button').forEach(x=>x.classList.toggle('on',x===b));drawChart();}));
  drawChart();

  function drawRight(){
    const pend=D.pending.slice().sort((a,b)=>a.expiresAt-b.expiresAt);
    $('#naWait').textContent=pend.length+' bookings waiting'; $('#naTotal').textContent=K.total_bookings+' total bookings';
    $('#naList').innerHTML=pend.slice(0,4).map(b=>{const ms=b.expiresAt-Date.now();return `<li><div><b>${esc(b.id)}</b><small>${esc(b.client)}</small></div><span class="timer${ms<2*36e5?' urgent':''}" data-exp="${b.expiresAt}">${icon('clock')}<span>${WP.fmtLeft(ms)}</span></span><a class="btn" href="admin-bookings.html?review=${encodeURIComponent(b.id)}">Review</a></li>`}).join('')||'<li class="empty">Nothing is waiting for review.</li>';
    $('#awaitTxt').innerHTML=`Awaiting payment:<br><b>${peso(D.awaiting)}</b> from ${pend.length} pending booking${pend.length===1?'':'s'}`;
    $('#apSub').textContent=D.packages.length+' active packages · upcoming seats';
    $('#apList').innerHTML=D.packages.slice(0,7).map(p=>{const so=p.seats>0&&p.booked>=p.seats;return `<li><b>${esc(p.title)}</b><span class="ct">${p.booked} / ${p.seats}</span><small>${esc(p.nation)}${so?'<span class="pill sold-out">Sold out</span>':''}</small><div class="prog${so?' full':''}"><i style="width:${p.seats?Math.min(100,p.booked/p.seats*100):0}%"></i></div></li>`}).join('');
  }
  drawRight();
  setInterval(()=>WP.$$('[data-exp]').forEach(t=>{const ms=t.dataset.exp-Date.now();t.lastElementChild.textContent=WP.fmtLeft(ms);t.classList.toggle('urgent',ms<2*36e5);}),20000);
}
})();
