// Schätzfragen für das Freilos im Turnier: Wer am nächsten liegt, kommt ohne Spiel weiter.
// Nur Fragen mit einer Zahl als Antwort, die sich nicht mehr ändert. id nie ändern (steht im Turnier, damit
// eine Frage nicht gleich wieder kommt). unit steht hinter der Zahl, fact ist der Satz zur Auflösung.
(function (root) {
  'use strict';

  const QUESTIONS = [
    { id: 'scheibe-summe', q: 'Was ergibt es, wenn man alle Zahlen am Rand der Dartscheibe zusammenzählt?', a: 210, unit: 'Punkte', fact: '1 + 2 + 3 … + 20.' },
    { id: 'scheibe-felder', q: 'Aus wie vielen einzelnen Trefferfeldern besteht eine Dartscheibe?', a: 82, unit: 'Felder', fact: '20 Zahlen mit je 4 Feldern, dazu grüner Ring und Bull.' },
    { id: 'bull-hoehe', q: 'Wie hoch über dem Boden hängt die Mitte der Dartscheibe?', a: 173, unit: 'cm', fact: 'Nachmessen erlaubt, aber erst jetzt.' },
    { id: 'dart-unmoeglich', q: 'Wie viele Punktzahlen unter 180 kann man mit drei Pfeilen nicht erreichen?', a: 9, unit: 'Zahlen', fact: '163, 166, 169, 172, 173, 175, 176, 178 und 179.' },
    { id: 'excel-zeilen', q: 'Wie viele Zeilen hat ein leeres Excel-Blatt?', a: 1048576, unit: 'Zeilen', fact: 'Und trotzdem ist die Liste vom letzten Jahr zu lang.' },
    { id: 'excel-spalten', q: 'Wie viele Spalten hat ein leeres Excel-Blatt?', a: 16384, unit: 'Spalten', fact: 'Die letzte heisst XFD.' },
    { id: 'arbeitstag-sekunden', q: 'Wie viele Sekunden hat ein Arbeitstag von 8 Stunden und 24 Minuten?', a: 30240, unit: 'Sekunden', fact: 'Dartspielen zählt nicht dazu.' },
    { id: 'woche-minuten', q: 'Wie viele Minuten hat eine Woche?', a: 10080, unit: 'Minuten', fact: '7 × 24 × 60.' },
    { id: 'papier-gewicht', q: 'Wie schwer ist der Inhalt einer Packung Druckerpapier (500 Blatt A4, 80 g/m²)?', a: 2495, unit: 'Gramm', fact: 'Ein Blatt wiegt knapp 5 Gramm.' },
    { id: 'ziffer-eins', q: 'Jemand schreibt alle Zahlen von 1 bis 100 auf. Wie oft kommt die Ziffer 1 vor?', a: 21, unit: 'Mal', fact: '10 an der Einer-, 10 an der Zehnerstelle und die 100.' },
    { id: 'lego', q: 'Auf wie viele Arten lassen sich sechs gleiche Legosteine (2 × 4) zusammenstecken?', a: 915103765, unit: 'Arten', fact: 'Ein Mathematiker hat es 2004 mit dem Computer ausgerechnet.' },
    { id: 'zauberwuerfel', q: 'Mit wie vielen Drehungen lässt sich jeder verdrehte Zauberwürfel höchstens lösen?', a: 20, unit: 'Drehungen', fact: 'Im Büro meist ein paar mehr.' },
    { id: 'niesen', q: 'Wie viele Stufen hat die längste Treppe der Welt, neben der Niesenbahn?', a: 11674, unit: 'Stufen', fact: 'Hinauf darf man nur einmal im Jahr, beim Niesenlauf.' },
    { id: 'gotthard', q: 'Wie viele Kilometer lang ist der Gotthard-Basistunnel?', a: 57, unit: 'km', fact: 'Der längste Eisenbahntunnel der Welt.' },
    { id: 'jet-deau', q: 'Wie viele Meter hoch spritzt der Jet d’eau in Genf?', a: 140, unit: 'm', fact: 'Das Wasser verlässt die Düse mit rund 200 km/h.' },
    { id: 'matterhorn', q: 'Wie viele Meter über Meer ist das Matterhorn?', a: 4478, unit: 'm', fact: 'Zum ersten Mal bestiegen 1865.' },
    { id: 'zuerichsee', q: 'Wie viele Meter tief ist der Zürichsee an der tiefsten Stelle?', a: 136, unit: 'm', fact: 'Der Prime Tower (126 m) wäre ganz unter Wasser.' },
    { id: 'burj', q: 'Wie viele Meter hoch ist der Burj Khalifa in Dubai?', a: 828, unit: 'm', fact: 'Das höchste Gebäude, als diese Frage geschrieben wurde.' },
    { id: 'knochen', q: 'Wie viele Knochen hat ein erwachsener Mensch?', a: 206, unit: 'Knochen', fact: 'Babys haben rund 300, viele wachsen zusammen.' },
    { id: 'elefant', q: 'Wie viele Monate ist eine Elefantenkuh trächtig?', a: 22, unit: 'Monate', fact: 'Länger als jedes andere Tier an Land.' },
    { id: 'krieg', q: 'Wie viele Minuten dauerte der kürzeste Krieg der Geschichte (Sansibar 1896)?', a: 38, unit: 'Minuten', fact: 'Kürzer als manches Spiel 501. Je nach Quelle waren es 38 bis 45.' },
    { id: 'tennis', q: 'Wie viele Minuten dauerte das längste Tennisspiel (Isner gegen Mahut, 2010)?', a: 665, unit: 'Minuten', fact: '11 Stunden und 5 Minuten, verteilt auf drei Tage.' },
    { id: 'klavier', q: 'Wie viele Tasten hat ein normales Klavier?', a: 88, unit: 'Tasten', fact: '52 weisse und 36 schwarze.' },
    { id: 'marathon', q: 'Wie viele Meter ist ein Marathon lang?', a: 42195, unit: 'm', fact: 'Rund 17 800-mal der Abstand von der Wurflinie zur Scheibe.' },
    { id: 'merkur', q: 'Wie viele Erdentage dauert ein Jahr auf dem Merkur?', a: 88, unit: 'Tage', fact: 'Man hätte dort viermal im Jahr Geburtstag.' },
    { id: 'sonnenlicht', q: 'Wie viele Sekunden braucht das Licht von der Sonne zur Erde?', a: 499, unit: 'Sekunden', fact: 'Etwas mehr als 8 Minuten.' },
    { id: 'post-it', q: 'In welchem Jahr kamen die Post-it-Zettel in den USA auf den Markt?', a: 1980, unit: '', fact: 'Der Leim war ein Fehlversuch: Er klebte zu schlecht.' },
    { id: 'website', q: 'In welchem Jahr ging die erste Website der Welt online?', a: 1991, unit: '', fact: 'Am CERN in Genf.' },
    { id: 'sms', q: 'In welchem Jahr wurde die erste SMS verschickt?', a: 1992, unit: '', fact: 'Der Text war «Merry Christmas».' },
    { id: 'email', q: 'In welchem Jahr wurde die erste E-Mail zwischen zwei Computern verschickt?', a: 1971, unit: '', fact: 'Den Posteingang gibt es also schon eine Weile.' },
  ];

  // Zufällige Frage, die nicht in used vorkommt; sind alle gebraucht, zählen nur noch die letzten nicht.
  function pick(used, rnd) {
    const recent = (used || []).slice(-(QUESTIONS.length - 5));
    const free = QUESTIONS.filter(x => recent.indexOf(x.id) < 0);
    return free[Math.floor(rnd() * free.length)];
  }

  // «1'000», «1 000», «12,5» → Zahl; sonst null.
  function parseGuess(text) {
    const s = String(text).replace(/['’\s]/g, '').replace(',', '.');
    return /^\d{1,15}(\.\d{1,6})?$/.test(s) ? Number(s) : null;
  }

  // guesses: [{ id, value }], value null = schätzt nicht mit. Ergebnis: nach Abstand sortiert mit diff,
  // winner = wer am nächsten liegt; bei gleichem Abstand entscheidet das Los.
  function rank(guesses, answer, rnd) {
    const list = guesses.filter(g => g.value !== null)
      .map(g => ({ id: g.id, value: g.value, diff: Math.abs(g.value - answer) })).sort((a, b) => a.diff - b.diff);
    const best = list.length ? list.filter(g => g.diff === list[0].diff) : guesses;
    return { list, winner: best[Math.floor(rnd() * best.length)].id, tie: best.length > 1 };
  }

  const api = { QUESTIONS, pick, parseGuess, rank };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Quiz = api;
})(this);
