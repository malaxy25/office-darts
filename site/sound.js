// Töne für Office Darts. Pro Ereignis eine Mischung aus Spuren: jede Spur ist ein eingebauter Ton (selbst erzeugt mit
// Web Audio, keine Dateien, keine Lizenzen) oder eine eigene Aufnahme, mit Startzeit und Lautstärke – so laufen Töne
// nacheinander oder gleichzeitig. Die Mischung liegt in den Einstellungen (Abgleich, Sicherung); die Aufnahmen selbst
// liegen in IndexedDB und werden von app.js über eine eigene Neon-Tabelle abgeglichen.
// Ein/Aus gilt nur für dieses Gerät (Standard: aus, Büro).
(function () {
  'use strict';

  const KEY_ON = 'officeDarts.soundOn';
  const MAX_LEN = 6;       // Länge einer Mischung (s)
  const MAX_TRACKS = 6;    // Spuren je Ereignis
  const MAX_REC = 4;       // Länge einer Aufnahme (s)

  const EVENTS = [
    { id: 'miss', name: 'Daneben', src: 'plopp' },
    { id: 'miss3', name: 'Dreimal daneben', src: 'wahwah' },
    { id: 'bust', name: 'Überworfen', src: 'boing' },
    { id: 'ton', name: '100 und mehr', src: 'pling' },
    { id: 'max', name: '180', src: 'tusch' },
    { id: 'win', name: 'Sieg', src: 'fanfare' },
  ];

  const isOn = () => localStorage.getItem(KEY_ON) === '1';
  const setOn = on => { try { localStorage.setItem(KEY_ON, on ? '1' : '0'); } catch (e) { /* voll */ } };

  // ---- Audio ----

  let ctx = null;
  function audio() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // Browser spielen erst nach einer Berührung: bei jedem Tippen freischalten.
  document.addEventListener('pointerdown', () => { if (ctx || isOn()) audio(); }, true);

  const NOTE = { G4: 392, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, B6: 1975.5 };

  function tone(a, out, t, f, d, o = {}) {
    const osc = a.createOscillator(), g = a.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
    if (o.vib) {   // Vibrato
      const lfo = a.createOscillator(), lg = a.createGain();
      lfo.frequency.value = o.vib; lg.gain.value = f * 0.03;
      lfo.connect(lg).connect(osc.frequency); lfo.start(t); lfo.stop(t + d);
    }
    const vol = o.vol || 0.15;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    if (!o.decay) g.gain.setValueAtTime(vol, t + Math.max(0.02, d * 0.6));   // decay: gleich abklingen (Glocke)
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let last = g;
    if (o.lowpass) {
      const lp = a.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = o.lowpass;
      g.connect(lp); last = lp;
    }
    osc.connect(g); last.connect(out);
    osc.start(t); osc.stop(t + d + 0.05);
  }
  function noise(a, out, t, d, vol, freq) {
    const n = Math.max(1, Math.floor(a.sampleRate * d));
    const buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq || 1500;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(g).connect(out);
    s.start(t);
  }
  function seq(a, out, t, notes, o) {
    let x = t;
    for (const [n, d] of notes) { if (n) tone(a, out, x, NOTE[n] || n, d * 0.95, o); x += d; }
  }

  const FANFARE = [['G4', .12], ['C5', .12], ['E5', .12], ['G5', .3], ['E5', .12], ['G5', .7]];
  // Eingebaute Töne: Name, Dauer (s), play(Audio, Ausgang, Start)
  const MELODIES = {
    fanfare: { name: 'Fanfare', dur: 1.5, play: (a, o, t) => {
      seq(a, o, t, FANFARE, { type: 'triangle', vol: .25 });
      seq(a, o, t, FANFARE, { type: 'square', vol: .06 });
    } },
    marsch: { name: 'Siegesmarsch', dur: 2.2, play: (a, o, t) =>
      seq(a, o, t, [['C5', .16], [null, .04], ['C5', .16], [null, .04], ['C5', .16], ['G5', .5], ['E5', .16],
        ['G5', .16], ['C6', .8]], { type: 'square', vol: .1 }) },
    tusch: { name: 'Tusch', dur: .7, play: (a, o, t) => {
      for (const n of ['C5', 'E5', 'G5', 'C6']) tone(a, o, t, NOTE[n], .7, { type: 'sawtooth', vol: .06, lowpass: 3000 });
      noise(a, o, t, .6, .5, 4000);
    } },
    wirbel: { name: 'Trommelwirbel', dur: 1.9, play: (a, o, t) => {
      for (let i = 0; i < 24; i++) noise(a, o, t + i * .04, .05, .1 + i * .012, 900);
      noise(a, o, t + .98, .9, .6, 5000);
      tone(a, o, t + .98, NOTE.C5, .5, { type: 'triangle', vol: .2 });
    } },
    pling: { name: 'Pling', dur: .45, play: (a, o, t) => {
      tone(a, o, t, NOTE.E6, .09, { type: 'sine', vol: .25 });
      tone(a, o, t + .09, NOTE.B6, .35, { type: 'sine', vol: .2 });
    } },
    plopp: { name: 'Plopp', dur: .2, play: (a, o, t) => tone(a, o, t, 320, .16, { type: 'sine', to: 60, vol: .4 }) },
    boing: { name: 'Boing', dur: .45, play: (a, o, t) => tone(a, o, t, 110, .4, { type: 'triangle', to: 520, vol: .3, vib: 18 }) },
    wahwah: { name: 'Wah-wah', dur: 1.8, play: (a, o, t) =>
      seq(a, o, t, [[392, .3], [370, .3], [349, .3], [330, .9]], { type: 'sawtooth', vol: .12, lowpass: 900, vib: 6 }) },
    applaus: { name: 'Applaus', dur: 2.2, play: (a, o, t) => {
      for (let i = 0; i < 70; i++) {
        const x = Math.random() * 2, fade = x > 1.4 ? (2.1 - x) / 0.7 : 1;
        noise(a, o, t + x, .03 + Math.random() * .04, (.1 + Math.random() * .25) * fade, 1000 + Math.random() * 1800);
      }
    } },
    jubel: { name: 'Jubel', dur: 2, play: (a, o, t) => {
      for (let i = 0; i < 8; i++) tone(a, o, t + Math.random() * .2, 220 + Math.random() * 220, 1.8,
        { type: 'sawtooth', vol: .035, lowpass: 1300, vib: 4 + Math.random() * 4 });
      noise(a, o, t, 1.9, .18, 900);
    } },
    glocke: { name: 'Glocke', dur: 1.6, play: (a, o, t) => {
      [[1, .25], [2, .12], [2.76, .08], [5.4, .04]].forEach(([k, v]) => tone(a, o, t, 880 * k, 1.6, { type: 'sine', vol: v, decay: true }));
    } },
    gong: { name: 'Gong', dur: 2.5, play: (a, o, t) => {
      [[1, .3], [1.48, .15], [2.1, .1], [2.9, .07], [3.7, .05]].forEach(([k, v]) => tone(a, o, t, 110 * k, 2.5, { type: 'sine', vol: v, decay: true }));
      noise(a, o, t, .3, .2, 400);
    } },
    xylophon: { name: 'Xylophon', dur: .9, play: (a, o, t) => {
      ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => {
        tone(a, o, t + i * .12, NOTE[n], .5, { type: 'sine', vol: .3, decay: true });
        tone(a, o, t + i * .12, NOTE[n] * 4, .15, { type: 'sine', vol: .06, decay: true });
      });
    } },
    tada: { name: 'Ta-da', dur: 1.05, play: (a, o, t) => {
      for (const n of ['G4', 'C5', 'E5']) tone(a, o, t, NOTE[n], .14, { type: 'triangle', vol: .12 });
      for (const n of ['C5', 'F5', 'A5', 'C6']) tone(a, o, t + .2, NOTE[n], .85, { type: 'triangle', vol: .12 });
    } },
    laser: { name: 'Laser', dur: .35, play: (a, o, t) => tone(a, o, t, 1800, .3, { type: 'square', to: 180, vol: .1 }) },
    pfiff: { name: 'Pfiff', dur: .75, play: (a, o, t) => {
      tone(a, o, t, 1600, .25, { type: 'sine', to: 2600, vol: .2 });
      tone(a, o, t + .3, 2500, .45, { type: 'sine', to: 1400, vol: .2 });
    } },
    sirene: { name: 'Sirene', dur: 2, play: (a, o, t) => {
      for (let i = 0; i < 4; i++) tone(a, o, t + i * .5, i % 2 ? 950 : 600, .5, { type: 'sawtooth', to: i % 2 ? 600 : 950, vol: .07, lowpass: 2200 });
    } },
    kuckuck: { name: 'Kuckuck', dur: .75, play: (a, o, t) => {
      tone(a, o, t, NOTE.E5, .25, { type: 'triangle', vol: .3 });
      tone(a, o, t + .35, NOTE.C5, .4, { type: 'triangle', vol: .3 });
    } },
    hupe: { name: 'Hupe', dur: .85, play: (a, o, t) => {
      for (const f of [466, 554, 698]) tone(a, o, t, f, .8, { type: 'sawtooth', vol: .06, lowpass: 2500 });
    } },
    herz: { name: 'Herzschlag', dur: 1.4, play: (a, o, t) => {
      for (const x of [0, .25, .8, 1.05]) tone(a, o, t + x, 70, .2, { type: 'sine', to: 40, vol: .6, decay: true });
    } },
  };

  // ---- Aufnahmen (IndexedDB: id, blob) ----

  let dbp = null;
  function idb() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('officeDarts.sound', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('clips', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function store(mode, fn) {
    const d = await idb();
    return new Promise((res, rej) => {
      const tx = d.transaction('clips', mode);
      const req = fn(tx.objectStore('clips'));
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = () => rej(tx.error);
    });
  }
  const getBlob = id => store('readonly', s => s.get(id)).then(r => r ? r.blob : null).catch(() => null);
  const putBlob = (id, blob) => store('readwrite', s => s.put({ id, blob }));
  const deleteBlob = id => { decoded.delete(id); return store('readwrite', s => s.delete(id)).catch(() => {}); };

  const decoded = new Map();
  async function buffer(id) {
    if (decoded.has(id)) return decoded.get(id);
    const blob = await getBlob(id);
    if (!blob) return null;
    const a = audio();
    const data = await blob.arrayBuffer();
    const b = await new Promise((res, rej) => a.decodeAudioData(data, res, rej));
    decoded.set(id, b);
    return b;
  }

  // Stille am Anfang und Ende überspringen: { off, dur } in s.
  function trim(b) {
    const ch = b.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
    const th = Math.max(0.01, peak * 0.08);
    let s = 0, e = ch.length - 1;
    while (s < e && Math.abs(ch[s]) < th) s++;
    while (e > s && Math.abs(ch[e]) < th) e--;
    const pad = 0.04 * b.sampleRate;
    s = Math.max(0, s - pad); e = Math.min(ch.length, e + pad);
    const r = x => Math.round(x / b.sampleRate * 100) / 100;
    return { off: r(s), dur: Math.max(0.1, r(e - s)) };
  }

  // Mikrofon aufnehmen (höchstens MAX_REC s). done → { id, blob, off, dur } (in IndexedDB gespeichert).
  async function record() {
    if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('Aufnehmen geht in diesem Browser nicht');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    let rec;
    try { rec = new MediaRecorder(stream, { audioBitsPerSecond: 32000 }); } catch (e) { rec = new MediaRecorder(stream); }
    const parts = [];
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    const stopped = new Promise(res => { rec.onstop = res; });
    // Pegel fürs Anzeigen (0..1) – über den Analyser, nicht über den Ausgang (sonst Rückkopplung)
    const a = audio(), mic = a.createMediaStreamSource(stream), an = a.createAnalyser();
    an.fftSize = 1024;
    mic.connect(an);
    const data = new Float32Array(an.fftSize);
    const level = () => {
      an.getFloatTimeDomainData(data);
      let p = 0;
      for (let i = 0; i < data.length; i++) { const v = Math.abs(data[i]); if (v > p) p = v; }
      return Math.min(1, p);
    };
    const started = performance.now();
    rec.start();
    const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), MAX_REC * 1000);
    const done = stopped.then(async () => {
      mic.disconnect();
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(parts, { type: (rec.mimeType || 'audio/webm').split(';')[0] });
      if (!blob.size) throw new Error('Nichts aufgenommen');
      const id = 'r-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      await putBlob(id, blob);
      const b = await buffer(id);
      return { id, blob, ...trim(b) };
    });
    return { stop: () => { clearTimeout(timer); if (rec.state !== 'inactive') rec.stop(); }, done, level,
      elapsed: () => (performance.now() - started) / 1000 };
  }

  // ---- Tonkurven ----
  // Eingebaute Töne einmal offline rechnen; Aufnahmen dekodieren. wave(src, n, full) → { peaks, a, b }:
  // n Spitzenwerte (0..1); bei full die ganze Aufnahme, a/b = Anteil des verwendeten Teils (Rest ist abgeschnittene Stille).

  const rendered = new Map();
  function renderMelody(id) {
    if (!rendered.has(id)) {
      const m = MELODIES[id], O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!O) return Promise.resolve(null);
      const off = new O(1, Math.ceil(22050 * (m.dur + 0.1)), 22050);
      m.play(off, off.destination, 0);
      rendered.set(id, off.startRendering());
    }
    return rendered.get(id);
  }
  function peaksOf(b, from, len, n) {
    const ch = b.getChannelData(0), s0 = Math.floor(from * b.sampleRate), cnt = Math.max(1, Math.floor(len * b.sampleRate));
    const out = new Float32Array(n);
    let top = 0;
    for (let i = 0; i < n; i++) {
      let p = 0;
      const a = s0 + Math.floor(i * cnt / n), e = Math.min(ch.length, s0 + Math.floor((i + 1) * cnt / n));
      for (let k = a; k < e; k++) { const v = Math.abs(ch[k]); if (v > p) p = v; }
      out[i] = p; if (p > top) top = p;
    }
    if (top > 0) for (let i = 0; i < n; i++) out[i] /= top;
    return out;
  }
  async function wave(src, n, full) {
    try {
      if (MELODIES[src]) {
        const b = await renderMelody(src);
        return b && { peaks: peaksOf(b, 0, MELODIES[src].dur, n), a: 0, b: 1 };
      }
      const clip = mix().clips.find(c => c.id === src);
      const b = clip && await buffer(src);
      if (!b) return null;
      if (!full) return { peaks: peaksOf(b, clip.off, clip.dur, n), a: 0, b: 1 };
      return { peaks: peaksOf(b, 0, b.duration, n), a: clip.off / b.duration, b: (clip.off + clip.dur) / b.duration };
    } catch (e) { return null; }
  }

  // ---- Mischung ----
  // mix = { clips: [{ id, name, off, dur }], events: { <ev>: [{ src, at, vol }] } } – src: eingebauter Ton oder Aufnahme-id

  let source = () => null;   // app.js liefert die Mischung aus den Einstellungen

  function defaultMix() {
    const events = {};
    for (const e of EVENTS) events[e.id] = [{ src: e.src, at: 0, vol: 1 }];
    return { clips: [], events };
  }
  // Mischung aus den Einstellungen, bereinigt (fehlende Ereignisse mit Standard, unbekannte Quellen weg).
  function mix() {
    const m = source() || {};
    const out = defaultMix();
    out.clips = (Array.isArray(m.clips) ? m.clips : []).filter(c => c && typeof c.id === 'string')
      .map(c => ({ id: c.id, name: String(c.name || 'Aufnahme').slice(0, 40), off: +c.off || 0, dur: Math.min(MAX_REC, +c.dur || 1) }));
    const known = src => !!MELODIES[src] || out.clips.some(c => c.id === src);
    if (m.events && typeof m.events === 'object') {
      for (const e of EVENTS) {
        const list = m.events[e.id];
        if (Array.isArray(list)) out.events[e.id] = list.filter(t => t && known(t.src)).slice(0, MAX_TRACKS)
          .map(t => ({ src: t.src, at: Math.max(0, Math.min(MAX_LEN, +t.at || 0)), vol: Math.max(0, Math.min(1, t.vol == null ? 1 : +t.vol)) }));
      }
    }
    return out;
  }
  const durOf = (m, src) => MELODIES[src] ? MELODIES[src].dur : ((m.clips.find(c => c.id === src) || {}).dur || 0);
  const nameOf = (m, src) => MELODIES[src] ? MELODIES[src].name : ((m.clips.find(c => c.id === src) || {}).name || '?');

  // Spuren abspielen; gibt die Gesamtdauer zurück.
  function playTracks(tracks, m) {
    const a = audio();
    if (!a) return 0;
    const t0 = a.currentTime + 0.03;
    let end = 0;
    for (const tr of tracks) {
      const g = a.createGain();
      g.gain.value = tr.vol;
      g.connect(a.destination);
      end = Math.max(end, tr.at + durOf(m, tr.src));
      if (MELODIES[tr.src]) { MELODIES[tr.src].play(a, g, t0 + tr.at); continue; }
      const clip = m.clips.find(c => c.id === tr.src);
      buffer(tr.src).then(b => {
        if (!b) return;
        const s = a.createBufferSource();
        s.buffer = b; s.connect(g);
        s.start(Math.max(a.currentTime, t0 + tr.at), clip.off, clip.dur);
      }).catch(() => { /* Aufnahme nicht lesbar */ });
    }
    return end;
  }
  // Ereignis abspielen; force: auch wenn die Töne aus sind (Vorhören).
  function play(ev, force) {
    if (!isOn() && !force) return 0;
    const m = mix();
    return playTracks(m.events[ev] || [], m);
  }

  // Aufnahmen für alle Ereignisse vorab dekodieren, damit sie im Spiel ohne Verzögerung kommen.
  function preload() {
    if (!ctx) return;
    for (const c of mix().clips) buffer(c.id).catch(() => {});
  }

  window.Sound = { EVENTS, MELODIES, MAX_LEN, MAX_TRACKS, MAX_REC, isOn, setOn, mix, defaultMix, durOf, nameOf,
    play, playTracks, preload, record, wave, getBlob, putBlob, deleteBlob, setSource: fn => { source = fn; } };
})();
