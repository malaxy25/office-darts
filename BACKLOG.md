# Backlog Office Darts

## Stand (04.12.2026)

- **Zuletzt (04.12.2026, v0.2.5–0.2.7):** Rangliste ohne Anzahl Spiele/Siege (Siegquote; «spielt statt arbeitet»),
  Vernetzung = 1 Punkt pro Gegenüber und Monat, «Letzte Spiele» im Admin-Tab, Spieldauer im Siegerfenster.
  Rückgängig über den Spielerwechsel (30 Aufnahmen), Pfeil antippen + Feld neu wählen. Neon-Zugang nur verdeckt.
  **Töne** (`site/sound.js`, Standard aus pro Gerät): Mischung pro Ereignis auf Zeitleiste (Spuren verschieben,
  einrasten, Lautstärke, Tonkurven), 20 eingebaute Töne, eigene Aufnahmen mit Pegelanzeige; Aufnahmen in Neon-Tabelle
  `darts_sound` (von Andrea angelegt) und in der Sicherung. «Von der Datenbank laden» = Stand wählen, «Nur Töne» oder
  «Alles ersetzen». **Easter Egg** Papierflieger-Jagd (`site/egg.js`, 5 × Titel, 45 s, Bestwert mit Person).
- **Nächster Schritt:** Am Tablet testen: Töne (Mikrofon-Erlaubnis im Huawei-Browser), Abgleich der Aufnahmen auf PC,
  «Nur Töne übernehmen» (gelöschte Aufnahme aus Stand 18 vom 4.12. zurückholen), Easter-Egg-Schwierigkeit.
  Danach Tablet-Kiosk und Abgleich-Test wie unten.
- **Offene Fragen an Andrea:** Papierflieger-Jagd zu leicht/schwer?
- **Voraussetzungen / Startcheck:** keiner. Push löst ein Release aus. CSP sperrt `style="…"` im HTML → Positionen per Script setzen.

## Offen

Die Phasen und Ideen stehen in `PLAN.md`; hier nur, was konkret ansteht.

- **Abgleich zwischen Geräten (02.12.2026, gepusht, `darts_sync` in Neon angelegt):** Datensätze mit Zeitstempel «u»,
  Grabsteine «removed», `Darts.merge`; App holt den neusten Stand, führt zusammen, hängt an (`darts_sync` mit
  Konfliktprüfung). Offen: an zwei Geräten testen (Tablet + PC: Person erfassen,
  nach max. 1 Minute auf dem anderen da?). Grenze: Turnier nur auf einem Gerät spielen.
- Ranglisten aus Neon auch am Handy anzeigen (`PLAN.md`, «Später möglich»)
- Turnier am echten Tablet testen (Plan bei vielen Personen, Hochformat)
- Ideen Turnier: «Best of 3» für den Final
- Idee (12.12.2026): «Mit wem noch nie?» wird mit vielen Personen zu gross (Paare wachsen quadratisch) →
  nach Person gruppieren: je Person eine Zeile mit den Gegenübern, gegen die sie noch nie gespielt hat
  (sortiert nach Anzahl offener Gegenüber, evtl. zugeklappt oder nur ausgewählte Person). Erst besprechen.
