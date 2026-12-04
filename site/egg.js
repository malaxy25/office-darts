// Easter Egg «Papierflieger-Jagd»: 5 × auf den Titel tippen. 45 Sekunden Ziele abwerfen – Papierflieger, Ballone,
// Kaffeebecher und selten ein goldener Stern (Zeitlupe). 6 Pfeile im Köcher, leer → Köcher antippen zum Nachladen.
// Alles selbst gezeichnet (Canvas). Bestwert mit Person in den Einstellungen (alle Geräte), ohne Zählen der Runden.
(function () {
  'use strict';

  const ROUND = 45;          // Sekunden pro Runde
  const QUIVER = 6;          // Pfeile pro Köcher
  const KINDS = {
    balloon: { pts: 5, r: 34, cross: 7.5 },    // cross: Sekunden für die Bildbreite
    plane: { pts: 10, r: 30, cross: 4 },
    cup: { pts: 25, r: 20, cross: 2.6 },
    star: { pts: 50, r: 22, cross: 3.2 },
  };
  const COLORS = ['#e2504c', '#2fb36b', '#3d8bfd', '#f0b43c', '#c061cb'];

  let el, cv, g, opts, state, raf = 0, last = 0, dpr = 1, W = 0, H = 0;

  function build() {
    el = document.createElement('div');
    el.className = 'egg';
    el.hidden = true;
    el.innerHTML = '<canvas class="egg-canvas"></canvas>' +
      '<button class="egg-close" aria-label="Schliessen">✕</button>' +
      '<div class="egg-panel card"></div>';
    document.body.appendChild(el);
    cv = el.querySelector('canvas');
    g = cv.getContext('2d');
    el.querySelector('.egg-close').addEventListener('click', close);
    cv.addEventListener('pointerdown', tap);
    el.querySelector('.egg-panel').addEventListener('click', panelClick);
    window.addEventListener('resize', () => { if (!el.hidden) size(); });
  }

  function size() {
    dpr = window.devicePixelRatio || 1;
    W = el.clientWidth; H = el.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function bestText() {
    const b = opts.best();
    return b && b.score ? `Bestwert: <b>${b.score}</b> von ${esc(opts.name(b.by))}` : 'Noch kein Bestwert.';
  }

  function panel(html) {
    const p = el.querySelector('.egg-panel');
    p.innerHTML = html;
    p.hidden = !html;
  }

  function startPanel() {
    panel('<h2>Papierflieger-Jagd</h2>' +
      `<p class="hint">${ROUND} Sekunden: Ziele antippen. Ballon 5, Flieger 10, Kaffeebecher 25, goldener Stern 50 und Zeitlupe.
        ${QUIVER} Pfeile im Köcher – leer? Köcher unten rechts antippen.</p>` +
      `<p>${bestText()}</p><div class="row buttons"><button class="primary" data-egg="start">Start</button></div>`);
  }

  function open(o) {
    opts = o;
    if (!el) build();
    el.hidden = false;
    size();
    state = null;
    startPanel();
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }
  function close() {
    el.hidden = true;
    cancelAnimationFrame(raf);
    state = null;
  }

  function start() {
    panel('');
    state = { t: ROUND, score: 0, darts: QUIVER, targets: [], fx: [], spawn: 0.4, slow: 0, nextStar: 8 + Math.random() * 10, over: false };
  }

  // ---- Ziele ----

  function spawn() {
    const s = state, elapsed = ROUND - s.t;
    let kind = Math.random();
    kind = kind < 0.4 ? 'balloon' : kind < 0.8 ? 'plane' : 'cup';
    if (elapsed > s.nextStar) { kind = 'star'; s.nextStar = elapsed + 12 + Math.random() * 10; }
    const k = KINDS[kind], fromLeft = Math.random() < 0.5;
    const speed = (W + 2 * k.r) / (k.cross * (0.85 + Math.random() * 0.3)) * (1 + elapsed / ROUND * 0.35);
    const top = 70, bottom = H - 120;
    s.targets.push({
      kind, r: k.r, pts: k.pts,
      x: kind === 'balloon' ? W * (0.1 + Math.random() * 0.8) : fromLeft ? -k.r : W + k.r,
      y: kind === 'balloon' ? bottom + k.r : top + Math.random() * (bottom - top) * 0.85,
      vx: (fromLeft ? 1 : -1) * speed * (kind === 'balloon' ? 0.35 : 1),
      vy: kind === 'balloon' ? -(H / 7) * (0.8 + Math.random() * 0.4) : 0,
      phase: Math.random() * 6.3, color: COLORS[Math.floor(Math.random() * COLORS.length)], age: 0,
    });
  }

  function update(dt) {
    const s = state;
    if (!s || s.over) return;
    const real = dt;
    if (s.slow > 0) { s.slow -= real; dt *= 0.4; }
    s.t -= real;
    if (s.t <= 0) { s.t = 0; finish(); return; }
    // Etwas dichter gegen Schluss, höchstens 8 Ziele gleichzeitig
    s.spawn -= dt;
    if (s.spawn <= 0 && s.targets.length < 8) {
      spawn();
      s.spawn = 0.95 - (ROUND - s.t) / ROUND * 0.4;
    }
    for (const t of s.targets) {
      t.age += dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.kind === 'plane') t.y += Math.sin(t.age * 3 + t.phase) * 30 * dt;
      if (t.kind === 'balloon') t.x += Math.sin(t.age * 1.5 + t.phase) * 20 * dt;
    }
    s.targets = s.targets.filter(t => t.x > -3 * t.r && t.x < W + 3 * t.r && t.y > -3 * t.r);
    s.fx = s.fx.filter(f => (f.life -= real) > 0);
  }

  // ---- Tippen ----

  const quiverBox = () => ({ x: W - 170, y: H - 90, w: 160, h: 80 });

  function tap(e) {
    const s = state;
    if (!s || s.over) return;
    e.preventDefault();
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const q = quiverBox();
    if (x >= q.x && y >= q.y) {
      if (s.darts < QUIVER) { s.darts = QUIVER; s.fx.push({ kind: 'text', x: q.x + 40, y: q.y - 10, text: 'Nachgeladen', life: 0.8, max: 0.8, color: '#fff' }); }
      return;
    }
    if (!s.darts) {
      s.fx.push({ kind: 'text', x, y, text: 'Köcher leer!', life: 0.8, max: 0.8, color: '#e2504c' });
      return;
    }
    s.darts--;
    // vorderstes Ziel unter dem Finger (etwas Toleranz für Finger)
    let hit = null;
    for (let i = s.targets.length - 1; i >= 0; i--) {
      const t = s.targets[i];
      if (Math.hypot(t.x - x, t.y - y) < t.r + 10) { hit = t; break; }
    }
    s.fx.push({ kind: 'dart', x, y, life: 0.5, max: 0.5 });
    if (!hit) return;
    s.targets.splice(s.targets.indexOf(hit), 1);
    s.score += hit.pts;
    s.fx.push({ kind: 'text', x: hit.x, y: hit.y - hit.r, text: '+' + hit.pts, life: 0.9, max: 0.9, color: hit.kind === 'star' ? '#f0b43c' : '#fff' });
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * 6.3, v = 60 + Math.random() * 120;
      s.fx.push({ kind: 'bit', x: hit.x, y: hit.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, max: 0.6, color: hit.kind === 'star' ? '#f0b43c' : hit.color });
    }
    if (hit.kind === 'star') s.slow = 3;
    if (window.Sound && Sound.isOn()) Sound.playTracks([{ src: hit.kind === 'star' ? 'xylophon' : 'pling', at: 0, vol: 0.5 }], Sound.mix());
  }

  function finish() {
    const s = state;
    s.over = true;
    const b = opts.best(), record = s.score > 0 && (!b || s.score > b.score);
    if (window.Sound && Sound.isOn()) Sound.playTracks([{ src: record ? 'tada' : 'kuckuck', at: 0, vol: 0.8 }], Sound.mix());
    const people = opts.players();
    panel(`<h2>${s.score} Punkte</h2>` +
      (record
        ? '<p><b>Neuer Bestwert!</b> Wer hat gespielt?</p>' + (people.length
          ? '<div class="chips">' + people.map(p => `<button data-egg-who="${esc(p.id)}">${esc(p.name)}</button>`).join('') + '</div>'
          : '<p class="hint">Noch keine Spielenden erfasst – Bestwert wird nicht gespeichert.</p>')
        : `<p>${bestText()}</p>`) +
      '<div class="row buttons"><button class="primary" data-egg="start">Nochmals</button><button data-egg="close">Schliessen</button></div>');
  }

  function panelClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.egg === 'start') start();
    else if (b.dataset.egg === 'close') close();
    else if (b.dataset.eggWho && state) {
      opts.save({ score: state.score, by: b.dataset.eggWho, at: new Date().toISOString() });
      b.closest('.chips').outerHTML = `<p>Gespeichert: ${esc(opts.name(b.dataset.eggWho))} ✓</p>`;
    }
  }

  // ---- Zeichnen ----

  function drawBackground() {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#6db3f2'); sky.addColorStop(1, '#cfe8fb');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.8)';
    for (const [cx, cy, s] of [[0.15, 0.2, 1], [0.55, 0.12, 1.3], [0.85, 0.3, 0.9]]) {
      const x = cx * W, y = cy * H;
      for (const [dx, dy, r] of [[0, 0, 26], [28, -10, 32], [58, 0, 24]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, 7); g.fill(); }
    }
    // Häuserzeile
    g.fillStyle = '#4a5568';
    const base = H - 40;
    for (let i = 0, x = 0; x < W; i++) {
      const w = 50 + ((i * 37) % 40), h = 60 + ((i * 53) % 90);
      g.fillRect(x, base - h, w - 6, h);
      x += w;
    }
    g.fillStyle = '#2d3748'; g.fillRect(0, base, W, 40);
  }

  function drawTarget(t) {
    g.save();
    g.translate(t.x, t.y);
    if (t.kind === 'balloon') {
      g.strokeStyle = '#555'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, t.r); g.quadraticCurveTo(8, t.r + 20, 0, t.r + 40); g.stroke();
      g.fillStyle = t.color;
      g.beginPath(); g.ellipse(0, 0, t.r * 0.85, t.r, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.4)';
      g.beginPath(); g.ellipse(-t.r * 0.3, -t.r * 0.35, t.r * 0.18, t.r * 0.3, -0.4, 0, 7); g.fill();
    } else if (t.kind === 'plane') {
      if (t.vx < 0) g.scale(-1, 1);
      g.rotate(Math.sin(t.age * 3 + t.phase) * 0.15);
      g.fillStyle = '#fff'; g.strokeStyle = '#8a99ad'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(t.r, 0); g.lineTo(-t.r, -t.r * 0.55); g.lineTo(-t.r * 0.5, 0); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#dde5ef';
      g.beginPath(); g.moveTo(t.r, 0); g.lineTo(-t.r * 0.5, 0); g.lineTo(-t.r * 0.8, t.r * 0.45); g.closePath(); g.fill(); g.stroke();
    } else if (t.kind === 'cup') {
      g.rotate(t.age * 4 * Math.sign(t.vx));
      g.fillStyle = '#fff'; g.strokeStyle = '#6b4f3a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-t.r * 0.8, -t.r * 0.7); g.lineTo(t.r * 0.8, -t.r * 0.7); g.lineTo(t.r * 0.6, t.r * 0.8); g.lineTo(-t.r * 0.6, t.r * 0.8); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(t.r * 0.85, 0, t.r * 0.35, -1.4, 1.4); g.stroke();
      g.fillStyle = '#6b4f3a'; g.fillRect(-t.r * 0.7, -t.r * 0.7, t.r * 1.4, t.r * 0.25);
    } else {
      g.rotate(t.age * 2);
      g.fillStyle = '#f0b43c'; g.strokeStyle = '#b07d10'; g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? t.r * 0.45 : t.r;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fill(); g.stroke();
    }
    g.restore();
  }

  function drawHud(s) {
    g.fillStyle = 'rgba(20,24,31,.75)';
    g.fillRect(0, 0, W, 54);
    g.fillStyle = '#fff'; g.font = '700 22px system-ui, sans-serif'; g.textBaseline = 'middle';
    g.textAlign = 'left'; g.fillText(`Punkte ${s.score}`, 16, 27);
    g.textAlign = 'center'; g.fillStyle = s.t < 10 ? '#f0b43c' : '#fff'; g.fillText(`${Math.ceil(s.t)} s`, W / 2, 27);
    if (s.slow > 0) { g.fillStyle = '#f0b43c'; g.fillText('Zeitlupe', W / 2 + 90, 27); }
    // Köcher
    const q = quiverBox();
    g.fillStyle = 'rgba(20,24,31,.75)'; g.fillRect(q.x, q.y, q.w, q.h);
    for (let i = 0; i < QUIVER; i++) {
      const x = q.x + 16 + i * 23;
      g.strokeStyle = i < s.darts ? '#fff' : 'rgba(255,255,255,.2)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, q.y + 14); g.lineTo(x, q.y + 50); g.stroke();
      g.fillStyle = i < s.darts ? '#e2504c' : 'rgba(255,255,255,.2)';
      g.beginPath(); g.moveTo(x - 6, q.y + 50); g.lineTo(x + 6, q.y + 50); g.lineTo(x, q.y + 62); g.closePath(); g.fill();
    }
    g.textAlign = 'center'; g.font = '600 13px system-ui, sans-serif';
    const pulse = !s.darts && Math.floor(performance.now() / 300) % 2;
    g.fillStyle = !s.darts ? (pulse ? '#f0b43c' : '#fff') : 'rgba(255,255,255,.6)';
    g.fillText(s.darts ? 'Köcher' : 'Antippen: nachladen', q.x + q.w / 2, q.y + 72);
  }

  function drawFx(s) {
    for (const f of s.fx) {
      const a = f.life / f.max;
      g.globalAlpha = a;
      if (f.kind === 'text') {
        g.fillStyle = f.color; g.font = '800 24px system-ui, sans-serif'; g.textAlign = 'center';
        g.fillText(f.text, f.x, f.y - (1 - a) * 30);
      } else if (f.kind === 'bit') {
        const t = f.max - f.life;
        g.fillStyle = f.color; g.fillRect(f.x + f.vx * t - 3, f.y + f.vy * t + 200 * t * t - 3, 6, 6);
      } else {
        g.strokeStyle = '#222'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x + 14, f.y + 14); g.stroke();
        g.fillStyle = '#e2504c'; g.beginPath(); g.arc(f.x, f.y, 4, 0, 7); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    drawBackground();
    if (state) {
      for (const t of state.targets) drawTarget(t);
      drawFx(state);
      drawHud(state);
    }
    raf = requestAnimationFrame(frame);
  }

  window.Egg = { open };
})();
