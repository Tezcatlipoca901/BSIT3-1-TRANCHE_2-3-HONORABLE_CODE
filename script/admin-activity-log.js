(function(){
WP.boot('activity').then(ok => { if (ok) start(); });

/* The ERD has no activity log table yet, so this lists the changes made in this browser tab only. */
function start(){
  const {$,icon,esc}=WP; $('#icShield').innerHTML=icon('shield');
  const ic={booking:'ticket',package:'box',passenger:'users'};
  function render(){
    const L=WP.logRead();
    $('#log').innerHTML=L.length?`<ul class="log-list">${L.map(l=>`<li><span class="ibox green">${icon(ic[l.type]||'notes')}</span><div><b>${esc(l.title)}</b><small>${esc(l.detail)}</small></div><time>${WP.ago(l.t)}</time></li>`).join('')}</ul>`:'<p class="log-empty">No changes yet. Booking and package changes will appear here.</p>';
  }
  render(); setInterval(render,30000);
}
})();
