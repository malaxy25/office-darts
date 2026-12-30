# Backlog Office Darts

## Stand (30.12.2026)

- **Zuletzt (30.12.2026):** Freilos im Turnier per **Schätzfrage** (Idee Andrea): 30 Fragen in `site/quiz.js`, reihum verdeckt
  geschätzt, wer am nächsten liegt, kommt ohne Spiel weiter; Gleichstand per Los. Live. Im Browser durchgespielt,
  am Tablet noch nicht. Regel (Andrea ok): Es schätzen alle in der Runde, ausser wer schon ein Freilos hatte.
- **Davor (23.12.2026):** Abgleich fragt Neon nur noch in Gebrauch jede Minute ab, sonst stündlich,
  und lädt nur neue Stände. Doku nachgeführt; `neon.sql`: Benutzer wird vor den Funktionen angelegt, damit «ab der
  ersten Funktion» bei bestehenden Datenbanken stimmt. Anleitung für weitere Firmen im README.
  Fehler behoben: Änderungen während eines laufenden Uploads gingen beim Abgleich vergessen.
- **Davor (17.12.2026):** Erstes Turnier gespielt (6 Personen, Andrea nicht dabei). Feedback: Wer im K.-o. verlor,
  konnte nichts mehr tun. Gelöst mit **freiwilligen Platzierungsspielen** (gepusht): Verlierende einer Runde spielen um
  die Plätze dahinter, vorgeschlagen wird immer der Hauptstrang, jedes offene Spiel antippbar, nicht ausgespielte Plätze
  geteilt (4.–6.). Nur eine Scheibe → bewusst kein Doppel-K.-o. und kein «Jeder gegen jeden» (zu lang). Details `PLAN.md`.
- **Nächster Schritt:** Schätzfrage am Tablet ausprobieren (Turnier mit 5 Personen starten, danach abbrechen). Beim nächsten Turnier Feedback holen: Werden Platzierungsspiele gespielt, dauert es zu lange?
  Plan mit Platzierungsspielen am Tablet anschauen (Hochformat, viele Personen). Danach Tablet-Tests unten.
- **Offene Fragen an Andrea:** Schätzfragen: passen Ton und Schwierigkeit, eigene Fragen zum Büro ergänzen? Kürzere Platzierungsspiele (301 statt 501) nötig? Papierflieger-Jagd zu leicht/schwer?
- **Voraussetzungen / Startcheck:** keiner. Push löst ein Release aus. CSP sperrt `style="…"` im HTML → Positionen per
  Script setzen. Lokal testen: `python -m http.server 5173` in `site/` (Port 8765 ist unter Windows gesperrt).

## Offen

- **Neon-Verbrauch** Ende Januar im Dashboard vergleichen. Basis vor der Umstellung (1.–23.12.2026): 11.8 CU-Stunden,
  9.4 MB Datenverkehr, 33 MB Speicher.
- **Kunden:** Wer ist verantwortlich für Daten, Betrieb und Support (revDSG, Auftragsbearbeitung)? Nutzungsbedingungen von
  Render und Neon für kommerzielle Nutzung prüfen. App-Name/Icon und Hausregeln pro Kunde nötig?

Die Phasen und Ideen stehen in `PLAN.md`; hier nur, was konkret ansteht.

- **Abgleich zwischen Geräten (02.12.2026, gepusht, `darts_sync` in Neon angelegt):** Datensätze mit Zeitstempel «u»,
  Grabsteine «removed», `Darts.merge`; App holt den neusten Stand, führt zusammen, hängt an (`darts_sync` mit
  Konfliktprüfung). Offen: an zwei Geräten testen (Tablet + PC: Person erfassen,
  nach max. 1 Minute auf dem anderen da, wenn dort getippt wird?). Grenze: Turnier nur auf einem Gerät spielen.
- Ranglisten aus Neon auch am Handy anzeigen (`PLAN.md`, «Später möglich»)
- Turnier am echten Tablet testen (Plan bei vielen Personen, Hochformat)
- Ideen Turnier: «Best of 3» für den Final; kürzere Platzierungsspiele (z. B. 301 statt 501), beim Start wählbar
- Am Tablet prüfen: Töne (Mikrofon-Erlaubnis im Huawei-Browser), Abgleich der Aufnahmen, «Nur Töne übernehmen»,
  Easter-Egg-Schwierigkeit, «Mit wem noch nie?»-Raster (gepusht).
