// Ausführen: node test/scoring.test.js
const assert = require('assert');
const D = require('../site/scoring.js');

const R = D.RINGS;
const mid = (a, b) => (a + b) / 2;
// Punkt auf Radius r, Winkel in Grad im Uhrzeigersinn ab oben
const at = (r, deg) => [r * Math.sin(deg * Math.PI / 180), -r * Math.cos(deg * Math.PI / 180)];

assert.strictEqual(D.hitAt(0, 0).label, 'Bull');
assert.strictEqual(D.hitAt(0, -20).label, '25');
assert.strictEqual(D.hitAt(...at(mid(R.tripleIn, R.tripleOut), 0)).label, 'T20');
assert.strictEqual(D.hitAt(...at(mid(R.doubleIn, R.doubleOut), 90)).label, 'D6');
assert.strictEqual(D.hitAt(...at(80, 180)).label, '3');
assert.strictEqual(D.hitAt(...at(80, 270)).label, '11');
assert.strictEqual(D.hitAt(...at(80, 18)).label, '1');
assert.strictEqual(D.hitAt(...at(80, 342)).label, '5');
assert.strictEqual(D.hitAt(...at(R.doubleOut + 5, 0)).points, 0);

const h = D.hit;
// normale Aufnahme
assert.deepStrictEqual(D.applyTurn(501, [h(20, 3), h(20, 3), h(20, 3)], true),
  { remaining: 321, bust: false, checkout: false, used: 3 });
// Checkout mit Double
assert.deepStrictEqual(D.applyTurn(40, [h(20, 2)], true), { remaining: 0, bust: false, checkout: true, used: 1 });
// Bull zählt als Double
assert.strictEqual(D.applyTurn(50, [h(25, 2)], true).checkout, true);
// genau 0 ohne Double: überworfen
assert.strictEqual(D.applyTurn(40, [h(20, 1), h(20, 1)], true).bust, true);
// Single-Out: genügt
assert.strictEqual(D.applyTurn(40, [h(20, 1), h(20, 1)], false).checkout, true);
// Rest 1 bei Double-Out: überworfen
assert.strictEqual(D.applyTurn(21, [h(20, 1)], true).bust, true);
// unter 0: überworfen, Rest unverändert
assert.deepStrictEqual(D.applyTurn(30, [h(20, 1), h(20, 1)], true), { remaining: 30, bust: true, checkout: false, used: 2 });

// Finish-Vorschläge
assert.deepStrictEqual(D.checkoutHint(40, 1, true).map(x => x.label), ['D20']);
assert.deepStrictEqual(D.checkoutHint(170, 3, true).map(x => x.label), ['T20', 'T20', 'Bull']);
assert.strictEqual(D.checkoutHint(169, 3, true), null);
assert.strictEqual(D.checkoutHint(41, 1, true), null);
assert.strictEqual(D.checkoutHint(41, 2, true).length, 2);

// Vernetzung: nur die erste Begegnung im Monat zählt
assert.deepStrictEqual([0, 1, 2, 50].map(D.meetPoints), [1, 0, 0, 0]);
const g = (a, b, w = a, date = '2026-10-14T12:00:00') => ({ players: [a, b], winner: w, date });
const net = D.networkPoints([g('a', 'b'), g('a', 'b'), g('a', 'c')]);
assert.strictEqual(net.points.a, 2);
assert.strictEqual(net.points.b, 1);
assert.strictEqual(net.points.c, 1);
// neuer Monat: erste Begegnung zählt wieder, die Punkte werden weiter summiert
const nov = D.networkPoints([g('a', 'b'), g('a', 'b'), g('a', 'b', 'a', '2026-11-02T12:00:00')]);
assert.strictEqual(nov.points.a, 2);
// Anzahl Spiele pro Paar über alle Zeit
assert.deepStrictEqual(D.pairCounts([g('a', 'b'), g('b', 'a', 'b', '2025-01-01T12:00:00')]), { 'a|b': 2 });

// Elo: Sieg gegen Gleichstarke, neue Spielende K=48
const elo = D.eloRatings([g('a', 'b')]);
assert.strictEqual(elo.rating.a, 1024);
assert.strictEqual(elo.rating.b, 976);
assert.strictEqual(elo.won.a, 1);
// Summe bleibt gleich bei gleichem K
const elo3 = D.eloRatings([{ players: ['a', 'b', 'c'], winner: 'a' }]);
assert.ok(Math.abs(elo3.rating.a + elo3.rating.b + elo3.rating.c - 3000) < 1e-9);

console.log('Alle Tests bestanden.');

// Korrektur: Markierung landet im korrigierten Feld
const moved = (h, x, y) => { const p = D.positionFor(h, x, y); return D.hitAt(p.x, p.y).label; };
const [x19, y19] = at(80, 11 * 18);                       // Single 19 (innen)
assert.strictEqual(moved(h(19, 2), x19, y19), 'D19');
assert.strictEqual(moved(h(19, 3), x19, y19), 'T19');
assert.strictEqual(moved(h(19, 1), ...at(185, 11 * 18)), '19'); // D19 → Single
assert.strictEqual(moved(h(20, 3), x19, y19), 'T20');      // falsches Segment → ins richtige
assert.strictEqual(moved(h(25, 2), x19, y19), 'Bull');
assert.strictEqual(moved(h(25, 1), x19, y19), '25');
assert.strictEqual(moved(h(7, 2), undefined, undefined), 'D7'); // ohne alten Punkt
assert.strictEqual(D.positionFor(D.MISS, x19, y19), null);
// gleiche Richtung bleibt erhalten, wenn das Segment stimmt
const p19 = D.positionFor(h(19, 3), ...at(80, 11 * 18 + 5));
assert.ok(Math.abs((Math.atan2(p19.x, -p19.y) * 180 / Math.PI + 360) % 360 - (11 * 18 + 5)) < 1);

console.log('Korrektur-Tests bestanden.');

// Cricket
const zero = () => [0, 0, 0, 0, 0, 0, 0];
let c = D.applyCricket([zero(), zero()], [0, 0], 0, [h(20, 3), h(20, 2), h(1, 3)]);
assert.deepStrictEqual(c.marks[0], [3, 0, 0, 0, 0, 0, 0]);
assert.strictEqual(c.points[0], 40);                       // T20 schliesst, D20 bringt 40
assert.strictEqual(c.used, 3);
// geschlossen beim Gegenüber: keine Punkte mehr
c = D.applyCricket([[3, 0, 0, 0, 0, 0, 0], [3, 0, 0, 0, 0, 0, 0]], [0, 0], 1, [h(20, 3)]);
assert.strictEqual(c.points[1], 0);
// Bull: 25 zählt einfach, Bull doppelt
c = D.applyCricket([[0, 0, 0, 0, 0, 0, 2], zero()], [0, 0], 0, [h(25, 2)]);
assert.strictEqual(c.marks[0][6], 3);
assert.strictEqual(c.points[0], 25);
// Sieg: alles zu und gleich viele Punkte
const almost = [3, 3, 3, 3, 3, 3, 2];
c = D.applyCricket([almost, zero()], [0, 0], 0, [h(25, 1), h(20, 1)]);
assert.strictEqual(c.win, true);
assert.strictEqual(c.used, 1);
// alles zu, aber weniger Punkte: noch nicht gewonnen
c = D.applyCricket([almost, zero()], [0, 30], 0, [h(25, 1)]);
assert.strictEqual(c.win, false);
// … mit Punkten auf einem offenen Feld des Gegenübers schon
c = D.applyCricket([almost, zero()], [0, 30], 0, [h(25, 1), h(20, 2)]);
assert.strictEqual(c.win, true);
assert.strictEqual(c.points[0], 40);
// zu dritt: Punkte, solange noch jemand das Feld offen hat
c = D.applyCricket([[3, 0, 0, 0, 0, 0, 0], [3, 0, 0, 0, 0, 0, 0], zero()], [0, 0, 0], 0, [h(20, 1)]);
assert.strictEqual(c.points[0], 20);

// Around the Clock
assert.deepStrictEqual(D.applyClock(0, [h(1, 1), h(2, 3), h(5, 1)]), { pos: 2, win: false, used: 3 });
assert.strictEqual(D.applyClock(0, [h(1, 3)]).pos, 1);        // Triple zählt als ein Treffer
assert.strictEqual(D.applyClock(19, [h(20, 1), h(25, 1)]).win, true);
assert.strictEqual(D.applyClock(20, [h(25, 2), h(20, 1)]).used, 1);

console.log('Cricket- und Around-the-Clock-Tests bestanden.');

// Zeiträume
const oct = new Date(2026, 9, 14, 12);
assert.strictEqual(D.periodOf(oct, 'year'), 2026);
assert.strictEqual(D.periodLabel('quarter', D.periodOf(oct, 'quarter')), 'Q4 2026');
assert.strictEqual(D.periodLabel('month', D.periodOf(oct, 'month')), 'Oktober 2026');
assert.strictEqual(D.periodLabel('month', D.periodOf(new Date(2026, 0, 1), 'month')), 'Januar 2026');
assert.strictEqual(D.periodEnd('quarter', D.periodOf(oct, 'quarter')).getTime(), new Date(2027, 0, 1).getTime());
assert.strictEqual(D.periodEnd('month', D.periodOf(new Date(2026, 11, 5), 'month')).getTime(), new Date(2027, 0, 1).getTime());
assert.strictEqual(D.periodEnd('year', 2026).getTime(), new Date(2027, 0, 1).getTime());
assert.ok(D.periodOf(new Date(2026, 11, 31), 'month') < D.periodOf(new Date(2027, 0, 1), 'month'));

console.log('Zeitraum-Tests bestanden.');

// Turnier (K.-o.)
function seeded(seed) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}
// Spielt ein Turnier durch; gewinnen tut immer die Person mit dem kleineren Namen.
function playOut(names, seed) {
  const rnd = seeded(seed);
  const t = D.tourneyStart({}, names, rnd);
  let guard = 0;
  while (!t.done && guard++ < 100) {
    const r = t.rounds[t.rounds.length - 1];
    const m = r.matches.find(x => !x.winner);
    D.tourneyResult(t, m.id, m.a < m.b ? m.a : m.b, rnd);
  }
  return t;
}
const names = n => Array.from({ length: n }, (_, i) => 'p' + String(i).padStart(2, '0'));

assert.deepStrictEqual(D.roundSizes(5), [5, 3, 2]);
assert.deepStrictEqual(D.roundSizes(16), [16, 8, 4, 2]);
assert.deepStrictEqual(D.roundSizes(11), [11, 6, 3, 2]);
assert.strictEqual(D.roundName(16), 'Achtelfinal');
assert.strictEqual(D.roundName(7), 'Viertelfinal');
assert.strictEqual(D.roundName(3), 'Halbfinal');
assert.strictEqual(D.roundName(2), 'Final');
assert.strictEqual(D.tourneyGames(5), 4);    // ohne kleinen Final (Halbfinal zu dritt)
assert.strictEqual(D.tourneyGames(8), 8);    // 7 + kleiner Final

for (let n = 2; n <= 33; n++) {
  for (let seed = 1; seed <= 20; seed++) {
    const t = playOut(names(n), seed);
    assert.ok(t.done);
    assert.deepStrictEqual(t.rounds.map(r => r.size), D.roundSizes(n));
    const all = t.rounds.reduce((a, r) => a.concat(r.matches), []);
    assert.strictEqual(all.length, D.tourneyGames(n));
    // Freilos bekommt immer jemand mit den wenigsten bisherigen Freilosen – zweimal nur, wenn alle
    // in der Runde schon eines hatten.
    t.rounds.forEach((r, i) => {
      if (!r.bye) return;
      const before = id => t.rounds.slice(0, i).filter(x => x.bye === id).length;
      const ids = r.matches.reduce((a, m) => a.concat([m.a, m.b]), []);
      ids.forEach(id => assert.ok(before(r.bye) <= before(id), `n=${n} seed=${seed}`));
    });
    if (n <= 12) {
      const byes = t.rounds.map(r => r.bye).filter(Boolean);
      assert.strictEqual(new Set(byes).size, byes.length);
    }
    // In jeder Runde spielt jede Person genau einmal oder hat das Freilos.
    t.rounds.forEach(r => {
      const ids = r.matches.filter(m => m.kind !== 'third')
        .reduce((a, m) => a.concat([m.a, m.b]), r.bye ? [r.bye] : []);
      assert.strictEqual(new Set(ids).size, r.size);
    });
    const podium = D.tourneyPodium(t);
    assert.strictEqual(podium[0], 'p00');
    assert.strictEqual(new Set(podium).size, podium.length);
    if (D.roundSizes(n).indexOf(4) >= 0) assert.strictEqual(podium.length, 4);
  }
}

// Kleiner Final: die beiden Verlierenden des Halbfinals
let t4 = playOut(['a', 'b', 'c', 'd'], 3);
const fin = t4.rounds[1].matches;
assert.deepStrictEqual(fin.map(m => m.kind), ['third', 'final']);
assert.deepStrictEqual([fin[0].a, fin[0].b].sort(), t4.rounds[0].matches.map(m => (m.winner === m.a ? m.b : m.a)).sort());

// Rückgängig: der Sieg fällt weg, die danach ausgeloste Runde auch
const rnd = seeded(7);
const tu = D.tourneyStart({}, ['a', 'b', 'c', 'd'], rnd);
const [m1, m2] = tu.rounds[0].matches;
D.tourneyResult(tu, m1.id, m1.a, rnd);
D.tourneyResult(tu, m2.id, m2.b, rnd);
assert.strictEqual(tu.rounds.length, 2);
D.tourneyUndo(tu, m2.id);
assert.strictEqual(tu.rounds.length, 1);
assert.strictEqual(m2.winner, null);
assert.throws(() => D.tourneyResult(tu, m1.id, m1.b, rnd));   // schon entschieden
assert.deepStrictEqual(D.tourneyAhead(tu), [2]);

// Platzierungsspiele: alles durchspielen, Hauptstrang zuerst – jeder Platz wird genau einmal vergeben.
const allMatches = t => [t.rounds].concat((t.side || []).map(s => s.rounds))
  .reduce((a, rs) => a.concat(...rs.map(r => r.matches)), []);
assert.strictEqual(D.tourneyGamesAll(6), 7);
assert.strictEqual(D.tourneyGamesAll(8), 12);
assert.strictEqual(D.tourneyGamesAll(10), 15);
for (let n = 2; n <= 20; n++) {
  for (let seed = 1; seed <= 10; seed++) {
    const rnd = seeded(seed);
    const t = D.tourneyStart({}, names(n), rnd);
    let guard = 0, open;
    while ((open = allMatches(t).filter(m => !m.winner)).length && guard++ < 500) {
      const m = open.find(x => !/^p/.test(x.id)) || open[0];
      D.tourneyResult(t, m.id, m.a < m.b ? m.a : m.b, rnd);
    }
    assert.ok(t.done);
    assert.strictEqual(allMatches(t).length, D.tourneyGamesAll(n), `n=${n}`);
    const places = D.tourneyPlaces(t);
    assert.deepStrictEqual(places.map(p => [p.from, p.to]), names(n).map((_, i) => [i + 1, i + 1]), `n=${n} seed=${seed}`);
    assert.deepStrictEqual(places.map(p => p.ids[0]).sort(), names(n));
    assert.strictEqual(places[0].ids[0], 'p00');
    assert.deepStrictEqual(D.tourneyPodium(t), places.slice(0, D.tourneyPodium(t).length).map(p => p.ids[0]));
    assert.strictEqual(new Set(allMatches(t).map(m => m.id)).size, allMatches(t).length);
  }
}

// Nur Hauptstrang gespielt: Wer früh verloren hat, teilt sich den Bereich.
const t6 = playOut(names(6), 2);
assert.deepStrictEqual(D.tourneyPlaces(t6).map(p => [p.from, p.to]), [[1, 1], [2, 2], [3, 3], [4, 6]]);
assert.strictEqual(t6.side.length, 1);
assert.strictEqual(t6.side[0].place, 4);
// Altes Turnier ohne Platzierungsspiele
delete t6.side;
assert.deepStrictEqual(D.tourneyPlaces(t6).map(p => [p.from, p.to]), [[1, 1], [2, 2], [3, 3], [4, 6]]);

// Rückgängig im Hauptstrang nimmt die daraus entstandenen Platzierungsspiele mit, im Nebenstrang nur dessen Folgen.
const r8 = seeded(5);
const t8 = D.tourneyStart({}, names(8), r8);
t8.rounds[0].matches.forEach(m => D.tourneyResult(t8, m.id, m.a, r8));
assert.strictEqual(t8.side.length, 1);
const s5 = t8.side[0];
assert.strictEqual(s5.place, 5);
s5.rounds[0].matches.forEach(m => D.tourneyResult(t8, m.id, m.a, r8));
assert.deepStrictEqual(t8.side.map(s => s.place), [5, 7]);
D.tourneyUndo(t8, s5.rounds[0].matches[1].id);
assert.deepStrictEqual(t8.side.map(s => s.place), [5]);
assert.strictEqual(s5.rounds.length, 1);
D.tourneyUndo(t8, t8.rounds[0].matches[3].id);
assert.strictEqual(t8.side.length, 0);
assert.strictEqual(t8.rounds.length, 1);

// Freilos per Schätzfrage: Die Runde wartet, bis das Freilos vergeben ist; sonst gelten dieselben Regeln.
for (let n = 3; n <= 20; n++) {
  for (let seed = 1; seed <= 10; seed++) {
    const rnd = seeded(seed);
    const t = D.tourneyStart({ byeBy: 'quiz' }, names(n), rnd);
    let guard = 0;
    while (guard++ < 500) {
      const place = [1].concat((t.side || []).map(s => s.place)).find(p => D.tourneyPending(t, p));
      if (place) {
        const r = D.tourneyPending(t, place);
        assert.strictEqual(r.pool.length, r.size);
        assert.strictEqual(r.size % 2, 1);
        assert.ok(!t.done || place > 1);
        assert.strictEqual(D.tourneyPlaces(t).reduce((s, p) => s + p.ids.length, 0), n);
        const other = r.pool.find(x => r.cands.indexOf(x) < 0);
        if (other) assert.throws(() => D.tourneyBye(t, place, other, rnd));
        const last = r.cands[r.cands.length - 1];
        D.tourneyBye(t, place, last, rnd, 'klavier');
        assert.strictEqual(r.bye, last);
        assert.strictEqual(r.matches.length, (r.size - 1) / 2);
        assert.strictEqual(D.tourneyPending(t, place), null);
        continue;
      }
      const m = allMatches(t).find(x => !x.winner);
      if (!m) break;
      D.tourneyResult(t, m.id, m.a < m.b ? m.a : m.b, rnd);
    }
    assert.ok(t.done);
    assert.strictEqual(allMatches(t).length, D.tourneyGamesAll(n), `quiz n=${n}`);
    assert.strictEqual(new Set(allMatches(t).map(m => m.id)).size, allMatches(t).length);
    assert.deepStrictEqual(D.tourneyPlaces(t).map(p => p.ids.length), names(n).map(() => 1));
    if (n <= 12) {
      const byes = t.rounds.map(r => r.bye).filter(Boolean);
      assert.strictEqual(new Set(byes).size, byes.length);
    }
  }
}

const Q = require('../site/quiz.js');
assert.strictEqual(new Set(Q.QUESTIONS.map(q => q.id)).size, Q.QUESTIONS.length);
Q.QUESTIONS.forEach(q => {
  assert.ok(/^[a-z0-9-]{1,40}$/.test(q.id) && q.q.endsWith('?') && q.a > 0 && typeof q.unit === 'string' && q.fact, q.id);
  assert.ok(!/ß/.test(q.q + q.fact), q.id);
});
assert.deepStrictEqual(["1'000", '1 000', '12,5', '0'].map(Q.parseGuess), [1000, 1000, 12.5, 0]);
assert.deepStrictEqual(['', 'abc', '-3', '1e9', '1.2.3'].map(Q.parseGuess), [null, null, null, null, null]);
const rk = Q.rank([{ id: 'a', value: 90 }, { id: 'b', value: null }, { id: 'c', value: 87 }], 88, seeded(1));
assert.strictEqual(rk.winner, 'c');
assert.deepStrictEqual(rk.list.map(x => x.id), ['c', 'a']);
assert.strictEqual(rk.tie, false);
assert.strictEqual(Q.rank([{ id: 'a', value: 87 }, { id: 'b', value: 89 }], 88, seeded(1)).tie, true);
assert.ok(['a', 'b'].includes(Q.rank([{ id: 'a', value: null }, { id: 'b', value: null }], 88, seeded(1)).winner));
for (let i = 0; i < 200; i++) assert.ok(Q.pick(Q.QUESTIONS.map(q => q.id), Math.random));
assert.notStrictEqual(Q.pick(['klavier'], seeded(2)).id, 'klavier');

console.log('Turnier-Tests bestanden.');

// ---- Geladene Daten prüfen ----

const valid = () => ({
  players: [{ id: 'abc1', name: 'Anna' }, { id: 'abc2', name: 'Ben' }],
  games: [{ id: 'g1', date: '2026-11-24T10:00:00.000Z', mode: '501', players: ['abc1', 'abc2'], winner: 'abc1', darts: [15, 12] }],
  settings: { name: 'Office Darts', banner: 'Pause!' },
  tournaments: [],
});
assert.ok(D.cleanData(valid()));
// Mit Turnier aus der echten Auslosung
const vt = valid();
vt.players.push({ id: 'abc3', name: 'Cem' });
const tv = D.tourneyStart({ id: 't1', name: 'Test', date: '2026-11-24T10:00:00.000Z', mode: 'x01', start: 301 },
  ['abc1', 'abc2', 'abc3'], seeded(3));
vt.tournaments.push(tv);
assert.ok(D.cleanData(vt));
// Mit Platzierungsspielen
const tw = D.tourneyStart({ id: 't2', name: 'Test', date: '2026-11-24T10:00:00.000Z', mode: 'x01', start: 301 },
  ['abc1', 'abc2', 'abc3', 'abc4', 'abc5', 'abc6'], seeded(4));
vt.players.push({ id: 'abc4', name: 'Dora' }, { id: 'abc5', name: 'Eli' }, { id: 'abc6', name: 'Fay' });
tw.rounds[0].matches.forEach(m => D.tourneyResult(tw, m.id, m.a, seeded(4)));
vt.tournaments.push(tw);
assert.ok(tw.side.length);
assert.ok(D.cleanData(vt));
// Wartende Runde (Schätzfrage) übersteht Sicherung und Abgleich, unbekannte Personen darin nicht
const tq = D.tourneyStart({ id: 't3', name: 'Quiz', date: '2026-11-24T10:00:00.000Z', mode: 'x01', start: 301, byeBy: 'quiz' },
  ['abc1', 'abc2', 'abc3'], seeded(3));
vt.tournaments.push(tq);
assert.ok(D.cleanData(vt));
tq.rounds[0].cands[0] = 'fremd';
assert.throws(() => D.cleanData(vt), /ungültig/);
vt.tournaments.pop();
tw.side[0].place = 'x';
assert.throws(() => D.cleanData(vt), /ungültig/);

const broken = change => { const d = valid(); change(d); return () => D.cleanData(d); };
assert.throws(broken(d => { d.players[0].id = '"><img src=x onerror=alert(1)>'; }), /ungültig/);   // XSS über die ID
assert.throws(broken(d => { d.games[0].winner = 'x" onclick="y'; }), /ungültig/);
assert.throws(broken(d => { d.players[0].name = 'x'.repeat(41); }), /ungültig/);
assert.throws(broken(d => { d.settings.banner = 'x'.repeat(121); }), /ungültig/);
assert.throws(broken(d => { d.games[0].players = ['abc1', 'fremd']; }), /ungültig/);     // unbekannte Person
assert.throws(broken(d => { d.games[0].date = 'gestern'; }), /ungültig/);
assert.throws(broken(d => { d.games[0]['on click'] = 1; }), /ungültig/);                  // seltsamer Feldname
assert.throws(broken(d => { d.tournaments = [{ id: 't', name: 'x', date: '2026-11-24', mode: '<b>', players: [], rounds: [] }]; }), /ungültig/);
assert.throws(() => D.cleanData({ players: 'nein', games: [] }), /ungültig/);
assert.throws(() => D.cleanData(JSON.parse('{"players":[],"games":[],"__proto__":{"x":1}}')), /ungültig/);

// ---- Plausibilität ----

assert.strictEqual(D.minDarts(501), 9);
assert.strictEqual(D.minDarts(301), 6);
const pg = { mode: '501', players: ['a', 'b'], winner: 'a', darts: [15, 15], secs: 300 };
assert.deepStrictEqual(D.suspicious(pg), []);
assert.match(D.suspicious({ ...pg, darts: [6, 3] })[0], /unmöglich/);
assert.match(D.suspicious({ ...pg, secs: 20 })[0], /Sekunden/);
assert.deepStrictEqual(D.suspicious({ mode: 'Cricket', players: ['a', 'b'], winner: 'a', darts: [30, 30] }), []);   // ohne Dauer: alte Spiele

console.log('Prüf-Tests bestanden.');

// ---- Abgleich zwischen Geräten ----

{
  const P = (id, name) => ({ id, name });
  const G = (id, date, players, winner) => ({ id, date, mode: '301', players, winner });
  const clone = v => JSON.parse(JSON.stringify(v));

  // Gerät A und B starten mit demselben Stand (alte Daten ohne Zeitstempel)
  const base = { players: [P('p1', 'Ana'), P('p2', 'Ben')], games: [G('g1', '2026-12-01T10:00:00Z', ['p1', 'p2'], 'p1')] };
  const a = clone(base), b = clone(base);
  let sa = D.snapshot(a), sb = D.snapshot(b);

  // A erfasst eine Person und ein Spiel, B eine andere Person – nichts darf verloren gehen
  a.players.push(P('p3', 'Cem'));
  a.games.push(G('g2', '2026-12-02T10:00:00Z', ['p1', 'p3'], 'p3'));
  sa = D.stamp(a, sa, 1000);
  b.players.push(P('p4', 'Dia'));
  sb = D.stamp(b, sb, 1001);
  assert.ok(a.players[2].u >= 1000 && a.games[1].u >= 1000 && a.players[0].u === undefined);
  const ab = D.merge(a, b), ba = D.merge(b, a);
  assert.deepStrictEqual(ab.players.map(p => p.id).sort(), ['p1', 'p2', 'p3', 'p4']);
  assert.deepStrictEqual(ab.games.map(g => g.id), ['g1', 'g2']);
  assert.ok(D.sameData(ab, ba));                                   // Reihenfolge egal
  assert.ok(D.sameData(D.merge(ab, a), ab));                       // zweimal zusammenführen ändert nichts
  assert.ok(D.cleanData(clone(ab)));                               // gültig

  // Umbenennen: die spätere Änderung gewinnt
  const a2 = clone(ab), b2 = clone(ab);
  let s2a = D.snapshot(a2), s2b = D.snapshot(b2);
  a2.players.find(p => p.id === 'p2').name = 'Benno';
  s2a = D.stamp(a2, s2a, 2000);
  b2.players.find(p => p.id === 'p2').name = 'Benjamin';
  s2b = D.stamp(b2, s2b, 3000);
  assert.strictEqual(D.merge(a2, b2).players.find(p => p.id === 'p2').name, 'Benjamin');
  assert.strictEqual(D.merge(b2, a2).players.find(p => p.id === 'p2').name, 'Benjamin');

  // Spiel entfernt («Zurück ins Spiel») – das Entfernen kommt auf dem anderen Gerät an
  const a3 = clone(ab), b3 = clone(ab);
  let s3 = D.snapshot(a3);
  a3.games = a3.games.filter(g => g.id !== 'g2');
  s3 = D.stamp(a3, s3, 4000);
  assert.deepStrictEqual(a3.removed, [{ kind: 'games', id: 'g2', u: 4000 }]);
  const m3 = D.merge(b3, a3);
  assert.deepStrictEqual(m3.games.map(g => g.id), ['g1']);
  assert.strictEqual(m3.removed.length, 1);
  // … und dasselbe Spiel neu abgeschlossen (gleiche ID, später) kommt zurück
  a3.games.push(G('g2', '2026-12-02T10:05:00Z', ['p1', 'p3'], 'p1'));
  s3 = D.stamp(a3, s3, 5000);
  assert.strictEqual(a3.removed, undefined);
  assert.strictEqual(D.merge(m3, a3).games.find(g => g.id === 'g2').winner, 'p1');

  // Alles gelöscht auf A, B spielt danach noch mit Cem: Spiel bleibt, Cem kommt zurück
  const a4 = clone(ab), b4 = clone(ab);
  let s4a = D.snapshot(a4), s4b = D.snapshot(b4);
  a4.players = []; a4.games = [];
  s4a = D.stamp(a4, s4a, 6000);
  b4.games.push(G('g9', '2026-12-03T10:00:00Z', ['p3', 'p4'], 'p4'));
  s4b = D.stamp(b4, s4b, 7000);
  const m4 = D.merge(a4, b4);
  assert.deepStrictEqual(m4.games.map(g => g.id), ['g9']);
  assert.deepStrictEqual(m4.players.map(p => p.id).sort(), ['p3', 'p4']);
  assert.ok(D.cleanData(clone(m4)));
  assert.ok(D.sameData(m4, D.merge(b4, a4)));

  // Einstellungen: die neuere gewinnt
  const a5 = clone(ab), b5 = clone(ab);
  let s5a = D.snapshot(a5), s5b = D.snapshot(b5);
  a5.settings = { name: 'Büro A' }; s5a = D.stamp(a5, s5a, 8000);
  b5.settings = { name: 'Büro B' }; s5b = D.stamp(b5, s5b, 9000);
  assert.strictEqual(D.merge(a5, b5).settings.name, 'Büro B');
  assert.strictEqual(D.merge(b5, a5).settings.name, 'Büro B');

  // Zeitstempel steigen auch bei falsch gehender Uhr
  const c = clone(ab);
  let sc = D.snapshot(c);
  c.players[0].name = 'Anna';
  sc = D.stamp(c, sc, 1);
  assert.ok(c.players[0].u > 1001);

  // Prüfung der neuen Felder
  assert.throws(() => D.cleanData({ players: [], games: [], removed: [{ kind: 'x', id: 'a', u: 1 }] }), /ungültig/);
  assert.throws(() => D.cleanData({ players: [{ id: 'a', name: 'A', u: '1' }], games: [] }), /ungültig/);

  // Abgleich-Takt: jede Minute in Gebrauch, stündlich im Leerlauf, nach Fehlern immer länger warten
  const M = 60000, t0 = 1e12;
  assert.ok(D.syncDue(t0 + M, t0, t0, 0));
  assert.ok(!D.syncDue(t0 + M - 1, t0, t0, 0));
  assert.ok(!D.syncDue(t0 + 59 * M, t0, t0, 0));
  assert.ok(D.syncDue(t0 + 60 * M, t0, t0, 0));
  assert.ok(D.syncDue(t0 + M, t0, t0, 1));
  assert.ok(!D.syncDue(t0 + 3 * M, t0 + 3 * M, t0, 3));
  assert.ok(D.syncDue(t0 + 4 * M, t0, t0, 3));
  assert.ok(D.syncDue(t0 + 60 * M, t0, t0, 50));

  console.log('Abgleich-Tests bestanden.');
}
