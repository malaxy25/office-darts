/* global Darts */
(function () {
  'use strict';

  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---- Speicher (nur auf diesem Gerät) ----

  const KEY = 'officeDarts.v1';
  const KEY_GAME = 'officeDarts.current';
  const KEY_BACKUP = 'officeDarts.lastBackup';
  // Zugang zur Datenbank – bewusst nicht in db, damit er nicht in der Sicherungsdatei landet.
  const KEY_CLOUD = 'officeDarts.cloud';

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function save(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* voll oder gesperrt – weiterspielen geht trotzdem */ }
  }

  let db = load(KEY, { players: [], games: [] });
  let game = load(KEY_GAME, null);
  // Fingerabdruck des zuletzt gespeicherten Stands: saveDb() stempelt damit geänderte Datensätze und legt für
  // entfernte einen Grabstein an – so kann der Abgleich mit der Datenbank die Stände mehrerer Geräte zusammenführen.
  let shadow = Darts.snapshot(db);
  const saveDb = () => { shadow = Darts.stamp(db, shadow, Date.now()); save(KEY, db); cloudChanged(); };
  let wakeLock = null, wakeIdle = null, wakeAsking = false;   // Bildschirm wach halten, siehe unten
  const WAKE_IDLE_MS = 10 * 60 * 1000;
  const saveGame = () => { save(KEY_GAME, game); keepAwake(); };

  // Einstellungen liegen in db und kommen so mit in die Sicherung.
  const DEFAULTS = {
    name: 'Office Darts',
    banner: 'Spielzeit ist keine Arbeitszeit – bitte als Pause erfassen.',
    mode: '301',
    out: 'single',
  };
  const setting = k => db.settings && k in db.settings ? db.settings[k] : DEFAULTS[k];

  const activePlayers = () => db.players.filter(p => !p.deleted);
  // Turnierspiele zählen nur, wenn beim Start so gewählt (sonst ranked: false).
  // Annullierte Spiele (Admin, «Letzte Spiele») zählen nirgends mehr, bleiben aber sichtbar.
  const rankedGames = () => db.games.filter(g => g.ranked !== false && !g.annulled);
  const tourneys = () => db.tournaments || (db.tournaments = []);
  const playerName = id => (db.players.find(p => p.id === id) || { name: '?' }).name;

  // ---- Ansichten ----

  function show(view) {
    if (view === 'settings' && !isAdmin()) { requireAdmin(() => show('settings')); return; }
    $$('.tabs button[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    const id = view === 'play' ? (game ? 'view-play' : 'view-setup') : 'view-' + view;
    $$('main.view').forEach(m => { m.hidden = m.id !== id; });
    document.body.classList.toggle('playing', id === 'view-play');
    $('#btn-abort').hidden = id !== 'view-play';
    if (id === 'view-setup') renderSetup();
    if (id === 'view-play') renderPlay();
    if (view === 'tourney') renderTourney();
    if (view === 'ranking') renderRanking();
    if (view === 'players') renderPlayers();
    if (view === 'settings') { renderSettings(); renderRecent(); }
    fitTabs();
  }
  $$('.tabs button[data-view]').forEach(b => b.addEventListener('click', () => {
    closeMore();
    if (b.dataset.view === 'tourney') tViewing = null;   // Reiter zeigt immer das aktuelle Turnier
    show(b.dataset.view);
  }));

  // Reiter, die nicht in die Zeile passen, wandern von rechts her ins ☰-Menü.
  function fitTabs() {
    const nav = $('.tabs'), more = $('#more'), menu = $('#more-menu');
    [...menu.children].forEach(b => nav.insertBefore(b, $('#btn-abort')));
    more.hidden = true;
    nav.classList.remove('no-brand');
    const tabs = $$('.tabs > button[data-view]');
    for (let i = tabs.length - 1; i > 0 && nav.scrollWidth > nav.clientWidth; i--) {
      more.hidden = false;
      menu.prepend(tabs[i]);
    }
    if (nav.scrollWidth > nav.clientWidth) nav.classList.add('no-brand');
    $('#btn-more').classList.toggle('active', !!menu.querySelector('.active'));
  }
  function closeMore() {
    $('#more-menu').hidden = true;
    $('#btn-more').setAttribute('aria-expanded', 'false');
  }
  $('#btn-more').addEventListener('click', e => {
    e.stopPropagation();
    const open = $('#more-menu').hidden;
    $('#more-menu').hidden = !open;
    $('#btn-more').setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', e => { if (!$('#more').contains(e.target)) closeMore(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMore(); });
  addEventListener('resize', fitTabs);

  // ---- Neues Spiel ----

  let picked = [];

  function renderSetup() {
    const players = activePlayers();
    picked = picked.filter(id => players.some(p => p.id === id));
    $('#setup-empty').hidden = players.length > 0;
    // Wer als Erstes gewählt ist, sieht, gegen wen ein Spiel diesen Monat einen Vernetzungspunkt bringt.
    const month = Darts.monthOf(new Date());
    const counts = Darts.pairCounts(rankedGames().filter(g => Darts.monthOf(g.date) === month));
    const me = picked[0];
    const bonus = id => Darts.meetPoints(counts[Darts.pairKey(me, id)] || 0);
    $('#setup-players').innerHTML = players.map(p => {
      const i = picked.indexOf(p.id);
      let badge = '';
      if (me && i < 0) {
        if (bonus(p.id)) badge = '<span class="badge best">★</span>';
      }
      return `<button data-id="${esc(p.id)}" class="${i >= 0 ? 'on' : ''}">` +
        (i >= 0 ? `<span class="order">${i + 1}</span>` : '') + esc(p.name) + badge + '</button>';
    }).join('');
    $('#setup-hint').textContent = me
      ? `★ = diesen Monat noch nicht gegen ${playerName(me)} gespielt: gibt einen Punkt in «Vernetzung».`
      : 'Spielende in Wurfreihenfolge antippen (2–4).';
    $('#setup-start').disabled = picked.length < 2;
    const days = backupDue();
    $('#setup-backup').hidden = days === null;
    if (days !== null) $('#setup-backup').textContent = backupText(days) + ' – unter «Einstellungen» sichern.';
  }

  $('#setup-players').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = b.dataset.id;
    if (picked.includes(id)) picked = picked.filter(x => x !== id);
    else if (picked.length < 4) picked.push(id);
    renderSetup();
  });

  // Spielarten: 'x01' (501/301), 'cricket', 'clock' (Around the Clock).
  const MODE_NAMES = { cricket: 'Cricket', clock: 'Around the Clock' };
  const isX01 = g => !g.mode || g.mode === 'x01';
  const settingsOf = g => ({ mode: g.mode || 'x01', start: g.start, doubleOut: g.doubleOut });

  // tour: { id, match } bei einem Turnierspiel, sonst leer.
  function startGame(players, s, tour) {
    game = {
      id: uid(),
      mode: s.mode,
      start: s.start,
      doubleOut: s.doubleOut,
      players,
      thrown: players.map(() => 0),   // gezählte Pfeile
      current: 0,
      darts: [],
      startedAt: new Date().toISOString(),
      tournament: tour || null,
    };
    if (s.mode === 'cricket') {
      game.marks = players.map(() => Darts.CRICKET.map(() => 0));
      game.points = players.map(() => 0);
    } else if (s.mode === 'clock') {
      game.pos = players.map(() => 0);  // Index des nächsten Ziels
    } else {
      game.rest = players.map(() => s.start);
      game.scored = players.map(() => 0);  // erzielte Punkte
    }
    saveGame();
    show('play');
  }

  const setupMode = () => {
    const v = $('#setup-mode').value;
    return MODE_NAMES[v] ? v : 'x01';
  };
  $('#setup-mode').addEventListener('change', () => {
    $('#setup-out-label').hidden = setupMode() !== 'x01';
  });

  $('#setup-start').addEventListener('click', () => {
    const mode = setupMode();
    startGame(picked.slice(), {
      mode,
      start: mode === 'x01' ? Number($('#setup-mode').value) : 0,
      doubleOut: $('#setup-out').value === 'double',
    });
  });

  // ---- Scheibe ----

  const SVG = 'http://www.w3.org/2000/svg';
  const board = $('#board');

  function pt(r, deg) {
    const a = deg * Math.PI / 180;
    return [r * Math.sin(a), -r * Math.cos(a)];
  }
  function sector(r1, r2, a1, a2) {
    const [x1, y1] = pt(r2, a1), [x2, y2] = pt(r2, a2), [x3, y3] = pt(r1, a2), [x4, y4] = pt(r1, a1);
    return `M${x1},${y1}A${r2},${r2} 0 0 1 ${x2},${y2}L${x3},${y3}A${r1},${r1} 0 0 0 ${x4},${y4}Z`;
  }
  function el(tag, attrs, parent) {
    const n = document.createElementNS(SVG, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function drawBoard() {
    const R = Darts.RINGS;
    const css = getComputedStyle(document.documentElement);
    const c = name => css.getPropertyValue(name).trim();
    el('circle', { r: R.numbers, fill: '#0c0c0c', class: 'seg' }, board);
    Darts.SEGMENTS.forEach((n, i) => {
      const a1 = i * 18 - 9, a2 = a1 + 18;
      const dark = i % 2 === 0;
      const plain = dark ? c('--board-dark') : c('--board-light');
      const ring = dark ? c('--board-red') : c('--board-green');
      el('path', { d: sector(R.bullOut, R.tripleIn, a1, a2), fill: plain, class: 'seg', 'data-v': n }, board);
      el('path', { d: sector(R.tripleIn, R.tripleOut, a1, a2), fill: ring, class: 'seg', 'data-v': n }, board);
      el('path', { d: sector(R.tripleOut, R.doubleIn, a1, a2), fill: plain, class: 'seg', 'data-v': n }, board);
      el('path', { d: sector(R.doubleIn, R.doubleOut, a1, a2), fill: ring, class: 'seg', 'data-v': n }, board);
      const [x, y] = pt((R.doubleOut + R.numbers) / 2, i * 18);
      el('text', { x, y, class: 'num', 'data-v': n }, board).textContent = n;
    });
    el('circle', { r: R.bullOut, fill: c('--board-green'), class: 'seg', 'data-v': 25 }, board);
    el('circle', { r: R.bullIn, fill: c('--board-red'), class: 'seg', 'data-v': 25 }, board);
    for (const r of [R.bullIn, R.bullOut, R.tripleIn, R.tripleOut, R.doubleIn, R.doubleOut]) {
      el('circle', { r, class: 'wire' }, board);
    }
    for (let i = 0; i < 20; i++) {
      const [x1, y1] = pt(R.bullOut, i * 18 - 9), [x2, y2] = pt(R.doubleOut, i * 18 - 9);
      el('line', { x1, y1, x2, y2, class: 'wire' }, board);
    }
    el('g', { id: 'marks' }, board);
  }

  function boardPoint(e) {
    const p = board.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    return p.matrixTransform(board.getScreenCTM().inverse());
  }

  board.addEventListener('click', e => {
    if (!game) return;
    const { x, y } = boardPoint(e);
    const h = Darts.hitAt(x, y);
    if (editing >= 0 && game.darts[editing]) {
      // Angetippter Pfeil: das neue Feld ersetzt ihn (auch andere Zahl, nicht nur S/D/T).
      game.darts[editing] = { ...h, x: Math.round(x), y: Math.round(y) };
      editing = -1;
      game.darts = game.darts.slice(0, result().used);
      saveGame();
      renderPlay();
    } else {
      if (turnClosed()) return;
      addDart({ ...h, x: Math.round(x), y: Math.round(y) });
    }
    const f = el('circle', { cx: x, cy: y, r: 26, fill: '#fff', class: 'flash' }, board);
    setTimeout(() => f.remove(), 400);
  });

  // ---- Laufendes Spiel ----

  // Wertet die Pfeile der laufenden Aufnahme aus. Immer dabei: used (gezählte Pfeile), win.
  function result() {
    const p = game.current;
    if (game.mode === 'cricket') return Darts.applyCricket(game.marks, game.points, p, game.darts);
    if (game.mode === 'clock') return Darts.applyClock(game.pos[p], game.darts);
    const r = Darts.applyTurn(game.rest[p], game.darts, game.doubleOut);
    r.win = r.checkout;
    return r;
  }
  const turnClosed = () => {
    const r = result();
    return game.darts.length >= 3 || r.bust || r.win;
  };

  function addDart(d) {
    game.darts.push(d);
    saveGame();
    renderPlay();
    dartSound();
  }

  // Ton zum eben erfassten Pfeil (nur das wichtigste Ereignis). Der Sieg tönt erst beim Bestätigen.
  function dartSound() {
    const r = result(), ds = game.darts, n = ds.length;
    if (r.win) return;
    if (r.bust) { Sound.play('bust'); return; }
    if (isX01(game) && n === 3) {
      const pts = ds.reduce((s, d) => s + d.points, 0);
      if (pts === 180) { Sound.play('max'); return; }
      if (pts >= 100) { Sound.play('ton'); return; }
    }
    if (ds[n - 1].value === 0) Sound.play(n === 3 && ds.every(d => d.value === 0) ? 'miss3' : 'miss');
  }

  $('#btn-miss').addEventListener('click', () => {
    if (game && !turnClosed()) addDart({ ...Darts.MISS });
  });
  // Rückgängig: erst die Pfeile der laufenden Aufnahme, dann ganze Aufnahmen zurück (über den Spielerwechsel hinaus).
  $('#btn-undo').addEventListener('click', () => {
    if (!game) return;
    editing = -1;
    if (game.darts.length) {
      game.darts.pop();
    } else if (game.history && game.history.length) {
      const history = game.history.slice();
      game = { ...history.pop(), history };
    } else return;
    saveGame();
    renderPlay();
  });

  // Pfeil antippen → Feld korrigieren (Single/Double/Triple oder 0).
  let editing = -1;
  $('#darts').addEventListener('click', e => {
    const b = e.target.closest('[data-i]');
    if (b) {
      const i = Number(b.dataset.i);
      editing = editing === i ? -1 : i;
      renderPlay();
      return;
    }
    const m = e.target.closest('[data-mult]');
    if (m && editing >= 0) {
      const d = game.darts[editing];
      const mult = Number(m.dataset.mult);
      const fixed = mult === 0 ? { ...Darts.MISS } : Darts.hit(d.value || 20, d.value === 25 ? Math.min(mult, 2) : mult);
      // Markierung auf der Scheibe ins korrigierte Feld verschieben.
      game.darts[editing] = { ...fixed, ...Darts.positionFor(fixed, d.x, d.y) };
      editing = -1;
      game.darts = game.darts.slice(0, result().used);
      saveGame();
      renderPlay();
    }
  });

  $('#btn-confirm').addEventListener('click', () => {
    if (!game) return;
    const before = JSON.parse(JSON.stringify(game));
    const r = result();
    const p = game.current;
    game.thrown[p] += r.used;
    if (game.mode === 'cricket') {
      game.marks = r.marks;
      game.points = r.points;
    } else if (game.mode === 'clock') {
      game.pos[p] = r.pos;
    } else if (!r.bust) {
      game.scored[p] += game.rest[p] - r.remaining;
      game.rest[p] = r.remaining;
    }
    // Stand vor dieser Aufnahme (mit ihren Pfeilen) für «Rückgängig» nach dem Wechsel; die letzten 30 genügen.
    const snap = { ...before };
    delete snap.history;
    game.history = (before.history || []).concat([snap]).slice(-30);
    game.darts = [];
    editing = -1;
    if (r.win) {
      finishGame(game.players[p], before);
      return;
    }
    game.current = (p + 1) % game.players.length;
    saveGame();
    renderPlay();
  });

  $('#btn-abort').addEventListener('click', e => {
    const b = e.currentTarget;
    if (b.dataset.armed) {
      game = null;
      saveGame();
      delete b.dataset.armed;
      b.textContent = 'Spiel abbrechen';
      show('play');
    } else {
      b.dataset.armed = '1';
      b.textContent = 'Wirklich abbrechen? Nochmals tippen.';
      fitTabs();
      setTimeout(() => { delete b.dataset.armed; b.textContent = 'Spiel abbrechen'; fitTabs(); }, 4000);
    }
  });

  const avg = i => game.thrown[i] ? (game.scored[i] / game.thrown[i] * 3).toFixed(1) : '–';
  const target = pos => pos >= Darts.CLOCK.length ? '✓' : Darts.CLOCK[pos] === 25 ? 'Bull' : Darts.CLOCK[pos];
  const sum = a => a.reduce((s, n) => s + n, 0);

  function scoreCard(i, p, sub, pts) {
    return `<div class="score ${i === p ? 'current' : ''}"><span class="name">${esc(playerName(game.players[i]))}` +
      `<span class="avg">${esc(sub)}</span></span><span class="pts">${esc(pts)}</span></div>`;
  }

  // Cricket: Felder als Zeilen, Spielende als Spalten. / = 1 Treffer, ✕ = 2, eingekreist = geschlossen.
  function cricketTable(p, r) {
    const sym = n => n === 0 ? '' : n === 1 ? '/' : n === 2 ? '✕' : '<span class="closed">✕</span>';
    const cls = i => i === p ? 'current' : '';
    let html = '<table class="cricket"><tr><th></th>' +
      game.players.map((id, i) => `<th class="${cls(i)}">${esc(playerName(id))}</th>`).join('') + '</tr>';
    html += '<tr class="total"><td></td>' + r.points.map((n, i) => `<td class="${cls(i)}">${n}</td>`).join('') + '</tr>';
    Darts.CRICKET.forEach((v, k) => {
      const done = r.marks.every(row => row[k] === 3);
      html += `<tr class="${done ? 'done' : ''}"><td class="field">${v === 25 ? 'Bull' : v}</td>` +
        r.marks.map((row, i) => `<td class="${cls(i)}">${sym(row[k])}</td>`).join('') + '</tr>';
    });
    return html + '</table>';
  }

  function renderScores(p, r) {
    let html;
    if (game.mode === 'cricket') {
      html = cricketTable(p, r);
    } else if (game.mode === 'clock') {
      html = game.players.map((id, i) => scoreCard(i, p, 'Ziel', target(i === p ? r.pos : game.pos[i]))).join('');
    } else {
      html = game.players.map((id, i) => scoreCard(i, p, `Ø ${avg(i)}`, i === p && !r.bust ? r.remaining : game.rest[i])).join('');
    }
    $('#scores').innerHTML = html;
    $('#scores').classList.toggle('has-table', game.mode === 'cricket');
  }

  function turnText(p, r, closed) {
    const n = game.darts.length;
    if (game.mode === 'cricket') {
      if (r.win) return 'Gewonnen! 🎯';
      if (!n) return 'Es zählen 15–20 und Bull.';
      const gained = r.points[p] - game.points[p];
      return `Aufnahme: ${sum(r.marks[p]) - sum(game.marks[p])} Treffer` + (gained ? ` · +${gained} Punkte` : '');
    }
    if (game.mode === 'clock') {
      if (r.win) return 'Durch! 🎯';
      return `Ziel: ${target(r.pos)}` + (n ? ` · Aufnahme: ${r.pos - game.pos[p]} Treffer` : '');
    }
    if (r.bust) return 'Überworfen – die Aufnahme zählt nicht.';
    if (r.checkout) return 'Ausgecheckt! 🎯';
    const pts = game.darts.reduce((s, d) => s + d.points, 0);
    const hint = Darts.checkoutHint(r.remaining, 3 - n, game.doubleOut);
    return (n ? `Aufnahme: ${pts}` : '') +
      (hint && !closed ? `${n ? ' · ' : ''}Finish: ${hint.map(h => h.label).join(' – ')}` : '');
  }

  // Felder, die gerade nichts bringen, abdunkeln: bei Around the Clock alles ausser dem Ziel,
  // bei Cricket 1–14 und was alle geschlossen haben.
  function highlightBoard(r) {
    let active = null;
    if (game.mode === 'clock') active = r.win ? [] : [Darts.CLOCK[r.pos]];
    else if (game.mode === 'cricket') active = Darts.CRICKET.filter((v, k) => !r.marks.every(row => row[k] === 3));
    $$('#board [data-v]').forEach(s => {
      s.classList.toggle('dim', active !== null && active.indexOf(Number(s.getAttribute('data-v'))) < 0);
    });
  }

  function renderPlay() {
    if (!game) return;
    const p = game.current;
    const r = result();
    const closed = game.darts.length >= 3 || r.bust || r.win;

    renderScores(p, r);

    $('#turn-name').textContent = playerName(game.players[p]);
    $('#turn-rest').textContent = game.mode === 'cricket' ? r.points[p]
      : game.mode === 'clock' ? target(r.pos)
      : r.bust ? game.rest[p] : r.remaining;

    let html = '';
    for (let i = 0; i < 3; i++) {
      const d = game.darts[i];
      if (d) {
        html += `<button class="dart ${r.bust && i === r.used - 1 ? 'void' : ''}" data-i="${i}">` +
          esc(d.label) + (isX01(game) ? `<small>${esc(d.points)}</small>` : '') + '</button>';
      } else {
        html += `<div class="dart button empty">${i + 1}</div>`;
      }
    }
    if (editing >= 0 && game.darts[editing]) {
      const v = game.darts[editing].value;
      html += '<div class="mult-pick">' +
        (v === 25
          ? '<button data-mult="1">25</button><button data-mult="2">Bull</button>'
          : `<button data-mult="1">${v || 20}</button><button data-mult="2">D${v || 20}</button><button data-mult="3">T${v || 20}</button>`) +
        '<button data-mult="0">Daneben</button></div>';
    }
    $('#darts').innerHTML = html;

    const info = $('#turn-info');
    info.className = 'turn-info';
    if (r.bust) info.classList.add('bust');
    else if (r.win) info.classList.add('win');
    info.textContent = turnText(p, r, closed);

    $('#btn-confirm').disabled = !closed;
    $('#btn-confirm').textContent = r.win ? 'Sieg bestätigen' : 'Bestätigen – nächste Person';
    $('#btn-miss').disabled = closed;
    const prev = !game.darts.length && game.history && game.history.length && game.history[game.history.length - 1];
    $('#btn-undo').disabled = !game.darts.length && !prev;
    $('#btn-undo').textContent = prev ? '↶ ' + playerName(prev.players[prev.current]) : 'Rückgängig';
    $('#btn-undo').title = prev ? `Zurück zur letzten Aufnahme von ${playerName(prev.players[prev.current])}` : '';
    renderSoundToggle();
    if (editing >= 0 && game.darts[editing]) {
      info.className = 'turn-info';
      info.textContent = `Pfeil ${editing + 1}: Feld wählen oder auf der Scheibe neu antippen.`;
    }

    highlightBoard(r);

    const marks = $('#marks');
    marks.innerHTML = '';
    game.darts.forEach((d, i) => {
      if (d.x === undefined) return;
      const g = el('g', { class: 'mark' }, marks);
      el('circle', { cx: d.x, cy: d.y, r: 11 }, g);
      el('text', { x: d.x, y: d.y }, g).textContent = i + 1;
    });
  }

  // Spieldauer fürs Siegerfenster: «45 s», «7:05 min», «1:02 h»
  function fmtDuration(secs) {
    const s = Math.max(0, Math.round(secs || 0));
    if (s < 60) return `${s} s`;
    const pad = n => String(n).padStart(2, '0');
    if (s < 3600) return `${Math.floor(s / 60)}:${pad(s % 60)} min`;
    return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)} h`;
  }

  // before: das Spiel vor der letzten Aufnahme – für «Zurück ins Spiel», falls falsch erfasst.
  function finishGame(winner, before) {
    Sound.play('win');
    const g = game;
    const i = g.players.indexOf(winner);
    const x01 = isX01(g);
    const entry = {
      id: g.id,
      date: new Date().toISOString(),
      mode: x01 ? String(g.start) + (g.doubleOut ? '' : ' SO') : MODE_NAMES[g.mode],
      players: g.players,
      winner,
      darts: g.thrown,
      secs: Math.round((Date.now() - Date.parse(g.startedAt)) / 1000),   // für die Plausibilität
    };
    if (x01) entry.avg = g.players.map((_, j) => Number((g.thrown[j] ? g.scored[j] / g.thrown[j] * 3 : 0).toFixed(1)));
    if (g.mode === 'cricket') entry.points = g.points;
    const tour = recordTourneyGame(g, winner, entry);
    db.games.push(entry);
    saveDb();
    game = null;
    saveGame();
    const champion = tour && tour.done && (Darts.findMatch(tour, g.tournament.match) || {}).kind === 'final';
    $('#win-title').textContent = champion
      ? `${playerName(winner)} gewinnt das Turnier! 🏆`
      : `${playerName(winner)} gewinnt!`;
    $('#win-text').textContent = `${g.thrown[i]} Pfeile` +
      (x01 ? ` · Ø ${(g.scored[i] / g.thrown[i] * 3).toFixed(1)} pro Aufnahme` : '') +
      (g.mode === 'cricket' ? ` · ${g.points[i]} Punkte` : '') +
      (tour ? ` · Turnier «${tour.name}»` : '') +
      ` · Dauer ${fmtDuration(entry.secs)}`;
    $('#win-rematch').hidden = !!tour;
    $('#win-new').textContent = tour ? 'Zum Turnier' : 'Neues Spiel';
    $('#win').hidden = false;
    $('#win-rematch').onclick = () => {
      $('#win').hidden = true;
      // Revanche: Reihenfolge rotiert, damit jemand anderes beginnt.
      startGame(g.players.slice(1).concat(g.players[0]), settingsOf(g));
    };
    $('#win-back').onclick = () => {
      $('#win').hidden = true;
      db.games = db.games.filter(x => x.id !== g.id);
      const tt = tour && tourneys().find(x => x.id === tour.id);   // db kann inzwischen abgeglichen sein
      if (tt) Darts.tourneyUndo(tt, g.tournament.match);
      saveDb();
      game = before;
      saveGame();
      show('play');
    };
    $('#win-new').onclick = () => {
      $('#win').hidden = true;
      picked = [];
      tViewing = null;
      show(tour ? 'tourney' : 'play');
    };
  }

  // ---- Turnier ----

  // Angezeigt wird das laufende oder das zuletzt beendete Turnier, bis jemand «Neues Turnier» tippt.
  // Mit tViewing lässt sich jedes frühere Turnier anzeigen.
  let tViewing = null;
  function currentTourney() {
    const ts = tourneys();
    if (tViewing) {
      const v = ts.find(x => x.id === tViewing);
      if (v) return v;
      tViewing = null;
    }
    const t = ts[ts.length - 1];
    return t && !t.dismissed ? t : null;
  }

  const tourneyMode = t => (t.mode === 'x01' ? t.start + (t.doubleOut ? ' Double-Out' : ' Single-Out') : MODE_NAMES[t.mode]);

  // Resultat pro Person für den Plan: Rest (mit Durchschnitt) bzw. Punkte bzw. erreichtes Ziel.
  function matchScore(g, j) {
    if (g.mode === 'cricket') return { main: g.points[j] };
    if (g.mode === 'clock') return { main: target(g.pos[j]) };
    return { main: g.rest[j], sub: g.thrown[j] ? 'Ø ' + (g.scored[j] / g.thrown[j] * 3).toFixed(1) : '' };
  }

  // Trägt ein beendetes Turnierspiel ein. Ergebnis: das Turnier oder null.
  function recordTourneyGame(g, winner, entry) {
    if (!g.tournament) return null;
    const t = tourneys().find(x => x.id === g.tournament.id);
    if (!t) return null;   // Turnier inzwischen abgebrochen
    try {
      const m = Darts.tourneyResult(t, g.tournament.match, winner, Math.random);
      m.gameId = g.id;
      m.score = {};
      g.players.forEach((id, j) => { m.score[id] = matchScore(g, j); });
    } catch (err) {
      return null;         // z. B. inzwischen kampflos entschieden
    }
    entry.tournament = t.id;
    if (!t.ranked) entry.ranked = false;
    return t;
  }

  let tPicked = [];
  let tSelected = null;   // angetipptes offenes Spiel

  function renderTourney() {
    const t = currentTourney();
    $('#tourney-setup').hidden = !!t;
    $('#tourney-run').hidden = !t;
    if (t) renderBracket(t);
    else renderTourneySetup();
    renderTourneyTiles(t);
  }

  // Eine Kachel pro Turnier, neueste zuerst; das angezeigte fehlt.
  function renderTourneyTiles(shown) {
    const list = tourneys().filter(t => t !== shown).slice().reverse();
    $('#tourney-list').hidden = !list.length;
    $('#tl-tiles').innerHTML = list.map(t => {
      const p = Darts.tourneyPodium(t);
      const state = p
        ? `<span class="tl-win">🏆 ${esc(playerName(p[0]))}</span>`
        : `<span class="tl-live">läuft · ${Darts.roundName(t.rounds[t.rounds.length - 1].size)}</span>`;
      return `<button class="tile" data-tourney="${esc(t.id)}"><b>${esc(t.name)}</b>` +
        `<span class="hint">${new Date(t.date).toLocaleDateString('de-CH')} · ${esc(tourneyMode(t))} · ${Number(t.players.length)} Personen</span>` +
        state + '</button>';
    }).join('');
  }

  $('#tl-tiles').addEventListener('click', e => {
    const b = e.target.closest('[data-tourney]');
    if (!b) return;
    openTourney(b.dataset.tourney);
  });

  function openTourney(id) {
    const ts = tourneys();
    const last = ts[ts.length - 1];
    // Das laufende Turnier ist ohnehin die Standardansicht.
    tViewing = last && last.id === id && !last.dismissed ? null : id;
    tSelected = null;
    show('tourney');
    window.scrollTo(0, 0);
  }

  const defaultTourneyName = () => 'Turnier ' + new Date().toLocaleDateString('de-CH');

  function renderTourneySetup() {
    const players = activePlayers();
    tPicked = tPicked.filter(id => players.some(p => p.id === id));
    $('#ts-players').innerHTML = players.map(p =>
      `<button data-id="${esc(p.id)}" class="${tPicked.indexOf(p.id) >= 0 ? 'on' : ''}">${esc(p.name)}</button>`).join('') ||
      '<p class="hint">Noch niemand erfasst – unter «Spielende» Namen hinzufügen.</p>';
    const n = tPicked.length;
    $('#ts-hint').textContent = n < 3
      ? 'Wer macht mit? Antippen (mindestens 3).'
      : `${n} dabei · Start im ${Darts.roundName(n)}: ${Math.floor(n / 2)} Spiele` +
        (n % 2 ? ' und 1 Freilos' : '') + ` · insgesamt ${Darts.tourneyGames(n)} Spiele` +
        (Darts.tourneyGamesAll(n) > Darts.tourneyGames(n) ? `, mit allen Platzierungsspielen ${Darts.tourneyGamesAll(n)}` : '');
    $('#ts-name').placeholder = defaultTourneyName();
    $('#ts-out-label').hidden = !!MODE_NAMES[$('#ts-mode').value];
    $('#ts-start').disabled = n < 3;
  }

  $('#ts-players').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const id = b.dataset.id;
    tPicked = tPicked.indexOf(id) >= 0 ? tPicked.filter(x => x !== id) : tPicked.concat([id]);
    renderTourneySetup();
  });
  $('#ts-mode').addEventListener('change', renderTourneySetup);

  $('#ts-start').addEventListener('click', () => {
    const v = $('#ts-mode').value;
    const x01 = !MODE_NAMES[v];
    const t = {
      id: uid(),
      name: $('#ts-name').value.trim() || defaultTourneyName(),
      date: new Date().toISOString(),
      mode: x01 ? 'x01' : v,
      start: x01 ? Number(v) : 0,
      doubleOut: x01 && $('#ts-out').value === 'double',
      ranked: $('#ts-ranked').checked,
      byeBy: $('#ts-bye').value === 'lot' ? 'lot' : 'quiz',
    };
    Darts.tourneyStart(t, tPicked.slice(), Math.random);
    tourneys().push(t);
    tPicked = [];
    tSelected = null;
    $('#ts-name').value = '';
    $('#ts-ranked').checked = false;
    saveDb();
    renderTourney();
  });

  const runningMatch = t => (game && game.tournament && game.tournament.id === t.id ? game.tournament.match : null);

  function sideHtml(m, id) {
    const s = m.score && m.score[id];
    const cls = !m.winner ? '' : m.winner === id ? 'win' : 'lose';
    let sc = '';
    if (s) sc = esc(s.main) + (s.sub ? `<small>${esc(s.sub)}</small>` : '');
    else if (m.walkover) sc = m.winner === id ? 'weiter' : 'w.o.';
    return `<div class="side ${cls}"><span class="who">${esc(playerName(id))}</span><span class="sc">${sc}</span></div>`;
  }

  // Vorschlag fürs nächste Spiel: das nächste offene im Hauptstrang. Platzierungsspiele sind freiwillig.
  function nextMatch(t) {
    if (t.done) return null;
    const run = runningMatch(t);
    return t.rounds[t.rounds.length - 1].matches.find(m => !m.winner && m.id !== run) || null;
  }

  function matchHtml(t, m, live, next) {
    const open = live && !m.winner;
    const running = runningMatch(t) === m.id;
    const isNext = open && !running && next && next.id === m.id;
    const cls = ['match', m.winner ? 'done' : open ? 'open' : '', running ? 'running' : '', isNext ? 'next' : '',
      m.id === tSelected ? 'selected' : ''].join(' ');
    const label = m.kind === 'third' ? 'Platz 3' : m.kind === 'final' ? 'Final' : '';
    const note = running ? 'läuft' : m.walkover ? 'kampflos' : isNext ? 'als Nächstes' : open ? 'antippen' : '';
    const inner = (label ? `<div class="mlabel">${label}</div>` : '') + sideHtml(m, m.a) + sideHtml(m, m.b) +
      (note ? `<div class="mnote">${note}</div>` : '');
    return open
      ? `<button class="${cls}" data-match="${esc(m.id)}">${inner}</button>`
      : `<div class="${cls}">${inner}</div>`;
  }

  const emptyMatch = label => `<div class="match empty">${label ? `<div class="mlabel">${label}</div>` : ''}` +
    '<div class="side">?</div><div class="side">?</div></div>';
  const emptyRound = size => {
    let ms = '';
    for (let k = 0; k < Math.floor(size / 2); k++) ms += emptyMatch('');
    if (size % 2) ms += '<div class="match empty bye"><div class="side"><span class="who">?</span><span class="sc">Freilos</span></div></div>';
    return ms;
  };
  const byeHtml = r => (r.bye ? `<div class="match bye"><div class="side win"><span class="who">${esc(playerName(r.bye))}</span>` +
    '<span class="sc">Freilos</span></div></div>' : '');
  const guessCard = (t, place) => `<button class="match open guess" data-guess="${Number(place)}"><div class="side">` +
    '<span class="who">🎯 Freilos</span><span class="sc">Schätzfrage</span></div><div class="mnote">antippen, danach wird ausgelost</div></button>';
  const roundHtml = (t, r, place, live, next) => (r.pool
    ? guessCard(t, place) + emptyRound(r.size - 1)
    : r.matches.map(m => matchHtml(t, m, live, next)).join('') + byeHtml(r));
  const placeRange = (p, size) => (size === 2 ? `um Platz ${p}` : `um Platz ${p}–${p + size - 1}`);
  const placeText = p => (p.from === p.to ? `${p.from}.` : `${p.from}.–${p.to}.`);
  const sideGroups = t => (t.side || []).slice().sort((x, y) => x.place - y.place);
  const sideOpen = t => sideGroups(t).reduce((n, s) => n + s.rounds[s.rounds.length - 1].matches.filter(m => !m.winner).length, 0);

  // Eine Gruppe Platzierungsspiele als eigene Zeile: ausgeloste Runden, danach die offenen als Platzhalter.
  function groupHtml(t, s) {
    let html = s.rounds.map((r, i) => {
      const live = i === s.rounds.length - 1;
      return `<div class="round ${live && (r.pool || !r.matches.every(m => m.winner)) ? 'live' : ''}"><h3>${placeRange(s.place, r.size)}</h3>` +
        '<div class="matches">' + roundHtml(t, r, s.place, live, null) + '</div></div>';
    }).join('');
    Darts.tourneyAhead(t, s).forEach(size => {
      html += `<div class="round ahead"><h3>${placeRange(s.place, size)}</h3><div class="matches">${emptyRound(size)}</div></div>`;
    });
    return `<div class="bracket">${html}</div>`;
  }

  function renderBracket(t) {
    const last = t.rounds[t.rounds.length - 1];
    const podium = Darts.tourneyPodium(t);
    $('#tr-title').textContent = t.name;
    $('#tr-info').textContent = `${tourneyMode(t)} · ${t.players.length} Personen · ` +
      (t.ranked ? 'zählt für die Ranglisten' : 'zählt nicht für die Ranglisten');

    // Wo wir stehen
    const mainPlayed = t.rounds.reduce((n, r) => n + r.matches.filter(m => m.winner).length, 0);
    const sidePlayed = sideGroups(t).reduce((n, s) => n + s.rounds.reduce((k, r) => k + r.matches.filter(m => m.winner).length, 0), 0);
    const total = Darts.tourneyGames(t.players.length);
    const openSide = sideOpen(t);
    const sideNote = openSide ? ` · ${openSide} ${openSide === 1 ? 'Platzierungsspiel' : 'Platzierungsspiele'} offen` : '';
    const runId = runningMatch(t);
    const run = runId && Darts.findMatch(t, runId);
    let status;
    if (t.done) status = `Beendet · ${mainPlayed + sidePlayed} Spiele` + sideNote;
    else if (last.pool) {
      status = `Jetzt: ${Darts.roundName(last.size)} · zuerst das Freilos: Schätzfrage · ${mainPlayed} von ${total} gespielt` + sideNote;
    }
    else {
      const open = last.matches.filter(m => !m.winner).length;
      status = `Jetzt: ${Darts.roundName(last.size)} · noch ${open} ${open === 1 ? 'Spiel' : 'Spiele'} in dieser Runde · ` +
        `${mainPlayed} von ${total} gespielt` + sideNote +
        (run ? ` · läuft: ${playerName(run.a)} – ${playerName(run.b)}` : ' · offenes Spiel antippen');
    }
    $('#tr-status').textContent = status;
    $('#tr-status').style.setProperty('--done', Math.round(mainPlayed / total * 100) + '%');

    $('#tr-podium').hidden = !podium;
    if (podium) {
      $('#tr-podium').innerHTML = podium.map((id, i) =>
        `<div class="p${i + 1}"><span>${['🏆 1.', '🥈 2.', '🥉 3.', '4.'][i]}</span><b>${esc(playerName(id))}</b></div>`).join('');
    }
    // Plätze hinter dem Podest; wer (noch) nicht um seinen Platz gespielt hat, teilt ihn.
    const rest = podium ? Darts.tourneyPlaces(t).filter(p => p.from > podium.length) : [];
    $('#tr-places').hidden = !rest.length;
    $('#tr-places').innerHTML = rest.map(p =>
      `<span><b>${placeText(p)}</b> ${p.ids.map(id => esc(playerName(id))).join(', ')}</span>`).join('');

    // Plan: ausgeloste Runden, danach die noch offenen als Platzhalter
    const next = nextMatch(t);
    let html = t.rounds.map((r, i) => {
      const live = !t.done && i === t.rounds.length - 1;
      const name = r.matches.length > 1 && r.size === 2 ? 'Finals' : Darts.roundName(r.size);
      return `<div class="round ${live ? 'live' : ''}"><h3>${name}` +
        (live ? '<span class="now">jetzt</span>' : '') + '</h3><div class="matches">' +
        roundHtml(t, r, 1, live, next) + '</div></div>';
    }).join('');
    let prev = last.size;
    Darts.tourneyAhead(t).forEach(size => {
      const ms = size === 2 ? (prev === 4 ? emptyMatch('Platz 3') : '') + emptyMatch('Final') : emptyRound(size);
      html += `<div class="round ahead"><h3>${size === 2 && prev === 4 ? 'Finals' : Darts.roundName(size)}</h3><div class="matches">${ms}</div></div>`;
      prev = size;
    });
    $('#tr-bracket').innerHTML = html;

    const groups = sideGroups(t);
    $('#tr-side').hidden = !groups.length;
    $('#tr-side').innerHTML = groups.length
      ? '<h3>Platzierungsspiele</h3><p class="hint">Freiwillig: Wer verloren hat, spielt hier um die hinteren Plätze. ' +
        'Jedes offene Spiel lässt sich jederzeit antippen – oder liegen lassen und nur den Hauptstrang spielen.</p>' +
        groups.map(s => groupHtml(t, s)).join('')
      : '';

    // Angetipptes Spiel: starten oder kampflos
    const m = tSelected ? Darts.findMatch(t, tSelected) : null;
    const act = $('#tr-action');
    act.hidden = !m || !!m.winner;
    if (!act.hidden) {
      const a = esc(playerName(m.a)), b = esc(playerName(m.b));
      const s = groups.find(x => x.rounds.some(r => r.matches.indexOf(m) >= 0));
      const r = s && s.rounds.find(x => x.matches.indexOf(m) >= 0);
      act.innerHTML = `<p><b>${a}</b> gegen <b>${b}</b>` + (s ? ` · ${placeRange(s.place, r.size)}` : '') +
        ` · ${esc(tourneyMode(t))} · wer beginnt, wird ausgelost</p>` +
        (game
          ? '<p class="hint warn">Es läuft schon ein Spiel – zuerst beenden oder abbrechen.</p>' +
            '<div class="row buttons"><button id="tr-goto" class="primary">Zum laufenden Spiel</button></div>'
          : '<div class="row buttons"><button id="tr-play" class="primary">Spiel starten</button></div>') +
        `<div class="row buttons"><button data-wo="${esc(m.a)}">${a} kampflos weiter</button>` +
        `<button data-wo="${esc(m.b)}">${b} kampflos weiter</button></div>` +
        '<p class="hint">Kampflos nur, wenn jemand nicht antreten kann. Zweimal tippen.</p>';
    }

    renderGuess(t);

    $('#tr-back').hidden = !tViewing;
    $('#tr-new').hidden = !t.done || !!tViewing;
    $('#tr-abort').hidden = t.done;
  }

  // ---- Schätzfrage um das Freilos ----
  // Nur im Speicher: Wird die App mittendrin neu geladen, beginnt die Frage neu. Geschätzt wird reihum und verdeckt.
  // guess: { tid, place, size, step: 'intro' | 'ask' | 'result', question, order, values: [{ id, value }], draft, error, result }
  let guess = null;

  const fmtNum = n => (Number.isInteger(n) && n < 10000 ? String(n) : n.toLocaleString('de-CH', { maximumFractionDigits: 6 }));
  const withUnit = (n, q) => fmtNum(n) + (q.unit ? ' ' + q.unit : '');
  const usedQuestions = () => tourneys().reduce((a, t) => a.concat(
    [t.rounds].concat((t.side || []).map(s => s.rounds)).reduce((b, rs) => b.concat(rs.map(r => r.quiz)), [])), []).filter(Boolean);

  function openGuess(t, place) {
    const r = Darts.tourneyPending(t, place);
    if (!r) { guess = null; return; }
    guess = { tid: t.id, place, size: r.size, step: 'intro', values: [], draft: '', error: '', seen: [] };
  }

  // Gehört die offene Frage noch zu dieser Runde? Sonst die des Hauptstrangs zeigen, falls dort eine wartet.
  function syncGuess(t) {
    const r = guess && guess.tid === t.id && Darts.tourneyPending(t, guess.place);
    if (r && r.size === guess.size) return;
    openGuess(t, 1);
  }

  function askQuestion(r) {
    guess.question = Quiz.pick(usedQuestions().concat(guess.seen), Math.random);
    guess.seen.push(guess.question.id);
    guess.order = r.cands.slice().sort(() => Math.random() - .5);
    guess.values = [];
    guess.draft = guess.error = '';
    guess.step = 'ask';
  }

  function renderGuess(t) {
    syncGuess(t);
    const box = $('#tr-guess');
    box.hidden = !guess;
    if (!guess) { box.innerHTML = ''; return; }
    const r = Darts.tourneyPending(t, guess.place);
    const names = ids => ids.map(id => esc(playerName(id))).join(', ');
    const q = guess.question;
    let html = `<h3>🎯 Wer bekommt das Freilos?${guess.place > 1 ? ` <small>${placeRange(guess.place, r.size)}</small>` : ''}</h3>`;
    if (guess.step === 'intro') {
      html += `<p>Eine Schätzfrage entscheidet: Wer am nächsten liegt, kommt ohne Spiel weiter. Es schätzen: <b>${names(r.cands)}</b>.</p>` +
        (r.cands.length < r.pool.length ? '<p class="hint">Die anderen hatten schon ein Freilos.</p>' : '') +
        '<div class="row buttons"><button data-g="ask" class="primary">Frage zeigen</button><button data-g="lot">Lieber auslosen</button></div>';
    } else if (guess.step === 'ask') {
      const who = guess.order[guess.values.length];
      html += `<p class="gq">${esc(q.q)}</p><p><b>${esc(playerName(who))}</b> schätzt, die anderen schauen weg.</p>` +
        `<form id="g-form" class="row"><label class="grow">Schätzung${q.unit ? ' in ' + esc(q.unit) : ''}` +
        `<input id="g-input" inputmode="decimal" autocomplete="off" maxlength="20" value="${esc(guess.draft)}"></label>` +
        '<button class="primary">OK</button></form>' +
        `<p class="hint warn" role="alert">${esc(guess.error)}</p>` +
        (guess.values.length ? `<p class="hint">Schon geschätzt: ${names(guess.values.map(v => v.id))}</p>` : '') +
        '<div class="row buttons"><button data-g="skip">Schätzt nicht mit</button>' +
        (guess.values.length ? '' : '<button data-g="other">Andere Frage</button>') + '</div>';
    } else {
      const res = guess.result;
      html += `<p class="gq">${esc(q.q)}</p><p class="ga">${esc(withUnit(q.a, q))}</p><p class="hint">${esc(q.fact)}</p>` +
        '<ol class="glist">' + res.list.map(g => `<li class="${g.id === res.winner ? 'win' : ''}"><span>${esc(playerName(g.id))}</span>` +
          `<span>${esc(withUnit(g.value, q))}</span><span class="hint">${g.diff ? 'daneben um ' + esc(fmtNum(Math.round(g.diff * 1e6) / 1e6)) : 'genau!'}</span></li>`).join('') + '</ol>' +
        `<p><b>${esc(playerName(res.winner))}</b> hat das Freilos.${res.tie ? ' Gleichstand, das Los hat entschieden.' : ''}</p>` +
        '<div class="row buttons"><button data-g="done" class="primary">Spiele auslosen</button></div>';
    }
    box.innerHTML = html;
  }

  function addGuess(t, value) {
    guess.values.push({ id: guess.order[guess.values.length], value });
    guess.draft = guess.error = '';
    if (guess.values.length === guess.order.length) {
      guess.result = Quiz.rank(guess.values, guess.question.a, Math.random);
      guess.step = 'result';
    }
    renderBracket(t);
    const inp = $('#g-input');
    if (inp) inp.focus();
  }

  $('#tr-guess').addEventListener('input', e => { if (guess && e.target.id === 'g-input') guess.draft = e.target.value; });
  $('#tr-guess').addEventListener('submit', e => {
    e.preventDefault();
    const t = currentTourney();
    if (!t || !guess || guess.step !== 'ask') return;
    const n = Quiz.parseGuess($('#g-input').value);
    if (n !== null) { addGuess(t, n); return; }
    guess.error = 'Bitte eine Zahl eingeben.';
    renderBracket(t);
    $('#g-input').focus();
  });
  $('#tr-guess').addEventListener('click', e => {
    const b = e.target.closest('[data-g]');
    const t = currentTourney();
    const r = b && t && guess && Darts.tourneyPending(t, guess.place);
    if (!r) return;
    const what = b.dataset.g;
    if (what === 'skip') { addGuess(t, null); return; }
    if (what === 'ask' || what === 'other') {
      askQuestion(r);
      renderBracket(t);
      $('#g-input').focus();
      return;
    }
    const lot = what === 'lot';
    Darts.tourneyBye(t, guess.place, lot ? r.cands[Math.floor(Math.random() * r.cands.length)] : guess.result.winner,
      Math.random, lot ? undefined : guess.question.id);
    guess = null;
    saveDb();
    renderBracket(t);
  });

  $('#tourney-run').addEventListener('click', e => {
    const t = currentTourney();
    if (!t) return;
    const gb = e.target.closest('[data-guess]');
    if (gb) {
      const place = Number(gb.dataset.guess);
      if (!guess || guess.place !== place) openGuess(t, place);
      renderBracket(t);
      $('#tr-guess').scrollIntoView({ block: 'nearest' });
      return;
    }
    const mb = e.target.closest('[data-match]');
    if (mb) {
      tSelected = tSelected === mb.dataset.match ? null : mb.dataset.match;
      renderBracket(t);
      return;
    }
    const m = tSelected ? Darts.findMatch(t, tSelected) : null;
    if (e.target.closest('#tr-play') && m && !game) {
      tSelected = null;
      const order = Math.random() < 0.5 ? [m.a, m.b] : [m.b, m.a];
      startGame(order, settingsOf(t), { id: t.id, match: m.id });
      return;
    }
    if (e.target.closest('#tr-goto')) { show('play'); return; }
    const wo = e.target.closest('[data-wo]');
    if (wo && m) {
      twoTap(wo, () => {
        const done = Darts.tourneyResult(t, m.id, wo.dataset.wo, Math.random);
        done.walkover = true;
        tSelected = null;
        saveDb();
        renderBracket(t);
      });
      return;
    }
    if (e.target.closest('#tr-back')) {
      tViewing = null;
      renderTourney();
      return;
    }
    if (e.target.closest('#tr-new')) {
      t.dismissed = true;
      saveDb();
      renderTourney();
      return;
    }
    const ab = e.target.closest('#tr-abort');
    if (ab) {
      twoTap(ab, () => requireAdmin(() => {
        // Gespielte Spiele bleiben; ein laufendes Spiel wird zum normalen Spiel.
        db.tournaments = tourneys().filter(x => x.id !== t.id);
        tViewing = null;
        if (game && game.tournament && game.tournament.id === t.id) { game.tournament = null; saveGame(); }
        tSelected = null;
        saveDb();
        renderTourney();
      }));
    }
  });

  function renderTourneyHistory() {
    const done = tourneys().filter(t => t.done).slice().reverse();
    const day = d => new Date(d).toLocaleDateString('de-CH');
    $('#table-tourneys').innerHTML = done.length
      ? '<tr><th>Turnier</th><th>Datum</th><th>Sieg</th><th>2.</th><th>3.</th></tr>' +
        done.map(t => {
          const p = Darts.tourneyPodium(t);
          const n = i => (p[i] ? esc(playerName(p[i])) : '–');
          return `<tr class="link-row" data-tourney="${esc(t.id)}"><td>${esc(t.name)}</td><td>${day(t.date)}</td><td><b>${n(0)}</b></td><td>${n(1)}</td><td>${n(2)}</td></tr>`;
        }).join('')
      : '<tr><td class="hint">Noch kein Turnier beendet.</td></tr>';
  }
  $('#table-tourneys').addEventListener('click', e => {
    const r = e.target.closest('[data-tourney]');
    if (r) openTourney(r.dataset.tourney);
  });

  // ---- Rangliste ----

  // Filter: rankKind 'all', 'year', 'quarter' oder 'month'; rankKey der gewählte Zeitraum.
  // Wer den Tab öffnet, sieht immer zuerst «Gesamt».
  let rankKind = 'all', rankKey = null;
  $$('[data-kind]').forEach(b => b.addEventListener('click', () => {
    rankKind = b.dataset.kind;
    rankKey = null;
    renderRanking();
  }));
  $('#rank-period').addEventListener('change', e => {
    rankKey = Number(e.target.value);
    renderRanking();
  });

  // Zeiträume, in denen gespielt wurde, neueste zuerst.
  function periodsWithGames(kind) {
    const keys = [];
    rankedGames().forEach(g => {
      const k = Darts.periodOf(g.date, kind);
      if (keys.indexOf(k) < 0) keys.push(k);
    });
    return keys.sort((a, b) => b - a);
  }

  // Beste in Elo und Vernetzung; bei Gleichstand alle.
  function bestOf(games) {
    const active = id => activePlayers().some(p => p.id === id);
    const top = scores => {
      const ids = Object.keys(scores).filter(active);
      const max = Math.max.apply(null, ids.map(id => Math.round(scores[id])));
      return { ids: ids.filter(id => Math.round(scores[id]) === max), value: max };
    };
    return { elo: top(Darts.eloRatings(games).rating), net: top(Darts.networkPoints(games).points) };
  }

  function renderHonors(sorted) {
    const now = new Date();
    const rows = [];
    ['year', 'quarter', 'month'].forEach((kind, order) => {
      periodsWithGames(kind).forEach(key => {
        const end = Darts.periodEnd(kind, key);
        if (end > now) return;   // nur abgeschlossene Zeiträume
        const games = sorted.filter(g => Darts.periodOf(g.date, kind) === key);
        rows.push({ kind, key, end, order, best: bestOf(games) });
      });
    });
    // Neueste zuerst; endet ein Jahr, Quartal und Monat am selben Tag, kommt das Jahr zuerst.
    rows.sort((a, b) => b.end - a.end || a.order - b.order);
    const names = t => t.ids.length ? t.ids.map(id => esc(playerName(id))).join(', ') + ` <span class="hint">(${t.value})</span>` : '–';
    $('#table-honors').innerHTML = rows.length
      ? '<tr><th>Zeitraum</th><th>Können</th><th>Vernetzung</th></tr>' +
        rows.map(r => `<tr class="${r.kind}"><td>${Darts.periodLabel(r.kind, r.key)}</td>` +
          `<td>${names(r.best.elo)}</td><td>${names(r.best.net)}</td></tr>`).join('')
      : '<tr><td class="hint">Die ersten Einträge kommen, sobald ein Monat mit Spielen vorbei ist.</td></tr>';
  }

  function renderRanking() {
    $$('[data-kind]').forEach(x => x.classList.toggle('active', x.dataset.kind === rankKind));
    const sel = $('#rank-period');
    sel.hidden = rankKind === 'all';
    if (rankKind !== 'all') {
      const keys = periodsWithGames(rankKind);
      if (!keys.length) keys.push(Darts.periodOf(new Date(), rankKind));
      if (rankKey === null || keys.indexOf(rankKey) < 0) rankKey = keys[0];
      sel.innerHTML = keys.map(k => `<option value="${k}">${Darts.periodLabel(rankKind, k)}</option>`).join('');
      sel.value = String(rankKey);
    }
    const sorted = rankedGames().sort((a, b) => a.date.localeCompare(b.date));
    const games = rankKind === 'all' ? sorted : sorted.filter(g => Darts.periodOf(g.date, rankKind) === rankKey);
    const players = activePlayers();
    renderHonors(sorted);
    renderTourneyHistory();

    const elo = Darts.eloRatings(games);
    const eloRows = players.filter(p => elo.played[p.id])
      .map(p => ({ p, r: elo.rating[p.id], q: Math.round(100 * (elo.won[p.id] || 0) / elo.played[p.id]) }))
      .sort((a, b) => b.r - a.r);
    $('#table-elo').innerHTML = eloRows.length
      // Keine Anzahl Spiele oder Siege: liesse sich als «spielt statt arbeitet» lesen (Andrea 4.12.2026).
      ? '<tr><th>#</th><th>Name</th><th class="num">Elo</th><th class="num">Siegquote</th></tr>' +
        eloRows.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.p.name)}</td><td class="num">${Math.round(x.r)}</td>` +
          `<td class="num">${x.q} %</td></tr>`).join('')
      : '<tr><td class="hint">Noch keine Spiele.</td></tr>';

    // Vernetzung: 1 Punkt pro Gegenüber und Kalendermonat, die Anzahl Spiele zählt nicht.
    const net = Darts.networkPoints(games);
    const netRows = players.filter(p => net.points[p.id])
      .map(p => ({ p, pts: net.points[p.id], opp: net.opponents[p.id].size }))
      .sort((a, b) => b.pts - a.pts || b.opp - a.opp);
    $('#table-net').innerHTML = netRows.length
      ? '<tr><th>#</th><th>Name</th><th class="num">Punkte</th><th class="num">Gegenüber</th></tr>' +
        netRows.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.p.name)}</td><td class="num">${x.pts}</td>` +
          `<td class="num">${x.opp}</td></tr>`).join('')
      : '<tr><td class="hint">Noch keine Spiele.</td></tr>';

    renderNever(players, Darts.pairCounts(sorted));
  }

  // «Mit wem noch nie?»: Raster der Personen mit offenen Gegenübern; antippen zeigt sie, Gegenüber antippen wählt beide.
  let neverOf = null;
  let neverMap = {};
  function renderNever(players, all) {
    neverMap = {};
    players.forEach(p => {
      const open = players.filter(q => q.id !== p.id && !all[Darts.pairKey(p.id, q.id)]);
      if (open.length) neverMap[p.id] = open;
    });
    if (!neverMap[neverOf]) neverOf = null;
    const list = players.filter(p => neverMap[p.id]);
    $('#never').innerHTML = list.length
      ? list.map(p => `<button data-id="${esc(p.id)}" class="${p.id === neverOf ? 'on' : ''}">${esc(p.name)}` +
          `<span class="badge">${neverMap[p.id].length}</span></button>`).join('')
      : '<p class="hint">Alle haben schon gegeneinander gespielt. 🎉</p>';
    $('#never-open').hidden = !neverOf;
    if (!neverOf) return;
    $('#never-title').textContent = `${playerName(neverOf)} hat noch nie gespielt gegen:` +
      (game ? ' (Auswahl geht nach dem laufenden Spiel)' : '');
    $('#never-opp').innerHTML = neverMap[neverOf]
      .map(q => `<button data-id="${esc(q.id)}"${game ? ' disabled' : ''}>${esc(q.name)}</button>`).join('');
  }

  $('#never').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    neverOf = neverOf === b.dataset.id ? null : b.dataset.id;
    renderRanking();
  });

  $('#never-opp').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || game || !neverOf) return;
    picked = [neverOf, b.dataset.id];
    neverOf = null;
    show('play');
  });

  // Zweimal tippen zum Löschen – kein Popup, das auf dem Tablet hängen bleibt.
  function twoTap(button, action) {
    if (button.dataset.armed) {
      action();
    } else {
      const label = button.textContent;
      button.dataset.armed = '1';
      button.textContent = 'Sicher?';
      button.classList.add('danger');
      setTimeout(() => {
        if (!button.isConnected || !button.dataset.armed) return;
        delete button.dataset.armed;
        button.textContent = label;
        button.classList.remove('danger');
      }, 3000);
    }
  }

  // ---- Admin (PIN) ----
  // Einstellungen, Löschen von Spielenden, Turnier abbrechen und Spiele annullieren nur mit PIN. Die PIN wird beim
  // ersten Öffnen festgelegt und unter «Einstellungen» geändert; sie liegt gehasht nur auf diesem Gerät (nicht in
  // der Sicherung). Vergessen: mit dem Neon-Zugang neu festlegen. Kein Hochsicherheitsschutz – gegen Spass-Sabotage.

  const KEY_ADMIN = 'officeDarts.admin';
  const ADMIN_MINUTES = 5;          // so lange bleibt entsperrt (ab der letzten Admin-Aktion)
  const MAX_TRIES = 5, WAIT_SECONDS = 60;
  let adminUntil = 0;
  let pinTries = 0, pinBlockedUntil = 0;
  let pinMode = 'enter';            // 'enter', 'set' (erstes Mal, ändern, nach «vergessen»), 'forgot'
  let pinThen = null;               // was nach der richtigen PIN passiert

  function isAdmin() { return Date.now() < adminUntil; }
  function touchAdmin() { if (isAdmin()) adminUntil = Date.now() + ADMIN_MINUTES * 60000; }
  const adminPin = () => load(KEY_ADMIN, null);
  const KEY_PIN_HINT = 'officeDarts.pinHint';   // Merkhilfe zur PIN, für alle sichtbar, nur auf diesem Gerät

  async function pinHash(pin, salt) {
    if (!(window.crypto && crypto.subtle)) throw new Error('Dieser Browser kann die PIN nicht prüfen (nur über https).');
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt),
      iterations: 100000 }, key, 256);
    return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
  }

  function requireAdmin(action) {
    if (isAdmin()) { touchAdmin(); action(); return; }
    openPin(adminPin() ? 'enter' : 'set', action);
  }

  function openPin(mode, then) {
    pinMode = mode;
    pinThen = then || null;
    const titles = { enter: 'Admin-PIN', set: adminPin() ? 'Neue Admin-PIN' : 'Admin-PIN festlegen', forgot: 'PIN vergessen' };
    const texts = {
      enter: 'Für Einstellungen, Löschen und Annullieren.',
      set: adminPin() ? '4 bis 8 Ziffern, zweimal.'
        : 'Zum ersten Mal: eine PIN mit 4 bis 8 Ziffern festlegen. Sie schützt Einstellungen, Löschen und Annullieren.',
      forgot: 'Den Neon-Zugang eingeben, der auf diesem Tablet eingetragen ist – dann lässt sich eine neue PIN festlegen.',
    };
    $('#pin-title').textContent = titles[mode];
    $('#pin-text').textContent = texts[mode];
    $('#pin-1').hidden = mode === 'forgot';
    $('#pin-2').hidden = mode !== 'set';
    $('#pin-neon-wrap').hidden = mode !== 'forgot';
    $('#pin-neon').type = 'password';
    const hint = load(KEY_PIN_HINT, '');
    $('#pin-hint').hidden = mode !== 'enter' || !hint;
    $('#pin-hint').textContent = 'Hinweis: ' + hint;
    $('#pin-forgot').hidden = mode !== 'enter';
    ['#pin-1', '#pin-2', '#pin-neon'].forEach(s => { $(s).value = ''; });
    $('#pin-error').textContent = '';
    $('#pin').hidden = false;
    (mode === 'forgot' ? $('#pin-neon') : $('#pin-1')).focus();
  }
  function closePin() { $('#pin').hidden = true; pinThen = null; }

  $('#pin-cancel').addEventListener('click', closePin);
  $('#pin-forgot').addEventListener('click', () => {
    if (!cloud.url) {
      $('#pin-error').textContent = 'Ohne Neon-Zugang geht das nicht: Browserdaten der Seite löschen und die Sicherung neu laden.';
      return;
    }
    openPin('forgot', pinThen);
  });
  $('#pin-form').addEventListener('submit', async e => {
    e.preventDefault();
    const error = $('#pin-error');
    const pin = $('#pin-1').value;
    try {
      if (pinMode === 'forgot') {
        if ($('#pin-neon').value.trim() !== cloud.url.trim()) { error.textContent = 'Das ist nicht der eingetragene Zugang.'; return; }
        openPin('set', pinThen);
        return;
      }
      if (pinMode === 'set') {
        if (!/^[0-9]{4,8}$/.test(pin)) { error.textContent = 'Bitte 4 bis 8 Ziffern.'; return; }
        if (pin !== $('#pin-2').value) { error.textContent = 'Die beiden Eingaben sind nicht gleich.'; return; }
        const salt = uid();
        save(KEY_ADMIN, { salt, hash: await pinHash(pin, salt) });
      } else {
        if (Date.now() < pinBlockedUntil) {
          error.textContent = `Zu viele Versuche – in ${Math.ceil((pinBlockedUntil - Date.now()) / 1000)} Sekunden nochmals.`;
          return;
        }
        const stored = adminPin();
        if (!stored || await pinHash(pin, stored.salt) !== stored.hash) {
          pinTries++;
          if (pinTries >= MAX_TRIES) { pinTries = 0; pinBlockedUntil = Date.now() + WAIT_SECONDS * 1000; }
          error.textContent = 'Falsche PIN.';
          $('#pin-1').value = '';
          return;
        }
        pinTries = 0;
      }
    } catch (err) {
      error.textContent = err.message;
      return;
    }
    adminUntil = Date.now() + ADMIN_MINUTES * 60000;
    const then = pinThen;
    closePin();
    if (then) then();
  });

  function lockAdmin() {
    adminUntil = 0;
    if (!$('#view-settings').hidden) show('play');
  }
  // Abgelaufen, während die Einstellungen offen sind: zurück zum Spiel.
  setInterval(() => { if (!isAdmin() && !$('#view-settings').hidden) lockAdmin(); }, 10000);
  document.addEventListener('click', e => { if (e.target.closest('#view-settings')) touchAdmin(); });

  $('#btn-pin-change').addEventListener('click', () => requireAdmin(() => openPin('set', () => {
    $('#btn-pin-change').textContent = 'PIN geändert ✓';
    setTimeout(() => { $('#btn-pin-change').textContent = 'PIN ändern'; }, 3000);
  })));
  $('#btn-lock').addEventListener('click', lockAdmin);

  // ---- Letzte Spiele (Admin-Tab): auffällige erkennen, falsche annullieren ----

  const RECENT = 15;
  function renderRecent() {
    const list = db.games.slice(-RECENT).reverse();
    const when = d => new Date(d).toLocaleString('de-CH', { weekday: 'short', day: '2-digit', month: '2-digit',
      hour: '2-digit', minute: '2-digit' });
    $('#recent').innerHTML = list.length ? list.map(g => {
      const why = Darts.suspicious(g);
      const total = Array.isArray(g.darts) ? g.darts.reduce((s, n) => s + n, 0) : 0;
      const minutes = typeof g.secs === 'number' ? ` · ${Math.max(1, Math.round(g.secs / 60))} Min.` : '';
      return `<li class="${g.annulled ? 'annulled' : ''}"><span>` +
        `<span><b>${esc(g.players.map(playerName).join(' – '))}</b> · ${esc(g.mode)} · Sieg ${esc(playerName(g.winner))}</span>` +
        `<span class="hint">${esc(when(g.date))} · ${total} Pfeile${minutes}` +
        (g.ranked === false ? ' · zählt nicht (Turnier)' : '') + (g.annulled ? ' · annulliert' : '') + '</span>' +
        (why.length && !g.annulled ? `<span class="hint warn suspicious">⚠ ${esc(why.join(' · '))}</span>` : '') +
        `</span><button class="del" data-annul="${esc(g.id)}">${g.annulled ? 'Wieder zählen' : 'Annullieren'}</button></li>`;
    }).join('') : '<li class="hint">Noch keine Spiele.</li>';
  }
  $('#recent').addEventListener('click', e => {
    const b = e.target.closest('[data-annul]');
    if (!b) return;
    requireAdmin(() => {
      const g = db.games.find(x => x.id === b.dataset.annul);
      if (!g) return;
      if (g.annulled) delete g.annulled; else g.annulled = true;
      saveDb();
      renderRecent();
    });
  });

  // ---- Spielende ----

  function renderPlayers() {
    $('#player-list').innerHTML = activePlayers().map(p => {
      return `<li><span>${esc(p.name)}</span>` +
        `<button class="del" data-player="${esc(p.id)}">Löschen</button></li>`;
    }).join('') || '<li class="hint">Noch niemand erfasst.</li>';
  }

  $('#add-player').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#new-name').value.trim();
    if (!name) return;
    if (activePlayers().some(p => p.name.toLowerCase() === name.toLowerCase())) {
      $('#new-name').setCustomValidity('Diesen Namen gibt es schon.');
      $('#new-name').reportValidity();
      return;
    }
    db.players.push({ id: uid(), name });
    saveDb();
    $('#new-name').value = '';
    renderPlayers();
  });
  $('#new-name').addEventListener('input', e => e.target.setCustomValidity(''));

  // Löschen entfernt den Namen; die Spiele bleiben anonym, damit die Wertung der anderen stimmt.
  $('#player-list').addEventListener('click', e => {
    const b = e.target.closest('[data-player]');
    if (!b) return;
    twoTap(b, () => requireAdmin(() => {
      const p = db.players.find(x => x.id === b.dataset.player);
      if (!p) return;
      p.deleted = true;
      p.name = 'Gelöscht';
      saveDb();
      renderPlayers();
      // Ältere Stände in Neon enthalten den Namen noch – den Befehl dafür zeigen (nur der Datenbank-Admin darf das).
      const hint = $('#forget-hint');
      hint.hidden = !cloud.url;
      hint.textContent = 'Der Name steckt noch in älteren Ständen in Neon. Im SQL-Editor von Neon ausführen: ' +
        `select darts_forget('${p.id}');`;
    }));
  });

  // ---- Einstellungen ----

  const DAY = 24 * 3600 * 1000;

  // Tage seit der letzten Sicherung, falls seit über 14 Tagen ungesicherte Spiele da sind – sonst null.
  // Ohne Sicherung zählt das älteste Spiel.
  function backupDue() {
    const last = load(KEY_BACKUP, null);
    const unsaved = db.games.filter(g => !last || g.date > last);
    if (!unsaved.length) return null;
    const since = last || unsaved.reduce((m, g) => g.date < m ? g.date : m, unsaved[0].date);
    const days = Math.floor((Date.now() - new Date(since).getTime()) / DAY);
    return days >= 14 ? days : null;
  }
  function backupText(days) {
    return load(KEY_BACKUP, null) ? `Letzte Sicherung vor ${days} Tagen` : 'Noch nie gesichert';
  }

  function applySettings() {
    document.title = setting('name');
    $('#brand').textContent = setting('name');
    fitTabs();
    $('#banner').textContent = setting('banner');
    $('#banner').hidden = !setting('banner');
    $('#setup-mode').value = setting('mode');
    $('#setup-out').value = setting('out');
    $('#setup-out-label').hidden = setupMode() !== 'x01';
    $('#ts-out').value = setting('out');
  }

  function renderSettings() {
    $('#set-mode').value = setting('mode');
    $('#set-out').value = setting('out');
    $('#set-name').value = setting('name');
    $('#set-banner').value = setting('banner');
    $('#set-pin-hint').value = load(KEY_PIN_HINT, '');
    // Gespeicherter Zugang nur verdeckt (ohne Passwort) zeigen; das Feld ist für einen neuen Zugang.
    $('#cloud-saved').hidden = !cloud.url;
    $('#cloud-saved').textContent = cloud.url ? 'Gespeichert: ' + maskUrl(cloud.url) : '';
    $('#cloud-url').placeholder = cloud.url ? 'Neuen Zugang eingeben, um ihn zu ersetzen'
      : 'postgresql://darts_tablet:…@ep-….neon.tech/neondb';
    $('#btn-cloud-remove').disabled = !cloud.url;
    renderSound();
    renderCloud();
    renderPersist();
    const last = load(KEY_BACKUP, null);
    $('#backup-status').textContent = last
      ? `Letzte Sicherung: ${new Date(last).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' })}`
      : 'Noch nie gesichert.';
  }

  [['#set-mode', 'mode'], ['#set-out', 'out'], ['#set-name', 'name'], ['#set-banner', 'banner']]
    .forEach(([sel, key]) => $(sel).addEventListener('change', e => {
      if (!db.settings) db.settings = {};
      const v = e.target.value.trim();
      // Leerer Name heisst Standard; leeres Banner heisst kein Banner.
      db.settings[key] = key === 'name' && !v ? DEFAULTS.name : v;
      saveDb();
      applySettings();
      renderSettings();
    }));

  $('#set-pin-hint').addEventListener('change', e => save(KEY_PIN_HINT, e.target.value.trim().slice(0, 80) || null));

  // Auge: verdeckte Eingabe zeigen, um Tippfehler zu finden.
  document.querySelectorAll('.pw .eye').forEach(b => b.addEventListener('click', () => {
    const input = b.parentElement.querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.classList.toggle('on', show);
    b.setAttribute('aria-label', show ? 'Eingabe verbergen' : 'Eingabe zeigen');
  }));

  function clearData(all) {
    db.games = [];
    db.tournaments = [];
    if (all) db.players = [];
    saveDb();
    game = null;
    saveGame();
    picked = [];
    save(KEY_BACKUP, null);
  }
  $('#btn-clear-games').addEventListener('click', e => {
    const b = e.currentTarget;
    twoTap(b, () => { clearData(false); delete b.dataset.armed; b.classList.remove('danger'); b.textContent = 'Spiele gelöscht ✓'; });
  });
  $('#btn-clear-all').addEventListener('click', e => {
    const b = e.currentTarget;
    twoTap(b, () => { clearData(true); delete b.dataset.armed; b.classList.remove('danger'); b.textContent = 'Alles gelöscht ✓'; });
  });

  $('#btn-export').addEventListener('click', async () => {
    const out = JSON.parse(JSON.stringify(db));
    const sounds = await soundDataForBackup();
    if (Object.keys(sounds).length) out.soundData = sounds;
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `office-darts-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    save(KEY_BACKUP, new Date().toISOString());
    renderSettings();
  });

  $('#file-import').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const soundData = raw && raw.soundData;   // Aufnahmen (base64) – nicht durch cleanData, eigene Prüfung
      if (raw) delete raw.soundData;
      db = Darts.cleanData(raw);
      await importSoundData(soundData);
      saveDb();
      applySettings();
      renderSettings();
      e.target.value = '';
      e.target.parentElement.firstChild.textContent = 'Geladen ✓';
    } catch (err) {
      e.target.parentElement.firstChild.textContent = 'Datei ungültig';
    }
  });

  // ---- Dauerhaft speichern ----
  // Ohne diese Erlaubnis darf der Browser die Daten bei Platzmangel wegräumen.
  // Safari 12 kennt navigator.storage nicht – dort hilft «Zum Home-Bildschirm».

  async function renderPersist() {
    const s = navigator.storage;
    const status = $('#persist-status');
    const button = $('#btn-persist');
    if (!s || !s.persisted) {
      status.textContent = 'Dieser Browser kann das nicht. Tipp: die Seite zum Home-Bildschirm hinzufügen.';
      button.hidden = true;
      return;
    }
    const on = await s.persisted();
    status.textContent = on
      ? 'Dauerhaft gespeichert ✓ – der Browser räumt die Daten nicht von selbst weg.'
      : 'Nicht dauerhaft: bei wenig Platz darf der Browser die Daten löschen.';
    button.hidden = on;
  }
  $('#btn-persist').addEventListener('click', async () => {
    const ok = await navigator.storage.persist();
    await renderPersist();
    if (!ok) $('#persist-status').textContent = 'Abgelehnt. Tipp: die Seite zum Home-Bildschirm hinzufügen und nochmals versuchen.';
  });

  // ---- Datenbank (Neon) ----
  // Neon nimmt SQL per HTTPS an; ein eigener Server ist nicht nötig. Jeder Stand wird als neue Zeile
  // angehängt, das Tablet darf nichts ändern oder löschen – siehe Einrichtung in index.html.
  // Abgleich: neusten Stand holen, mit dem eigenen zusammenführen (Darts.merge), Ergebnis anhängen. darts_sync
  // nimmt den Stand nur, wenn seit dem Holen niemand anders gespeichert hat – sonst nochmals von vorn.

  let cloud = load(KEY_CLOUD, { url: '', last: null, dirty: false, base: null });
  let cloudTimer = null;
  let cloudError = '';
  let lastUse = Date.now(), lastSync = 0, syncFails = 0;   // Takt des Abgleichs, siehe Darts.syncDue

  function neonEndpoint(url) {
    const m = /^postgres(?:ql)?:\/\/[^@\/]+@([^\/:?]+)/.exec(url.trim());
    if (!m) throw new Error('Verbindung ungültig – sie beginnt mit postgresql:// und enthält @');
    return 'https://' + m[1].replace(/^[^.]+\./, 'api.') + '/sql';
  }

  async function neonQuery(query, params) {
    // Ohne Content-Type: application/json wäre für Neon eine nicht erlaubte Kopfzeile (CORS).
    const res = await fetch(neonEndpoint(cloud.url), {
      method: 'POST',
      headers: { 'Neon-Connection-String': cloud.url.trim(), 'Neon-Raw-Text-Output': 'true' },
      body: JSON.stringify({ query, params: params || [] }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.message || 'Fehler ' + res.status);
    return body.rows || [];
  }

  function saveCloud() { save(KEY_CLOUD, cloud); }

  // Nach jeder Änderung kurz warten – mehrere Änderungen hintereinander gehen in einem Rutsch.
  function cloudChanged() {
    if (!cloud.url) return;
    cloud.dirty = true;
    saveCloud();
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(cloudSync, 3000);
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  let syncing = null;

  function cloudSync() {
    if (!cloud.url) return Promise.resolve(true);
    if (syncing) return syncing.then(() => cloudSync());   // läuft schon: danach nochmals (neue Änderung)
    clearTimeout(cloudTimer);
    syncing = syncOnce().finally(() => { syncing = null; });
    return syncing;
  }

  async function syncOnce() {
    let changed = false, uploading = false;
    try {
      for (let attempt = 0; ; attempt++) {
        // Den Stand (bis 300 KB) nur mitschicken, wenn er neu ist – das spart Datenverkehr
        const rows = await neonQuery(`select id, case when id is distinct from $1::bigint then data end as data
          from darts_backup order by id desc limit 1`, [cloud.base]);
        const base = rows.length ? Number(rows[0].id) : null;
        let remote = null;
        if (rows.length && base !== cloud.base) {
          remote = Darts.cleanData(JSON.parse(rows[0].data));
          const merged = Darts.merge(db, remote);
          if (!Darts.sameData(merged, db)) {
            db = merged;
            shadow = Darts.snapshot(db);
            save(KEY, db);
            changed = true;
          }
        }
        // Nichts Neues hier, das die Datenbank noch nicht hat: fertig
        if (!cloud.dirty && (base === cloud.base || (remote && Darts.sameData(db, remote)))) {
          cloud.base = base;
          break;
        }
        // Vor dem Hochladen zurücksetzen: Was währenddessen geändert wird, setzt dirty neu und geht in der nächsten Runde mit
        cloud.dirty = false;
        uploading = true;
        try {
          const res = await neonQuery('select darts_sync($1::jsonb, $2::bigint) as id', [JSON.stringify(db), base]);
          cloud.base = Number(res[0].id);
        } catch (err) {
          const msg = String(err.message);
          if (/darts_sync.*(does not exist|existiert nicht)/i.test(msg)) {
            // Datenbank noch ohne darts_sync (SQL aus neon.sql nachführen): wie bisher anhängen
            await neonQuery('select darts_save($1::jsonb)', [JSON.stringify(db)]);
            cloud.base = null;
          } else if (/Konflikt|schnell/i.test(msg) && attempt < 4) {
            cloud.dirty = true;
            await wait(2500);
            continue;   // jemand anders war schneller: neu holen und zusammenführen
          } else {
            throw err;
          }
        }
        break;
      }
      cloud.last = new Date().toISOString();
      cloudError = '';
      syncFails = 0;
      save(KEY_BACKUP, cloud.last);
      syncSounds();
    } catch (err) {
      if (uploading) cloud.dirty = true;   // nicht angekommen: später nochmals
      cloudError = err.message;
      syncFails++;
    }
    lastSync = Date.now();
    saveCloud();
    if (changed) refreshAfterSync();
    else if (!$('#view-settings').hidden) renderSettings();
    return !cloudError;
  }

  // Neue Daten von einem anderen Gerät: Ansicht neu zeichnen – aber nicht mitten in einer Eingabe.
  function refreshAfterSync() {
    applySettings();
    const active = document.activeElement;
    if (active && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) return;
    const tab = document.querySelector('.tabs button[data-view].active');
    if (tab && (tab.dataset.view !== 'settings' || isAdmin())) show(tab.dataset.view);
  }

  function renderCloud() {
    const when = d => new Date(d).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' });
    let text;
    if (!cloud.url) text = 'Keine Datenbank eingetragen – alles bleibt nur auf diesem Gerät.';
    else if (cloudError) text = 'Abgleich fehlgeschlagen: ' + cloudError + '. Wird automatisch nochmals versucht.';
    else if (cloud.dirty) text = 'Änderungen noch nicht abgeglichen.';
    else text = cloud.last ? 'Zuletzt abgeglichen: ' + when(cloud.last) : 'Verbunden, noch nicht abgeglichen.';
    $('#cloud-status').textContent = text;
    $('#cloud-status').classList.toggle('warn', !!cloudError);
    $('#btn-cloud-push').disabled = !cloud.url;
    $('#btn-cloud-pull').disabled = !cloud.url;
  }

  $('#btn-cloud-save').addEventListener('click', async e => {
    const b = e.currentTarget;
    const url = $('#cloud-url').value.trim();
    if (!url && !cloud.url) return;
    if (url && url !== cloud.url) {
      cloud.url = url;
      cloud.base = null;   // andere Datenbank: beim nächsten Abgleich alles zusammenführen und hochladen
      cloud.dirty = true;
    }
    cloudError = '';
    saveCloud();
    $('#cloud-url').value = '';
    $('#cloud-url').type = 'password';
    b.textContent = 'Teste …';
    try {
      neonEndpoint(url);
      await neonQuery('select count(*) from darts_backup');
      b.textContent = 'Verbunden ✓';
      cloudSync();
    } catch (err) {
      cloudError = err.message;
      b.textContent = 'Speichern und testen';
    }
    renderSettings();
  });

  $('#btn-cloud-remove').addEventListener('click', e => {
    const b = e.currentTarget;
    twoTap(b, () => {
      delete b.dataset.armed;
      b.classList.remove('danger');
      b.textContent = 'Zugang entfernen';
      cloud.url = '';
      cloud.base = null;
      cloud.dirty = false;
      cloudError = '';
      saveCloud();
      renderSettings();
    });
  });

  // postgresql://user:passwort@host/db → postgresql://user:•••@host/db
  function maskUrl(url) { return url.replace(/^([a-z]+:\/\/[^:/@]*:)[^@]*@/i, '$1•••@'); }

  // ---- Töne ----
  // Mischung pro Ereignis in den Einstellungen (db.settings.sounds → Abgleich und Sicherung); Aufnahmen in IndexedDB,
  // über die Neon-Tabelle darts_sound abgeglichen und in der Sicherungsdatei als soundData mitgegeben.

  Sound.setSource(() => db.settings && db.settings.sounds);

  function renderSoundToggle() {
    const on = Sound.isOn();
    $('#btn-sound').textContent = on ? '🔊' : '🔇';
    $('#btn-sound').setAttribute('aria-label', on ? 'Töne ausschalten' : 'Töne einschalten');
  }
  function setSoundOn(on) {
    Sound.setOn(on);
    if (on) Sound.preload();
    renderSoundToggle();
  }
  $('#btn-sound').addEventListener('click', () => setSoundOn(!Sound.isOn()));
  $('#snd-on').addEventListener('change', e => setSoundOn(e.target.value === '1'));

  var recording = null;        // laufende Aufnahme { stop }
  var dragging = false;        // Balken wird verschoben: nicht neu zeichnen
  var openEvents = new Set();  // aufgeklappte Ereignisse
  var soundSyncNote = '';
  const MAX_CLIPS = 20;

  function saveMix(m) {
    if (!db.settings) db.settings = {};
    db.settings.sounds = m;
    saveDb();
  }
  const pct = s => (s / Sound.MAX_LEN * 100).toFixed(2) + '%';
  const fit = (m, src, at) => Math.max(0, Math.min(at, Sound.MAX_LEN - Sound.durOf(m, src)));

  function renderSound() {
    if (dragging) return;
    const m = Sound.mix();
    $('#snd-on').value = Sound.isOn() ? '1' : '0';
    $('#snd-sync').textContent = soundSyncNote;
    $('#snd-rec').textContent = recording ? '■ Stopp' : '● Aufnehmen';
    $('#snd-rec').classList.toggle('recording', !!recording);
    $('#snd-meter').hidden = !recording;
    $('#snd-rec-time').hidden = !recording;
    $('#snd-rec').disabled = !recording && m.clips.length >= MAX_CLIPS;
    $('#snd-clips').innerHTML = m.clips.map(c =>
      `<li><canvas data-wave="${esc(c.id)}" data-full="1" aria-hidden="true"></canvas>` +
      `<input data-clip-name="${esc(c.id)}" value="${esc(c.name)}" maxlength="40" aria-label="Name der Aufnahme">` +
      `<span class="hint">${c.dur.toFixed(1)} s</span>` +
      `<button data-clip-play="${esc(c.id)}" aria-label="Abspielen">▶</button>` +
      `<button class="del" data-clip-del="${esc(c.id)}">Löschen</button></li>`).join('') ||
      '<li class="hint">Noch keine Aufnahmen.</li>';

    const options = sel => '<optgroup label="Eingebaut">' + Object.keys(Sound.MELODIES).map(id =>
        `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(Sound.MELODIES[id].name)}</option>`).join('') + '</optgroup>' +
      (m.clips.length ? '<optgroup label="Aufnahmen">' + m.clips.map(c =>
        `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.name)}</option>`).join('') + '</optgroup>' : '');
    const ruler = [0, 1, 2, 3, 4, 5, 6].map(s => `<span data-left="${pct(s)}">${s} s</span>`).join('');
    $('#snd-events').innerHTML = Sound.EVENTS.map(e => {
      const tracks = m.events[e.id];
      return `<details class="snd-ev" data-ev="${e.id}"${openEvents.has(e.id) ? ' open' : ''}>` +
        `<summary><b>${esc(e.name)}</b> <span class="hint">${tracks.map(t => esc(Sound.nameOf(m, t.src))).join(' + ') || 'still'}</span></summary>` +
        '<div class="tl">' + tracks.map((t, i) =>
          `<div class="tl-row"><select data-tr-src="${i}" aria-label="Ton">${options(t.src)}</select>` +
          `<div class="tl-lane"><div class="tl-bar" data-tr-bar="${i}" data-left="${pct(t.at)}" data-width="${pct(Sound.durOf(m, t.src))}">` +
          `<canvas data-wave="${esc(t.src)}" aria-hidden="true"></canvas><span>${t.at.toFixed(1)} s</span></div><i class="tl-head"></i></div>` +
          `<input type="range" min="0" max="1" step="0.05" value="${t.vol}" data-tr-vol="${i}" aria-label="Lautstärke">` +
          `<button class="del" data-tr-del="${i}" aria-label="Spur entfernen">✕</button></div>`).join('') +
        `<div class="tl-row"><span></span><div class="tl-lane tl-ruler">${ruler}</div><span></span><span></span></div></div>` +
        '<div class="row buttons">' + (tracks.length < Sound.MAX_TRACKS ? '<button data-tr-add>+ Ton</button>' : '') +
        '<button data-ev-play>▶ Abspielen</button><button data-ev-reset>Standard</button></div></details>';
    }).join('');
    // Positionen per Script: die Content-Security-Policy (style-src 'self') sperrt style="…" im HTML.
    $$('#snd-events [data-left]').forEach(el => {
      el.style.left = el.dataset.left;
      if (el.dataset.width) el.style.width = el.dataset.width;
    });
    drawWaves();
  }

  // Tonkurve (Spitzenwerte) in ein Canvas zeichnen; abgeschnittene Stille blass.
  function drawWave(c, w) {
    if (!w || !c.isConnected) return;
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (!W || !H) return;
    c.width = W; c.height = H;
    const g = c.getContext('2d'), n = w.peaks.length, bw = W / n;
    for (let i = 0; i < n; i++) {
      const x = i / n, h = Math.max(dpr, w.peaks[i] * H * 0.9);
      g.fillStyle = x < w.a || x >= w.b ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.65)';
      g.fillRect(i * bw, (H - h) / 2, Math.max(1, bw - dpr), h);
    }
  }
  function drawWaves() {
    $$('#view-settings canvas[data-wave]').forEach(async c => {
      if (!c.clientWidth) return;   // zugeklappt: beim Aufklappen
      const n = Math.max(8, Math.floor(c.clientWidth / 3));
      drawWave(c, await Sound.wave(c.dataset.wave, n, c.dataset.full === '1'));
    });
  }

  // Aufnehmen
  $('#snd-rec').addEventListener('click', async () => {
    $('#snd-error').textContent = '';
    if (recording) { recording.stop(); return; }
    try {
      recording = await Sound.record();
      meterLoop(recording);
      renderSound();
      const c = await recording.done;
      const m = Sound.mix();
      m.clips.push({ id: c.id, name: 'Aufnahme ' + (m.clips.length + 1), off: c.off, dur: c.dur });
      saveMix(m);
      Sound.playTracks([{ src: c.id, at: 0, vol: 1 }], Sound.mix());
      syncSounds();
    } catch (err) {
      $('#snd-error').textContent = err.name === 'NotAllowedError'
        ? 'Kein Zugriff aufs Mikrofon – im Browser erlauben.' : err.message;
    }
    recording = null;
    renderSound();
  });

  // Pegel beim Aufnehmen: Balken laufen von rechts nach links, dazu Zeit und Hinweis, wenn nichts ankommt.
  function meterLoop(r) {
    const c = $('#snd-meter'), levels = [];
    const color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#3fb950';
    let warned = false;
    const step = () => {
      if (recording !== r) return;
      levels.push(r.level());
      const dpr = window.devicePixelRatio || 1;
      const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
      if (W && H) {
        c.width = W; c.height = H;
        const g = c.getContext('2d'), bw = 4 * dpr, list = levels.slice(-Math.floor(W / bw));
        g.fillStyle = color;
        list.forEach((v, i) => {
          const h = Math.max(dpr, v * H * 0.95);
          g.fillRect(W - (list.length - i) * bw, (H - h) / 2, bw - dpr, h);
        });
      }
      const t = r.elapsed();
      $('#snd-rec-time').textContent = `${Math.min(t, Sound.MAX_REC).toFixed(1)} / ${Sound.MAX_REC.toFixed(1)} s`;
      if (!warned && t > 1.5 && Math.max.apply(null, levels) < 0.02) {
        warned = true;
        $('#snd-error').textContent = 'Kein Ton? Mikrofon prüfen.';
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Bibliothek: umbenennen, anhören, löschen (auch aus allen Ereignissen)
  $('#snd-clips').addEventListener('change', e => {
    const id = e.target.dataset.clipName;
    if (!id) return;
    const m = Sound.mix();
    const c = m.clips.find(x => x.id === id);
    if (c) { c.name = e.target.value.trim().slice(0, 40) || 'Aufnahme'; saveMix(m); renderSound(); }
  });
  $('#snd-clips').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.clipPlay) Sound.playTracks([{ src: b.dataset.clipPlay, at: 0, vol: 1 }], Sound.mix());
    if (b.dataset.clipDel) twoTap(b, () => {
      const id = b.dataset.clipDel;
      const m = Sound.mix();
      m.clips = m.clips.filter(c => c.id !== id);
      for (const ev in m.events) m.events[ev] = m.events[ev].filter(t => t.src !== id);
      saveMix(m);
      Sound.deleteBlob(id);
      renderSound();
    });
  });

  // Ereignisse: Ton wählen, Lautstärke, Spur dazu/weg, abspielen, Standard
  const evOf = el => el.closest('[data-ev]').dataset.ev;
  $('#snd-events').addEventListener('toggle', e => {
    const ev = e.target.dataset && e.target.dataset.ev;
    if (ev) { if (e.target.open) { openEvents.add(ev); drawWaves(); } else openEvents.delete(ev); }
  }, true);
  $('#snd-events').addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.trSrc === undefined && d.trVol === undefined) return;
    const ev = evOf(e.target), m = Sound.mix(), t = m.events[ev][Number(d.trSrc !== undefined ? d.trSrc : d.trVol)];
    if (d.trSrc !== undefined) {
      t.src = e.target.value;
      t.at = fit(m, t.src, t.at);
      Sound.playTracks([{ src: t.src, at: 0, vol: t.vol }], m);
    } else t.vol = Number(e.target.value);
    saveMix(m);
    if (d.trSrc !== undefined) renderSound();
  });
  $('#snd-events').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const ev = evOf(b), m = Sound.mix(), tracks = m.events[ev];
    if (b.dataset.trDel !== undefined) tracks.splice(Number(b.dataset.trDel), 1);
    else if (b.dataset.trAdd !== undefined) {
      // Neue Spur hinten anhängen (nacheinander); verschieben macht sie gleichzeitig.
      const src = m.clips.length ? m.clips[m.clips.length - 1].id : 'pling';
      const end = tracks.reduce((x, t) => Math.max(x, t.at + Sound.durOf(m, t.src)), 0);
      tracks.push({ src, at: fit(m, src, Math.round(end * 10) / 10), vol: 1 });
    } else if (b.dataset.evReset !== undefined) m.events[ev] = Sound.defaultMix().events[ev];
    else if (b.dataset.evPlay !== undefined) {
      const end = Sound.play(ev, true);
      b.closest('details').querySelectorAll('.tl-head').forEach(h => {
        h.style.transition = 'none'; h.style.left = '0'; h.style.display = 'block';
        void h.offsetWidth;
        h.style.transition = `left ${end}s linear`; h.style.left = pct(end);
        setTimeout(() => { h.style.display = ''; }, end * 1000 + 200);
      });
      return;
    } else return;
    saveMix(m);
    renderSound();
  });

  // Balken verschieben (Finger oder Maus). Rastet ein: an Anfang/Ende der anderen Balken (magnetisch), sonst 0.1 s.
  $('#snd-events').addEventListener('pointerdown', e => {
    const bar = e.target.closest('[data-tr-bar]');
    if (!bar) return;
    e.preventDefault();
    const ev = evOf(bar), i = Number(bar.dataset.trBar), m = Sound.mix(), t = m.events[ev][i];
    const w = bar.parentElement.clientWidth, x0 = e.clientX, at0 = t.at;
    let at = at0;
    dragging = true;
    bar.setPointerCapture(e.pointerId);
    bar.classList.add('drag');
    const dur = Sound.durOf(m, t.src);
    const marks = [0];
    m.events[ev].forEach((o, k) => { if (k !== i) marks.push(o.at, o.at + Sound.durOf(m, o.src)); });
    const snap = raw => {
      for (const c of marks) {
        if (Math.abs(raw - c) < 0.15) return c;              // Anfang an Marke
        if (Math.abs(raw + dur - c) < 0.15) return c - dur;  // Ende an Marke
      }
      return Math.round(raw * 10) / 10;
    };
    const move = ev2 => {
      at = fit(m, t.src, Math.round(snap(at0 + (ev2.clientX - x0) / w * Sound.MAX_LEN) * 100) / 100);
      bar.style.left = pct(at);
      bar.querySelector('span').textContent = at.toFixed(1) + ' s';
    };
    const up = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', up);
      bar.removeEventListener('pointercancel', up);
      dragging = false;
      if (at !== at0) { t.at = at; saveMix(m); }
      renderSound();
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up);
    bar.addEventListener('pointercancel', up);
  });

  // ---- Easter Egg: 5 × schnell auf den Titel → «Papierflieger-Jagd» (egg.js) ----
  let brandTaps = [];
  $('#brand').addEventListener('click', () => {
    const now = Date.now();
    brandTaps = brandTaps.filter(t => now - t < 2500).concat(now);
    if (brandTaps.length < 5) return;
    brandTaps = [];
    Egg.open({
      players: () => activePlayers().map(p => ({ id: p.id, name: p.name })),
      name: playerName,
      best: () => (db.settings && db.settings.egg) || null,
      save: best => { if (!db.settings) db.settings = {}; db.settings.egg = best; saveDb(); },
    });
  });

  // ---- Aufnahmen abgleichen (Neon-Tabelle darts_sound) ----

  function toBase64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  }
  function fromBase64(data, mime) {
    const bin = atob(data), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }
  const SOUND_ID = /^[A-Za-z0-9-]{1,40}$/, SOUND_MIME = /^audio\/[A-Za-z0-9.+-]{1,40}$/;

  let soundSyncing = false;
  let soundsDone = '';   // Datenbank und Aufnahmen, die schon vollständig abgeglichen sind – dann keine Abfrage
  async function syncSounds() {
    const ids = Sound.mix().clips.map(c => c.id);
    if (soundSyncing) return;
    const key = cloud.url && ids.length ? JSON.stringify([cloud.url, ids]) : '';
    if (key === soundsDone) return;
    soundsDone = '';
    if (!key) return;
    let missing = false;
    soundSyncing = true;
    try {
      const remote = new Set((await neonQuery('select id from darts_sound')).map(r => r.id));
      for (const id of ids) {
        const blob = await Sound.getBlob(id);
        if (blob && !remote.has(id)) {
          await neonQuery('select darts_sound_put($1, $2, $3)', [id, blob.type || 'audio/webm', await toBase64(blob)]);
        } else if (!blob && remote.has(id)) {
          const rows = await neonQuery('select mime, data from darts_sound where id = $1', [id]);
          if (rows.length && SOUND_MIME.test(rows[0].mime)) await Sound.putBlob(id, fromBase64(rows[0].data, rows[0].mime));
        } else if (!blob) {
          missing = true;   // das andere Gerät hat sie noch nicht hochgeladen
        }
      }
      soundSyncNote = '';
      if (!missing) soundsDone = key;
    } catch (err) {
      soundSyncNote = /darts_sound.*(does not exist|existiert nicht)/i.test(String(err.message))
        ? 'Aufnahmen werden noch nicht abgeglichen: in Neon den Abschnitt «Töne» aus neon.sql ausführen.'
        : 'Abgleich der Aufnahmen: ' + err.message;
    }
    soundSyncing = false;
    if (!$('#view-settings').hidden) renderSound();
  }

  // Sicherungsdatei: Aufnahmen als soundData (base64) mitgeben bzw. übernehmen
  async function soundDataForBackup() {
    const out = {};
    for (const c of Sound.mix().clips) {
      const b = await Sound.getBlob(c.id);
      if (b) out[c.id] = { mime: b.type || 'audio/webm', data: await toBase64(b) };
    }
    return out;
  }
  async function importSoundData(sd) {
    if (!sd || typeof sd !== 'object') return;
    for (const id of Object.keys(sd)) {
      const s = sd[id];
      if (!SOUND_ID.test(id) || !s || !SOUND_MIME.test(s.mime) || typeof s.data !== 'string' || s.data.length > 300000) continue;
      try { await Sound.putBlob(id, fromBase64(s.data, s.mime)); } catch (e) { /* kaputt: weglassen */ }
    }
  }

  $('#btn-cloud-push').addEventListener('click', async e => {
    const b = e.currentTarget;
    b.textContent = 'Gleiche ab …';
    b.textContent = await cloudSync() ? 'Abgeglichen ✓' : 'Jetzt abgleichen';
  });

  // «Von der Datenbank laden»: Stand wählen (die letzten 10 und je einer pro Tag), dann nur die Töne oder alles übernehmen.
  let versions = [], versionSel = null;
  $('#btn-cloud-pull').addEventListener('click', async e => {
    const b = e.currentTarget;
    b.textContent = 'Lade …';
    try {
      versions = await neonQuery(`select id, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
          jsonb_array_length(data->'games') as games,
          (select count(*) from jsonb_array_elements(data->'players') as x(p) where coalesce(x.p->>'deleted', '') <> 'true') as players,
          coalesce(jsonb_array_length(data->'settings'->'sounds'->'clips'), 0) as clips
        from darts_backup
        where id in (select id from darts_backup order by id desc limit 10)
           or id in (select max(id) from darts_backup group by created_at::date)
        order by id desc limit 60`);
      if (!versions.length) throw new Error('Noch nichts in der Datenbank');
      versionSel = null;
      renderVersions();
      $('#cloud-versions').hidden = false;
    } catch (err) {
      cloudError = err.message;
      renderSettings();
    }
    b.textContent = 'Von der Datenbank laden';
  });

  function renderVersions() {
    const when = d => new Date(d).toLocaleString('de-CH', { weekday: 'short', day: '2-digit', month: '2-digit',
      year: 'numeric', hour: '2-digit', minute: '2-digit' });
    $('#cloud-version-list').innerHTML = versions.map(v => {
      const id = Number(v.id), on = id === versionSel;
      return `<li data-version="${id}" class="${on ? 'on' : ''}"><input type="radio" name="version"${on ? ' checked' : ''} aria-label="Stand wählen">` +
        `<span><b>${esc(when(v.at))}</b> <span class="hint">· ${Number(v.games)} Spiele · ${Number(v.players)} Spielende · ` +
        `${Number(v.clips)} Aufnahmen</span></span></li>`;
    }).join('');
    $('#btn-version-sounds').disabled = versionSel === null;
    $('#btn-version-all').disabled = versionSel === null;
  }
  $('#cloud-version-list').addEventListener('click', e => {
    const li = e.target.closest('[data-version]');
    if (!li) return;
    versionSel = Number(li.dataset.version);
    renderVersions();
  });
  $('#btn-version-close').addEventListener('click', () => { $('#cloud-versions').hidden = true; });

  // Nur die Töne (Mischung und Liste der Aufnahmen) aus dem Stand übernehmen; fehlende Aufnahmen holt syncSounds.
  $('#btn-version-sounds').addEventListener('click', async e => {
    const b = e.currentTarget;
    b.textContent = 'Lade …';
    try {
      const rows = await neonQuery("select data->'settings'->'sounds' as s from darts_backup where id = $1", [versionSel]);
      if (!rows.length) throw new Error('Stand nicht mehr vorhanden');
      const s = rows[0].s ? JSON.parse(rows[0].s) : null;
      Darts.cleanData({ players: [], games: [], settings: { sounds: s } });   // Form prüfen, wirft bei Unsinn
      if (!db.settings) db.settings = {};
      if (s) db.settings.sounds = s; else delete db.settings.sounds;
      saveDb();
      b.textContent = 'Töne übernommen ✓';
      setTimeout(() => { b.textContent = 'Nur Töne übernehmen'; }, 3000);
      renderSound();
      syncSounds();
    } catch (err) {
      cloudError = err.message;
      b.textContent = 'Nur Töne übernehmen';
      renderSettings();
    }
  });

  // Alles ersetzen (Notfall): der gewählte Stand wird zum neusten Stand.
  $('#btn-version-all').addEventListener('click', e => {
    const b = e.currentTarget;
    const v = versions.find(x => Number(x.id) === versionSel);
    const newer = v ? db.games.filter(g => g.date > v.at).length : 0;
    twoTap(b, async () => {
      delete b.dataset.armed;
      b.classList.remove('danger');
      b.textContent = 'Lade …';
      try {
        const rows = await neonQuery('select data, (select max(id) from darts_backup) as top from darts_backup where id = $1', [versionSel]);
        if (!rows.length) throw new Error('Stand nicht mehr vorhanden');
        db = Darts.cleanData(JSON.parse(rows[0].data));
        shadow = Darts.snapshot(db);
        save(KEY, db);
        cloud.base = Number(rows[0].top);
        cloud.dirty = versionSel !== cloud.base;   // älterer Stand: als neusten Stand hochladen
        saveCloud();
        applySettings();
        $('#cloud-versions').hidden = true;
        if (cloud.dirty) cloudSync(); else syncSounds();
      } catch (err) {
        cloudError = err.message;
      }
      b.textContent = 'Alles ersetzen';
      renderSettings();
    });
    if (b.dataset.armed && newer) b.textContent = `Sicher? ${newer} neuere Spiele hier weg`;
  });

  // Abgleichen: beim Start, wenn die App wieder sichtbar oder online ist, beim ersten Tippen nach einer Pause und
  // im Takt von Darts.syncDue (jede Minute in Gebrauch, sonst stündlich), damit Neon einschlafen kann.
  window.addEventListener('online', () => cloudSync());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cloudSync(); });
  document.addEventListener('pointerdown', () => {
    const idle = Date.now() - lastUse >= Darts.SYNC_ACTIVE_MS;
    lastUse = Date.now();
    if (idle) cloudSync();
  }, true);
  setInterval(() => {
    if (document.visibilityState === 'visible' && Darts.syncDue(Date.now(), lastUse, lastSync, syncFails)) cloudSync();
  }, 15000);

  // Einrichtungs-SQL steht nur in neon.sql (auch fürs README) und wird beim Aufklappen geladen.
  $('#neon-setup').addEventListener('toggle', () => {
    const pre = $('#neon-sql');
    if (!$('#neon-setup').open || pre.dataset.loaded) return;
    fetch('neon.sql').then(r => r.ok ? r.text() : Promise.reject(r.status))
      .then(sql => { pre.textContent = sql; pre.dataset.loaded = '1'; })
      .catch(() => {});
  });

  // QR-Code: Seiten-Adresse mit dem Zugang nach «#». Der Teil nach «#» geht nie an einen Server.
  $('#btn-cloud-qr').addEventListener('click', () => {
    const box = $('#cloud-qr');
    if (!box.hidden || !cloud.url) { box.hidden = true; return; }
    const link = location.origin + location.pathname + '#neon=' + encodeURIComponent(cloud.url.trim());
    const qr = qrcode(0, 'L');
    qr.addData(link, 'Byte');
    qr.make();
    const n = qr.getModuleCount(), cell = 6, quiet = 4, size = (n + 2 * quiet) * cell;
    const canvas = $('#cloud-qr-canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, size, size);
    g.fillStyle = '#000';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) g.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
      }
    }
    box.hidden = false;
  });

  // Mit dem QR-Code geöffnet: Zugang aus der Adresse holen und die Adresse sofort bereinigen.
  // Übernommen wird erst nach der Admin-PIN – sonst könnte ein fremder Code die Daten umleiten.
  function importFromHash() {
    const m = /^#neon=(.+)$/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    let url;
    try { url = decodeURIComponent(m[1]).trim(); neonEndpoint(url); } catch (err) { return; }
    requireAdmin(() => {
      show('settings');
      $('#cloud-url').value = url;
      $('#btn-cloud-save').click();
    });
  }

  // ---- Bildschirm wach halten ----
  // Nur während eines Spiels: Das Tablet hängt an der Scheibe, zwischen den Würfen soll der Bildschirm nicht ausgehen.
  // Ohne Spiel (oder 10 Minuten ohne Tippen, z. B. ein vergessenes Spiel) darf er wie gewohnt schlafen.
  // Android/Chrome gibt die Sperre frei, sobald die Seite verdeckt ist – daher neu anfordern.

  function releaseWake() {
    clearTimeout(wakeIdle);
    wakeIdle = null;
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
  }
  async function keepAwake() {
    if (!game) { releaseWake(); return; }
    clearTimeout(wakeIdle);
    wakeIdle = setTimeout(releaseWake, WAKE_IDLE_MS);
    if (!('wakeLock' in navigator) || wakeLock || wakeAsking || document.visibilityState !== 'visible') return;
    wakeAsking = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!game || !wakeIdle) { lock.release().catch(() => {}); return; }
      wakeLock = lock;
      lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
    } catch (err) {
      wakeLock = null;
    } finally {
      wakeAsking = false;
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
  document.addEventListener('click', keepAwake);
  keepAwake();

  // ---- Version (aus dem neuesten GitHub-Release, offline der letzte bekannte Stand) ----

  const KEY_VERSION = 'officeDarts.version';
  function showVersion(v) { if (v) $('#app-version').textContent = 'v' + v; }
  try { showVersion(localStorage.getItem(KEY_VERSION)); } catch (e) { /* ignore */ }
  fetch('https://api.github.com/repos/malaxy25/office-darts/releases/latest')
    .then(r => (r.ok ? r.json() : null))
    .then(rel => {
      if (!rel || !rel.tag_name) return;
      const v = rel.tag_name.replace(/^v/, '');
      showVersion(v);
      try { localStorage.setItem(KEY_VERSION, v); } catch (e) { /* ignore */ }
    })
    .catch(() => {});

  // ---- Start ----

  drawBoard();
  applySettings();
  show('play');
  keepAwake();
  cloudSync();
  importFromHash();
  // Service Worker: nötig, damit Browser die Seite als App installieren (Icon, Vollbild).
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
