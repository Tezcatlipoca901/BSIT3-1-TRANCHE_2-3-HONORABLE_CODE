(function(){
  if(!WP.mount('dashboard')) return;
  const {$,icon,esc,peso} = WP;
  $('#icChart').innerHTML=icon('chart'); $('#icWallet').innerHTML=icon('wallet'); $('#icClock').innerHTML=icon('clock');
  $('#icBox').innerHTML=icon('box'); $('#icArrow').innerHTML=icon('arrow'); $('#icShield').innerHTML=icon('shield');
  $('#shieldTxt').innerHTML=icon('shield')+'Confirmed bookings only';

  const NATIONS=['Japan','Switzerland','South Korea','Italy','Iceland','Portugal'];
  const COLORS=[['#2f9b83','#08795a'],['#5aa994','#2c8a70'],['#7fbba8','#3f9a80'],['#3a9d85','#12805f'],['#9ccdb9','#62b097'],['#74b8a2','#3a977d']];
  const PERIODS={
    day:{vals:[11,8,8,9,5,5],range:'Dec 19',earned:9850,trend:[[0,92],[40,80],[80,86],[125,60],[175,64],[225,38],[270,44],[330,22]]},
    week:{vals:[72,54,55,58,35,35],range:'Dec 13 – Dec 19',earned:68400,trend:[[0,88],[40,70],[80,76],[125,50],[175,54],[225,30],[270,36],[330,14]]},
    month:{vals:[310,230,240,250,150,150],range:'Nov 19 – Dec 19',earned:292150,trend:[[0,84],[45,66],[95,72],[150,42],[205,46],[262,22],[300,26],[372,6]]}
  };
  let period='month';
  const niceStep=max=>{for(const m of [1,2,2.5,5,10,20,25,50,100,200,250,500]) if(max/m<=4) return m; return 1000;};
  function drawChart(first){
    const P=PERIODS[period], max=Math.max(...P.vals), step=niceStep(max), top=Math.ceil(max/step)*step||step, n=Math.round(top/step);
    $('#yax').innerHTML=Array.from({length:n+1},(_,i)=>`<span style="bottom:${i/n*100}%">${i*step}</span>`).join('');
    const gl=Array.from({length:n+1},(_,i)=>`<div class="gl" style="bottom:${i/n*100}%"></div>`).join('');
    $('#plot').innerHTML=gl+`<div class="bars">${P.vals.map((v,i)=>`<div class="bcol"><div class="bar" data-h="${v/top*100}" data-tip="${NATIONS[i]}: ${v} bookings" style="--t:${COLORS[i][0]};--b:${COLORS[i][1]}"><b>${v}</b></div></div>`).join('')}</div>`;
    $('#xax').innerHTML=NATIONS.map(x=>`<span>${x}</span>`).join('');
    requestAnimationFrame(()=>requestAnimationFrame(()=>WP.$$('.bar').forEach(b=>b.style.height=b.dataset.h+'%')));
    $('#bnTotal').textContent=P.vals.reduce((a,b)=>a+b,0).toLocaleString('en-US');
    $('#range').innerHTML=icon('cal')+P.range;
    $('#amt').textContent='$'+P.earned.toLocaleString('en-US');
    const pts=P.trend, W=372, H=120, last=pts[pts.length-1], sx=W/last[0];
    const line=pts.map((p,i)=>(i?'L':'M')+(p[0]*sx).toFixed(1)+' '+p[1]).join(' ');
    $('#trend').innerHTML=`<defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe0a8" stop-opacity=".35"/><stop offset="1" stop-color="#8fe0a8" stop-opacity="0"/></linearGradient></defs>
      <g stroke="#fff" stroke-opacity=".22" stroke-dasharray="4 5"><line x1="0" x2="${W}" y1="14" y2="14"/><line x1="0" x2="${W}" y1="56" y2="56"/><line x1="0" x2="${W}" y1="98" y2="98"/></g>
      <path d="${line} L${W} ${H-12} L0 ${H-12}Z" fill="url(#ag)"/>
      <path d="M0 ${H-8} L90 ${H-9} L180 ${H-10} L260 ${H-12} L${W} ${H-18}" fill="none" stroke="#e0efe8" stroke-opacity=".7" stroke-dasharray="5 4" stroke-width="1.6"/>
      <path d="${line}" fill="none" stroke="#c7f4a7" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${W}" cy="${last[1]}" r="4.5" fill="#d6f9b8"/>`;
  }
  WP.$$('#seg button').forEach(b=>b.addEventListener('click',()=>{period=b.dataset.p;WP.$$('#seg button').forEach(x=>x.classList.toggle('on',x===b));drawChart();}));
  drawChart(true);

  function drawRight(){
    const all=WP.bookings(), pend=all.filter(b=>b.status==='pending').sort((a,b)=>a.expiresAt-b.expiresAt);
    $('#naWait').textContent=pend.length+' bookings waiting'; $('#naTotal').textContent=all.length+' total bookings';
    $('#naList').innerHTML=pend.slice(0,4).map(b=>{const ms=b.expiresAt-Date.now();return `<li><div><b>${b.id}</b><small>${esc(b.client)}</small></div><span class="timer${ms<2*36e5?' urgent':''}" data-exp="${b.expiresAt}">${icon('clock')}<span>${WP.fmtLeft(ms)}</span></span><a class="btn" href="admin-bookings.html?review=${b.id}">Review</a></li>`}).join('')||'<li class="empty">Nothing is waiting for review.</li>';
    $('#awaitTxt').innerHTML=`Awaiting confirmation:<br><b>$${(pend.length?19150*pend.length/14:0).toLocaleString('en-US',{maximumFractionDigits:0})}</b> from ${pend.length} Pending bookings`;
    const act=WP.packages().filter(p=>!p.archived);
    $('#apSub').textContent=act.length+' active packages';
    $('#apList').innerHTML=act.slice(0,7).map(p=>{const so=WP.pkgStatus(p)==='sold-out';return `<li><b>${esc(p.title)}</b><span class="ct">${p.booked} / ${p.seats}</span><small>${esc(p.nation)}${so?'<span class="pill sold-out">Sold out</span>':''}</small><div class="prog${so?' full':''}"><i style="width:${Math.min(100,p.booked/p.seats*100)}%"></i></div></li>`}).join('');
  }
  drawRight();
  setInterval(()=>WP.$$('[data-exp]').forEach(t=>{const ms=t.dataset.exp-Date.now();t.lastElementChild.textContent=WP.fmtLeft(ms);t.classList.toggle('urgent',ms<2*36e5);}),20000);
})();
