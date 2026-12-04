// Töne für Office Darts: eingebaute Melodien (selbst erzeugt mit Web Audio, keine Dateien, keine Lizenzen) und eigene
// Aufnahmen (Mikrofon, IndexedDB – bleiben nur auf diesem Gerät, nicht in Datenbank und Sicherung).
// Pro Ereignis: erst die Melodie, danach eine zufällige der eigenen Aufnahmen. Standard: Töne aus (Büro).
(function () {
  'use strict';

  const KEY = 'officeDarts.sound';
  const EVENTS = [
    { id: 'miss', name: 'Daneben', melody: 'plopp' },
    { id: 'miss3', name: 'Dreimal daneben', melody: 'wahwah' },
    { id: 'bust', name: 'Überworfen', melody: 'boing' },
    { id: 'ton', name: '100 und mehr', melody: 'pling' },
    { id: 'max', name: '180', melody: 'tusch' },
    { id: 'win', name: 'Sieg', melody: 'fanfare' },
  ];
  const MAX_CLIPS = 3;      // Aufnahmen je Ereignis
  const MAX_SECS = 4;       // Länge einer Aufnahme

  // ---- Einstellungen (nur dieses Gerät) ----

  function config() {
    let c = null;
    try { c = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* kaputt → Standard */ }
    c = c && typeof c === 'object' ? c : {};
    c.on = !!c.on;
    c.melody = c.melody || {};
    for (const e of EVENTS) if (!(e.id in c.melody)) c.melody[e.id] = e.melody;
    return c;
  }
  function setConfig(c) {
    try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* voll */ }
  }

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
  document.addEventListener('pointerdown', () => { if (ctx || config().on) audio(); }, true);

  const NOTE = { G4: 392, A4: 440, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880,
    C6: 1046.5, E6: 1318.5, B6: 1975.5 };

  function tone(a, t, f, d, o = {}) {
    const osc = a.createOscillator(), g = a.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + d);
    if (o.vib) {   // Vibrato fürs Wah-wah
      const lfo = a.createOscillator(), lg = a.createGain();
      lfo.frequency.value = o.vib; lg.gain.value = f * 0.03;
      lfo.connect(lg).connect(osc.frequency); lfo.start(t); lfo.stop(t + d);
    }
    const vol = o.vol || 0.15;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.setValueAtTime(vol, t + Math.max(0.02, d * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let out = g;
    if (o.lowpass) {
      const f2 = a.createBiquadFilter();
      f2.type = 'lowpass'; f2.frequency.value = o.lowpass;
      g.connect(f2); out = f2;
    }
    osc.connect(g); out.connect(a.destination);
    osc.start(t); osc.stop(t + d + 0.05);
  }
  function noise(a, t, d, vol, freq) {
    const n = Math.max(1, Math.floor(a.sampleRate * d));
    const buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq || 1500;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f).connect(g).connect(a.destination);
    s.start(t);
  }
  // Folge von [Note, Dauer]; gibt die Gesamtdauer zurück.
  function seq(a, t, notes, o) {
    let x = t;
    for (const [n, d] of notes) { if (n) tone(a, x, NOTE[n] || n, d * 0.95, o); x += d; }
    return x - t;
  }

  // Jede Melodie spielt ab Zeit t und gibt ihre Dauer (s) zurück.
  const MELODIES = {
    fanfare: { name: 'Fanfare', play: (a, t) => {
      seq(a, t, [['G4', .12], ['C5', .12], ['E5', .12], ['G5', .3], ['E5', .12], ['G5', .7]], { type: 'triangle', vol: .25 });
      return seq(a, t, [['G4', .12], ['C5', .12], ['E5', .12], ['G5', .3], ['E5', .12], ['G5', .7]], { type: 'square', vol: .06 });
    } },
    marsch: { name: 'Siegesmarsch', play: (a, t) =>
      seq(a, t, [['C5', .16], [null, .04], ['C5', .16], [null, .04], ['C5', .16], ['G5', .5], ['E5', .16], ['G5', .16],
        ['C6', .8]], { type: 'square', vol: .1 }) },
    tusch: { name: 'Tusch', play: (a, t) => {
      for (const n of ['C5', 'E5', 'G5', 'C6']) tone(a, t, NOTE[n], .7, { type: 'sawtooth', vol: .06, lowpass: 3000 });
      noise(a, t, .6, .5, 4000);
      return .7;
    } },
    wirbel: { name: 'Trommelwirbel', play: (a, t) => {
      for (let i = 0; i < 24; i++) noise(a, t + i * .04, .05, .1 + i * .012, 900);
      noise(a, t + .98, .9, .6, 5000);
      tone(a, t + .98, NOTE.C5, .5, { type: 'triangle', vol: .2 });
      return 1.9;
    } },
    pling: { name: 'Pling', play: (a, t) => {
      tone(a, t, NOTE.E6, .09, { type: 'sine', vol: .25 });
      tone(a, t + .09, NOTE.B6, .35, { type: 'sine', vol: .2 });
      return .45;
    } },
    plopp: { name: 'Plopp', play: (a, t) => { tone(a, t, 320, .16, { type: 'sine', to: 60, vol: .4 }); return .18; } },
    boing: { name: 'Boing', play: (a, t) => {
      tone(a, t, 110, .4, { type: 'triangle', to: 520, vol: .3, vib: 18 });
      return .42;
    } },
    wahwah: { name: 'Wah-wah', play: (a, t) =>
      seq(a, t, [[392, .3], [370, .3], [349, .3], [330, .9]], { type: 'sawtooth', vol: .12, lowpass: 900, vib: 6 }) },
  };

  // ---- Aufnahmen (IndexedDB) ----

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
  const allClips = () => store('readonly', s => s.getAll()).catch(() => []);
  async function clips(ev) {
    return (await allClips()).filter(c => c.ev === ev).sort((a, b) => a.date - b.date);
  }
  async function addClip(ev, blob) {
    const list = await clips(ev);
    if (list.length >= MAX_CLIPS) throw new Error(`Höchstens ${MAX_CLIPS} Aufnahmen je Ereignis`);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await store('readwrite', s => s.put({ id, ev, blob, date: Date.now() }));
    return id;
  }
  async function removeClip(id) {
    decoded.delete(id);
    await store('readwrite', s => s.delete(id));
  }

  const decoded = new Map();
  async function buffer(clip) {
    if (decoded.has(clip.id)) return decoded.get(clip.id);
    const a = audio();
    const data = await clip.blob.arrayBuffer();
    const b = await new Promise((res, rej) => a.decodeAudioData(data, res, rej));
    decoded.set(clip.id, b);
    return b;
  }
  function playBuffer(a, b, t) {
    const s = a.createBufferSource();
    s.buffer = b; s.connect(a.destination); s.start(t);
  }

  // Mikrofon aufnehmen, höchstens MAX_SECS. Gibt { stop(), done: Promise<Blob> } zurück.
  async function record() {
    if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('Aufnehmen geht in diesem Browser nicht');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    const parts = [];
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    const done = new Promise(res => {
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        res(new Blob(parts, { type: rec.mimeType || 'audio/webm' }));
      };
    });
    rec.start();
    const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), MAX_SECS * 1000);
    return { stop: () => { clearTimeout(timer); if (rec.state !== 'inactive') rec.stop(); }, done };
  }

  // ---- Abspielen ----

  // Ereignis: Melodie, dann eine zufällige Aufnahme. force: auch wenn Töne aus sind (Test in den Einstellungen).
  async function play(ev, force) {
    const c = config();
    if (!c.on && !force) return;
    const a = audio();
    if (!a) return;
    const t = a.currentTime + 0.02;
    const m = MELODIES[c.melody[ev]];
    const d = m ? m.play(a, t) : 0;
    const list = await clips(ev);
    if (!list.length) return;
    try {
      const b = await buffer(list[Math.floor(Math.random() * list.length)]);
      playBuffer(a, b, Math.max(a.currentTime, t + d + (d ? 0.05 : 0)));
    } catch (e) { /* Aufnahme nicht lesbar */ }
  }
  function playMelody(id) {
    const a = audio(), m = MELODIES[id];
    if (a && m) m.play(a, a.currentTime + 0.02);
  }
  async function playClip(id) {
    const clip = (await allClips()).find(c => c.id === id);
    const a = audio();
    if (clip && a) playBuffer(a, await buffer(clip), a.currentTime + 0.02);
  }

  window.Sound = { EVENTS, MELODIES, MAX_CLIPS, MAX_SECS, config, setConfig, play, playMelody, playClip,
    clips, addClip, removeClip, record };
})();
