(function(){
  if(!WP.mount('activity')) return;
  const {$,icon,esc}=WP; $('#icShield').innerHTML=icon('shield');
  const ic={booking:'ticket',package:'box',passenger:'users'};
  function render(){
    const L=WP.state().log;
    $('#log').innerHTML=L.length?`<ul class="log-list">${L.map(l=>`<li><span class="ibox green">${icon(ic[l.type]||'notes')}</span><div><b>${esc(l.title)}</b><small>${esc(l.detail)}</small></div><time>${WP.ago(l.t)}</time></li>`).join('')}</ul>`:'<p class="log-empty">No changes yet. Booking and package changes will appear here.</p>';
  }
  render(); setInterval(render,30000);
})();
