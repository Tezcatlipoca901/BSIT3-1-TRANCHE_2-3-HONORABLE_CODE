/* waypointgo. admin — shared data, session, shell, helpers (sample data only, kept in sessionStorage) */

(function () {

  'use strict';

  const K_SESSION = 'wpg_session', K_STATE = 'wpg_state';

  const $ = (s, r = document) => r.querySelector(s);

  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const peso = n => '₱' + Number(n).toLocaleString('en-US');

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const get = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };

  const put = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };



  /* ---------- icons (lucide-style, 24px grid) ---------- */

  const ICONS = {
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',

    chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',

    ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',

    box: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',

    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',

    notes: '<rect width="16" height="18" x="4" y="3" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',

    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',

    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',

    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',

    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',

    invoice: '<path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/><path d="M14 2v6h5m-11 7 3 3 5-6"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',

    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',

    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',

    cal: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',

    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',

    right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',

    sort: '<path d="M3 6h18"/><path d="M7 12h10"/><path d="M10 18h4"/>',

    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',

    edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',

    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',

    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>',

    upright: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    externalLink: '<path d="M13 5h6v6"/><path d="m19 5-9 9"/><path d="M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/>',

    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',

    check: '<path d="M20 6 9 17l-5-5"/>',

    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',

    list: '<rect width="16" height="18" x="4" y="3" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>'

  };

  const icon = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;



  /* ---------- session / state ---------- */

  function sampleActivity(){
    const day=(offset,h,m)=>{const d=new Date();d.setDate(d.getDate()+offset);d.setHours(h,m,0,0);return +d;};
    const dec=new Date();dec.setMonth(11,14);dec.setHours(0,0,0,0);
    if(+dec>Date.now())dec.setFullYear(dec.getFullYear()-1);
    const decAt=(h,m)=>+dec+(h*60+m)*60000;
    const entry=(t,type,action,title,detail,extra={})=>({t,type,action,title,detail,actor:'Maria D.',role:'Director',...extra});
    return [
      entry(day(0,9,12),'booking','Confirmed booking','INV-0411','Payment reference verified',{targetId:'INV-0411'}),
      entry(day(0,8,40),'system','Booking expired','INV-0403','Slots +1',{actor:'System',role:'',targetType:'booking',targetId:'INV-0403'}),
      entry(day(-1,16,40),'booking','Cancelled booking','INV-0407','Reason: customer request',{targetId:'INV-0407',changes:[{field:'Status',before:'Confirmed',after:'Cancelled'},{field:'Reason',before:'—',after:'Customer request'}]}),
      entry(day(-1,11,5),'package','Edited package','Mondstadt - The City of Freedom Expedition','Price ₱11,500 to ₱12,500',{targetId:'kyoto',step:'Price and departures. Applies to new bookings only.',changes:[{field:'Price per person',before:'₱11,500',after:'₱12,500'}]}),
      entry(day(-1,10,30),'passenger','Removed passenger','INV-0412','Leo Santos, slots +1',{targetType:'booking',targetId:'INV-0412',changes:[{field:'Passenger',before:'Leo Santos',after:'Removed'},{field:'Slots',before:'9 booked',after:'8 booked'}]}),
      entry(decAt(15,30),'package','Added departure','Mondstadt - The City of Freedom Expedition','16 Jan 2027',{targetId:'kyoto',changes:[{field:'Departure',before:'—',after:'16 Jan 2027'}]}),
      entry(decAt(10,2),'package','Archived package','Snezhnaya - Winter Preview','Package archived',{targetId:'snezhnaya-winter-preview',missing:true}),
      entry(decAt(8,55),'signin','Failed sign-in','None','3rd attempt',{actor:'Unknown user',role:'',targetType:'none'})
    ].sort((a,b)=>b.t-a.t);
  }

  const freshState = () => {

    const today = new Date(); today.setHours(9,12,0,0);

    const yesterday = new Date(today); yesterday.setDate(yesterday.getDate()-1);

    const archived = new Date(today); archived.setMonth(11,14);

    return { start: Date.now(), status: {}, pkgs: null, pax: {}, removed: [], log: [

      {t:+today,type:'booking',action:'Confirmed',title:'INV-0411',detail:'Maria D. · today 09:12'},

      {t:+yesterday,type:'booking',action:'Cancelled',title:'INV-0407',detail:'Maria D. · yesterday'},

      {t:+yesterday-3600000,type:'booking',action:'Expired',title:'INV-0403',detail:'System · yesterday'},

      {t:+archived,type:'package',action:'Archived',title:'Snezhnaya - Winter Preview',detail:'Maria D. · 14 Dec'}

    ] };

  };

  let state = get(K_STATE) || freshState();
  if(!state.log || (state.log.length===4&&state.log.every(l=>['INV-0411','INV-0407','INV-0403','Snezhnaya - Winter Preview'].includes(l.title)))){
    state.log=sampleActivity();
  }
  state.retentionMonths=state.retentionMonths||12;
  state.log.forEach(l=>{
    if(l.type==='package'&&l.targetId==='kyoto'&&l.title==='Kyoto Autumn Circuit'){
      l.title='Mondstadt - The City of Freedom Expedition';
      if(l.action==='Edited package'&&l.detail==='Price ₱16,000 to ₱18,000'){
        l.detail='Price ₱11,500 to ₱12,500';
        if(l.changes)l.changes.forEach(c=>{if(c.field==='Price per person'){c.before='₱11,500';c.after='₱12,500';}});
      }
      if(l.action==='Added departure'&&l.detail==='14 Jan 2027'){
        l.detail='16 Jan 2027';
        if(l.changes)l.changes.forEach(c=>{if(c.field==='Departure'&&c.after==='14 Jan 2027')c.after='16 Jan 2027';});
      }
    }
    if(l.type==='package'&&l.missing&&l.title==='Amalfi Coast Week'){
      l.title='Snezhnaya - Winter Preview';l.targetId='snezhnaya-winter-preview';
    }
  });

  const save = () => put(K_STATE, state);

  const session = () => get(K_SESSION);

  const requireAuth = () => { if (!session()) { location.replace('admin-login.html'); return false; } return true; };

  const signIn = user => { put(K_SESSION, { user, id: Math.random().toString(36).slice(2, 10).toUpperCase(), at: Date.now() }); state = freshState(); save(); };

  const signOut = () => { sessionStorage.removeItem(K_SESSION); sessionStorage.removeItem(K_STATE); location.href = 'admin-login.html'; };



  /* ---------- packages ---------- */

  // Available departures, in the order supplied for each destination.
  const destinationRows = [
    ['kyoto','Mondstadt','The City of Freedom Expedition',3,2,12500,12,9,
      [[5,12,19,26],[2,9,16,23,30],[6,13,20,27]]],
    ['palawan','Liyue','The Harbor of Stone and Commerce',4,3,15000,20,10,
      [[4,11,18,25],[1,8,15,22,29],[5,12,19,26]]],
    ['reykjavik','Inazuma','The Realm of Eternal Thunder',4,3,18000,16,16,
      [[3,10,17,24],[7,14,21,28],[4,11,18,25]]],
    ['swiss','Sumeru','The City of Wisdom & Rainforest Retreat',3,3,14000,14,12,
      [[6,13,20,27],[3,10,17,24,31],[7,14,21,28]]],
    ['seoul','Natlan','The Land of Ash, Hot Springs, and Valor',4,3,16500,16,14,
      [[5,12,19,26],[2,9,16,23,30],[6,13,20,27]]],
    ['lisbon','Fontaine','The Capital of Justice, Steam, and Aquanics',5,4,20000,18,8,
      [[4,11,18,25],[1,8,15,22,29],[5,12,19,26]]],
    ['cameron','Snezhnaya','The Eternal White Tundra',5,4,22000,14,6,
      [[3,10,17,24],[7,14,21,28],[4,11,18,25]]]
  ];
  const BASE_PKGS = destinationRows.map(([id,nation,subtitle,days,nights,price,seats,booked,months]) => {
    const departures=months.flatMap((starts,i)=>starts.map(day=>{
      const start=new Date(Date.UTC(2026,11+i,day));
      const end=new Date(+start+(days-1)*86400000);
      return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
    }));
    return {id,title:nation+' - '+subtitle,nation,subtitle,days,nights,price,seats,booked,
      date:departures[0].start,departures,archived:false};
  });
  // Carry the new catalog into an existing sample session.
  if(state.pkgs && state.pkgs.some(p=>p.title==='Kyoto Autumn Circuit')){
    state.pkgs=state.pkgs.filter(p=>p.id!=='amalfi').map(p=>{
      const next=BASE_PKGS.find(n=>n.id===p.id);
      return next?Object.assign({},p,next):p;
    });
  }
  const packages = () => state.pkgs || (state.pkgs = JSON.parse(JSON.stringify(BASE_PKGS)));

  const pkgStatus = p => p.archived ? 'archived' : p.catalogStatus === 'draft' ? 'draft' : p.catalogStatus === 'inactive' ? 'inactive' : (p.departures?.length && p.departures.every(d=>Number.isFinite(d.seats)&&Number.isFinite(d.booked)) ? p.departures.every(d=>d.booked>=d.seats) : p.booked >= p.seats) ? 'sold-out' : 'active';

  const pkgById = id => packages().find(p => p.id === id);

  const fmtDate = iso => new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const fmtRange = (start,end) => end ? fmtDate(start)+' – '+fmtDate(end) : fmtDate(start);



  /* ---------- bookings (deterministic sample set: 14 pending / 96 confirmed / 6 cancelled / 12 expired) ---------- */

  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const pick = a => a[Math.floor(rnd() * a.length)];

  const FIRST = ['Isabel', 'Sophia', 'Lucas', 'Henry', 'Camille', 'Marco', 'Anika', 'Diego', 'Noah', 'Mia', 'Ethan', 'Chloe', 'Rafael', 'Hana', 'Ivan', 'Lea', 'Jonas', 'Elena', 'Kai', 'Nora', 'Paolo', 'Yuna', 'Theo', 'Bianca'];

  const LAST = ['Reyes', 'Chen', 'Rivera', 'Park', 'Santos', 'Villanueva', 'Shah', 'Cruz', 'Patel', 'Scott', 'Tan', 'Garcia', 'Lim', 'Mendoza', 'Nakamura', 'Dela Cruz', 'Bautista', 'Kim', 'Aquino', 'Lopez'];

  const pad = n => String(n).padStart(4, '0');

  const BOOKINGS = (() => {

    const out = [], used = new Set();

    const add = (n, client, pkg, pax, total, status, extra = {}) => { used.add(n); out.push(Object.assign({ id: 'INV-' + pad(n), n, client, pkg, pax, total, status, proof: true, minutes: 0, created: 0 }, extra)); };

    [[412, 'Isabel Reyes', 'kyoto', 3, 168000, 69, true], [410, 'Sophia Chen', 'seoul', 3, 134400, 94, false], [405, 'Lucas Rivera', 'seoul', 1, 36400, 154, true],

     [401, 'Henry Park', 'kyoto', 3, 75600, 239, true], [400, 'Camille Santos', 'seoul', 1, 47600, 426, true], [398, 'Marco Villanueva', 'palawan', 2, 78400, 540, true],

     [396, 'Anika Shah', 'swiss', 2, 224000, 610, false], [393, 'Diego Cruz', 'palawan', 4, 156800, 705, true], [391, 'Mia Tan', 'cameron', 2, 57000, 790, true],

     [389, 'Ethan Lim', 'seoul', 2, 89600, 880, true], [387, 'Chloe Garcia', 'swiss', 1, 112000, 960, false], [384, 'Rafael Mendoza', 'palawan', 2, 78400, 1050, true],

     [382, 'Hana Nakamura', 'cameron', 3, 85500, 1180, true], [380, 'Jonas Bautista', 'swiss', 2, 224000, 1300, true]]

      .forEach(a => add(a[0], a[1], a[2], a[3], a[4], 'pending', { minutes: a[5], proof: a[6], created: -(a[5] % 50 + 20) * 60000 }));

    add(407, 'Noah Patel', 'kyoto', 2, 112000, 'expired', { created: -3 * 864e5 });

    const kyotoPax = [3, 3, 2, 3, 2, 3]; const pkgs = ['palawan', 'swiss', 'seoul', 'lisbon', 'reykjavik', 'cameron'];

    const queue = [...Array(11).fill('expired'), ...Array(6).fill('cancelled'), ...Array(96).fill('confirmed')];

    let n = 379, ki = 0;

    queue.forEach((st, i) => {

      while (used.has(n)) n--;

      const kyoto = st === 'confirmed' && ki < 6; const pk = kyoto ? 'kyoto' : pick(pkgs);

      const pax = kyoto ? kyotoPax[ki++] : 1 + Math.floor(rnd() * 3);

      const base = BASE_PKGS.find(p => p.id === pk).price;

      add(n, pick(FIRST) + ' ' + pick(LAST), pk, pax, Math.round(pax * base * (0.85 + rnd() * .15) / 100) * 100, st, { created: -(2 + i * 0.6 + rnd()) * 864e5 / 2 });

      n--;

    });

    return out;

  })();

  // Dashboard sample bookings are also available on the Bookings page.

  if (new URLSearchParams(location.search).get('state') === 'busy') {

    for (let i=0; i<24; i++) {

      const n=500+i, pkg=BASE_PKGS[i%6];

      BOOKINGS.push({id:'INV-'+pad(n),n,client:FIRST[i%FIRST.length]+' '+LAST[i%LAST.length],

        pkg:pkg.id,pax:1,total:pkg.price,status:'pending',proof:true,minutes:1800+i*60,created:0});

    }

  }

  const dashboardBookings = [

    [412,'Maria Santos','kyoto',80,true],

    [409,'Ana Cruz','reykjavik',305,true],

    [415,'Paolo Diaz','swiss',420,false],

    [418,'Ivy Lim','palawan',580,true],

    [421,'Leo Reyes','seoul',672,true]

  ];

  BOOKINGS.slice(5,14).forEach((b,i) => { b.minutes = i<5?740+i*90:3480+(i-5)*120; });

  dashboardBookings.forEach(([n,client,pkg,minutes,proof],i) => {

    Object.assign(BOOKINGS[i], {n,id:'INV-'+pad(n),client,pkg,minutes,proof});

  });

  BOOKINGS.forEach((b,i)=>{
    const p=BASE_PKGS.find(p=>p.id===b.pkg);
    if(p){
      const index=b.id==='INV-0412'?2:(i+2)%p.departures.length;
      b.departure=p.departures[index].start;
      b.total=p.price*b.pax;
    }
  });
  const bookings = () => BOOKINGS.map(b => {

    const st = state.status[b.id] || b.status;

    const deadlineAt = b.status === 'pending' ? state.start + (b.minutes + 1) * 60000 : state.start + b.created + 86400000;
    return Object.assign({}, b, (state.bookingAdjustments || {})[b.id] || {}, { status: st, deadlineAt, expiresAt: st === 'pending' ? deadlineAt : null, createdAt: state.start + b.created });

  });

  const bookingById = id => bookings().find(b => b.id === id);

  const pendingCount = () => bookings().filter(b => b.status === 'pending').length;
  const bookingRules=()=>({window:24,cutoff:3,maxPax:10,almostFull:2,amberHours:8,redHours:2,...(state.settings?.booking||{})});
  const timeTone=ms=>{const r=bookingRules();return ms<r.redHours*3600000?'urgent':ms<r.amberHours*3600000?'amber':'pending';};

  const fmtLeft = ms => {

    if (ms <= 0) return 'Expired';

    const m = Math.max(1, Math.floor(ms / 60000)), h = Math.floor(m / 60);

    return h ? `${h} h ${m % 60} min` : `${m} min`;

  };



  /* ---------- passengers (generated from bookings) ---------- */

  const PAX = (() => {

    const out = []; seed = 29;

    const phone = () => '+63 917 555 ' + String(Math.floor(rnd() * 9000 + 1000));

    const order = BOOKINGS.slice().sort((a, b) => (b.id === 'INV-0412') - (a.id === 'INV-0412') || (b.id === 'INV-0407') - (a.id === 'INV-0407') || (b.id === 'INV-0401') - (a.id === 'INV-0401') || b.n - a.n);

    order.forEach(b => {

      const [cf, cl] = [b.client.split(' ')[0], b.client.split(' ').slice(1).join(' ')];

      const people = [];

      if (b.id === 'INV-0412') people.push(['Leo Santos', 9], [b.client, 36], ['Teresa Reyes', 67]);

      else if (b.id === 'INV-0407') people.push(['Noah Patel', 34], ['Andrea Patel', 32]);

      else for (let i = 0; i < b.pax; i++) people.push(i === 0 ? [b.client, 24 + Math.floor(rnd() * 30)] : [pick(FIRST) + ' ' + cl, pick([8, 11, 29, 41, 63, 68])]);

      const lead = phone();

      people.forEach((p, i) => out.push({

        id: b.id + '-' + (i + 1), name: p[0], age: p[1], booking: b.id, pkg: b.pkg, contact: i === 0 || b.id === 'INV-0412' ? (b.id === 'INV-0412' ? '+63 917 555 0100' : lead) : phone(),

        emp: b.id === 'INV-0412' ? { name: b.client, rel: i === 0 ? 'Mother' : i === 1 ? 'Self' : 'Daughter', phone: '+63 917 555 0100' } : { name: b.client, rel: i === 0 ? 'Self' : 'Family', phone: lead },

        notes: b.id === 'INV-0412' && i === 0 ? 'Please arrange a nut-free meal. Seat Leo with his mother, Maria Santos, during transfers.' : ''

      }));

    });

    return out;

  })();

  const missingEmergency = PAX.find(p => p.id === 'INV-0415-1');
  if (missingEmergency) missingEmergency.emp = { name:'', rel:'', phone:'' };
  const catOf = age => age <= 12 ? 'Child' : age >= 60 ? 'Senior' : 'Adult';

  const passengers = () => {
    const byId = new Map(bookings().map(b => [b.id, b]));
    return PAX.filter(p => !state.removed.includes(p.id)).map(p => {
      const e = Object.assign({}, p, state.pax[p.id] || {}); e.cat = catOf(e.age);
      const b = byId.get(p.booking); e.status = b ? b.status : 'pending'; return e;
    });
  };

  /* ---------- activity log ---------- */

  const logAdd = (type, title, detail, meta={}) => {
    const director=session()?.user==='director';
    state.log.unshift({t:Date.now(),type,title,detail,actor:detail==='System'?'System':director?'Maria D.':'Alexander Arnold',
      role:detail==='System'?'':director?'Director':'Admin',...meta});
    save();
  };

  const ago = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' h ago'; };



  /* ---------- package artwork (swap with assets/packages/<id>.jpg when real photos are available) ---------- */

  const ART = {

    kyoto: '<defs><linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d4dbee"/><stop offset="1" stop-color="#f1e6e3"/></linearGradient></defs><rect width="400" height="135" fill="url(#k)"/><ellipse cx="330" cy="105" rx="90" ry="20" fill="#fff" opacity=".7"/><g fill="#1b1b22"><rect x="214" y="42" width="3" height="93"/><rect x="206" y="58" width="19" height="3"/><rect x="204" y="72" width="23" height="3"/><rect x="202" y="86" width="27" height="3"/><rect x="200" y="100" width="31" height="3"/></g><g fill="#c43a1b"><circle cx="20" cy="14" r="34"/><circle cx="70" cy="10" r="26"/><circle cx="118" cy="4" r="22"/><circle cx="40" cy="48" r="20"/><circle cx="98" cy="36" r="14" fill="#d9531f"/><circle cx="10" cy="60" r="14" fill="#a82d16"/></g>',

    palawan: '<defs><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb4e6"/><stop offset="1" stop-color="#d9ebfa"/></linearGradient></defs><rect width="400" height="135" fill="url(#p)"/><g fill="#fff" opacity=".9"><ellipse cx="60" cy="30" rx="50" ry="10"/><ellipse cx="190" cy="22" rx="60" ry="9"/><ellipse cx="320" cy="34" rx="55" ry="10"/></g><rect y="86" width="400" height="49" fill="#2f78bd"/><path d="M175 86 L230 50 L270 40 L310 52 L350 72 L400 78 L400 90 L175 90Z" fill="#3d7d5a"/><path d="M0 100 L40 78 L90 92 L130 88 L160 105 L0 135Z" fill="#2d6a4a"/>',

    reykjavik: '<defs><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a2a55"/><stop offset="1" stop-color="#123a66"/></linearGradient><radialGradient id="r2" cx=".3" cy="1" r=".8"><stop offset="0" stop-color="#58e6b0"/><stop offset="1" stop-color="#58e6b0" stop-opacity="0"/></radialGradient></defs><rect width="400" height="135" fill="url(#r)"/><ellipse cx="120" cy="140" rx="190" ry="95" fill="url(#r2)"/><g fill="#fff" opacity=".8"><circle cx="300" cy="22" r="1.5"/><circle cx="350" cy="50" r="1.2"/><circle cx="250" cy="14" r="1.2"/><circle cx="60" cy="18" r="1"/></g>',

    swiss: '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a9be3"/><stop offset="1" stop-color="#b9d9f5"/></linearGradient></defs><rect width="400" height="135" fill="url(#s)"/><ellipse cx="70" cy="24" rx="46" ry="9" fill="#fff" opacity=".85"/><ellipse cx="320" cy="18" rx="56" ry="10" fill="#fff" opacity=".85"/><path d="M80 135 L200 28 L330 135Z" fill="#7f8da0"/><path d="M200 28 L238 66 L214 60 L200 76 L184 58 L168 64Z" fill="#fff"/><path d="M0 135 L0 112 L140 100 L400 118 L400 135Z" fill="#6aa660"/>',

    seoul: '<defs><linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f8f"/><stop offset="1" stop-color="#f1a56f"/></linearGradient></defs><rect width="400" height="135" fill="url(#o)"/><g fill="#1b1d3a"><rect x="40" y="70" width="30" height="65"/><rect x="80" y="56" width="24" height="79"/><rect x="250" y="60" width="34" height="75"/><rect x="300" y="78" width="40" height="57"/><rect x="198" y="20" width="4" height="115"/><ellipse cx="200" cy="52" rx="14" ry="6"/></g>',

    lisbon: '<defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7b07a"/><stop offset="1" stop-color="#fde3c1"/></linearGradient></defs><rect width="400" height="135" fill="url(#l)"/><rect y="90" width="400" height="45" fill="#2a8fb0"/><path d="M0 135 L0 70 L90 64 L150 100 L110 135Z" fill="#c98a52"/><g fill="#f4e1b8"><rect x="18" y="52" width="22" height="18"/><rect x="48" y="46" width="22" height="24"/></g><g fill="#d46a3a"><rect x="14" y="46" width="30" height="6"/><rect x="44" y="40" width="30" height="6"/></g>',

    cameron: '<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe3d0"/><stop offset="1" stop-color="#eaf6ec"/></linearGradient></defs><rect width="400" height="135" fill="url(#c)"/><path d="M0 90 Q100 40 200 80 T400 70 L400 135 L0 135Z" fill="#4c9a4c"/><path d="M0 110 Q120 70 240 105 T400 100 L400 135 L0 135Z" fill="#2f7d3a"/>',

    amalfi: '<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ec5f0"/><stop offset="1" stop-color="#d6ecfb"/></linearGradient></defs><rect width="400" height="135" fill="url(#a)"/><rect y="95" width="400" height="40" fill="#2a79b8"/><path d="M130 135 L170 40 L400 30 L400 135Z" fill="#c9a06a"/><g><rect x="210" y="62" width="26" height="22" fill="#f6d36b"/><rect x="242" y="52" width="26" height="30" fill="#f08a5d"/><rect x="274" y="66" width="26" height="18" fill="#f3ecd9"/><rect x="306" y="56" width="26" height="28" fill="#e9a3b4"/></g>'

  };

  const art = id => {
    const p=pkgById(id)||{};
    return '<div class="package-banner"><span>'+esc(p.nation||'Tour package')+'</span></div>';
  };


  /* ---------- shell ---------- */

  const NAV = [['dashboard', 'chart', 'Dashboard', 'admin-dashboard.html'], ['bookings', 'ticket', 'Bookings', 'admin-bookings.html'], ['packages', 'box', 'Tour Packages', 'admin-packages.html'], ['passengers', 'users', 'Passengers', 'admin-passengers.html'], ['activity', 'notes', 'Activity Log', 'admin-activity-log.html']];

  function mount(active) {

    if (!requireAuth()) return false;

    const s = session(), name = s.user === 'director' ? 'Director' : 'Admin', ini = name === 'Director' ? 'DR' : 'AM';

    $('#sidebar').innerHTML = `<a class="sb-logo" href="admin-dashboard.html" aria-label="waypointgo."><img src="../assets/logo-mark.png" alt=""></a><div class="sb-rule"></div>

      <nav class="sb-nav">${NAV.filter(n=>n[0]!=='activity'||s.user==='director').map(n => `<a class="nav-btn${n[0] === active ? ' active' : ''}" href="${n[3]}" data-tip="${n[2]}" aria-label="${n[2]}">${icon(n[1])}${n[0] === 'bookings' ? '<span class="nav-badge" id="navBadge"></span>' : ''}</a>`).join('')}</nav>

      <div class="sb-bottom"><a class="nav-btn" href="#" data-tip="Settings" aria-label="Settings" id="settingsBtn">${icon('settings')}</a><button class="nav-btn" data-tip="Sign out" aria-label="Sign out" id="signOut">${icon('logout')}</button></div>`;

    const pageNames = { dashboard: 'Dashboard', bookings: 'Bookings', packages: 'Tour Packages', passengers: 'Passengers', activity: 'Activity Log', settings:'Settings' };

    const pageName = pageNames[active] || 'Dashboard';

    $('#topbar').innerHTML = `<div class="tb-left"><a class="tb-workspace" href="admin-dashboard.html">Workspace</a><span class="tb-crumb-sep">${icon('right')}</span><span class="tb-current">${pageName}</span></div>

      <div class="tb-right"><button class="tb-icon-btn" type="button" id="headerSearch" aria-label="Search">${icon('search')}</button><span class="tb-sep2"></span><div class="profile"><span class="avatar" aria-hidden="true">AA</span><span class="profile-copy"><b>Alexander Arnold</b><small>as an Administrator</small></span></div></div>`;

    $('#headerSearch').onclick = quickSearch;
    const profileName=state.settings?.['account_'+s.user]?.name;
    if(profileName)$('#topbar .profile-copy b').textContent=profileName;


    $('#signOut').onclick = () => modal({title:'Log out?',body:'<p>Are you sure you want to log out?</p>',
      actions:[{label:'Stay signed in'},{label:'Log out',cls:'danger-solid',onClick:signOut}]});

    const settingsLink=$('#settingsBtn');
    settingsLink.href='admin-settings.html';
    settingsLink.classList.toggle('active',active==='settings');

    refreshBadge();

    document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); quickSearch(); } });

    $$('[data-quick-search]').forEach(b => { if (!b.innerHTML.trim()) b.innerHTML = icon('search') + '<span>Quick Search</span><kbd>⌘ K</kbd>'; b.addEventListener('click', quickSearch); });

    return true;

  }

  function refreshBadge() { const b = $('#navBadge'); if (!b) return; const n = pendingCount(); b.textContent = n; b.style.display = n ? '' : 'none'; }



  /* ---------- modal / toast / dropdown / quick search ---------- */

  function modal({ title, sub, body, actions = [], wide }) {

    const ov = document.createElement('div'); ov.className = 'overlay';

    ov.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true"><div class="m-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div><button class="m-x" aria-label="Close">${icon('x')}</button></div><div class="m-body">${body || ''}</div><div class="m-foot"></div></div>`;
    const simpleConfirm=!wide&&actions.length===2&&!/<(?:input|select|textarea|form|button)\b/i.test(body||'')&&/^\s*<p[ >]/i.test(body||'');
    if(simpleConfirm){
      const dialog=$('.modal',ov);
      dialog.classList.add('confirm-modal');
      $('.m-head',ov).insertAdjacentHTML('afterbegin','<span class="confirm-symbol" aria-hidden="true"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 4.8 2.5 18a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 4.8a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/></svg></span>');
    }

    document.body.appendChild(ov);

    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };

    const onKey = e => { if (e.key === 'Escape') close(); };

    document.addEventListener('keydown', onKey);

    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });

    $('.m-x', ov).onclick = close;

    const foot = $('.m-foot', ov);

    actions.forEach(a => { const b = document.createElement('button'); b.className = 'btn ' + (a.cls || ''); b.textContent = a.label; b.onclick = () => { if (a.onClick && a.onClick(ov) === false) return; if (a.close !== false) close(); }; foot.appendChild(b); });

    const f = $('input,select,textarea', ov); if (f) f.focus();

    return { el: ov, close };

  }

  function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = icon('check') + '<span>' + esc(msg) + '</span>'; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }

  function dropdown(btn, items, current, onPick) {

    const wrap = btn.parentElement; const m = document.createElement('div'); m.className = 'menu'; wrap.appendChild(m);

    const draw = cur => { m.innerHTML = items.map(i => `<button data-v="${esc(i[0])}" class="${i[0] === cur ? 'on' : ''}">${esc(i[1])}</button>`).join(''); };

    draw(current);

    btn.addEventListener('click', e => { e.stopPropagation(); m.classList.toggle('open'); });

    document.addEventListener('click', () => m.classList.remove('open'));

    m.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; draw(b.dataset.v); m.classList.remove('open'); onPick(b.dataset.v, items.find(i => i[0] === b.dataset.v)[1]); });

  }

  function quickSearch() {

    if ($('.palette')) return;

    const ov = document.createElement('div'); ov.className = 'overlay';

    ov.innerHTML = `<div class="modal palette"><label class="admin-search"><span class="admin-search-icon">${icon('search')}</span><input class="input" type="search" placeholder="Search Bookings, packages or passengers…" aria-label="Quick Search"></label><ul></ul></div>`;

    document.body.appendChild(ov);

    const inp = $('input', ov), ul = $('ul', ov); inp.focus();

    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); };

    const onKey = e => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', onKey);

    ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });

    const render = () => {

      const q = inp.value.trim().toLowerCase(); if (!q) { ul.innerHTML = '<div class="empty">Type an invoice number, client, package or passenger name.</div>'; return; }

      const rows = [];

      bookings().filter(b => (b.id + b.client + (pkgById(b.pkg) || {}).title).toLowerCase().includes(q)).slice(0, 5).forEach(b => rows.push([`${b.id} · ${esc(b.client)}`, 'Booking', `admin-bookings.html?review=${b.id}`]));

      packages().filter(p => (p.title + p.nation).toLowerCase().includes(q)).slice(0, 4).forEach(p => rows.push([esc(p.title), 'Package · ' + esc(p.nation), `admin-packages.html?q=${encodeURIComponent(p.title)}`]));

      passengers().filter(p => p.name.toLowerCase().includes(q)).slice(0, 4).forEach(p => rows.push([esc(p.name), 'Passenger · ' + p.booking, `admin-passengers.html?p=${p.id}`]));

      ul.innerHTML = rows.length ? rows.map(r => `<li><button data-href="${r[2]}"><span>${r[0]}</span><small>${r[1]}</small></button></li>`).join('') : '<div class="empty">No matches.</div>';

    };

    inp.addEventListener('input', render); render();

    ul.addEventListener('click', e => { const b = e.target.closest('button'); if (b) location.href = b.dataset.href; });

  }



  window.WP = { $, $$, esc, peso, icon, art, state: () => state, save, session, requireAuth, signIn, signOut, mount, refreshBadge, modal, toast, dropdown, quickSearch,

    packages, pkgStatus, pkgById, fmtDate, fmtRange, bookings, bookingById, pendingCount, bookingRules, timeTone, fmtLeft, passengers, logAdd, ago, catOf, BASE_PKGS };

})();

