# Backlog Office Darts

## Stand (23.12.2026)

- **Zuletzt (23.12.2026):** Abgleich fragt Neon nur noch in Gebrauch jede Minute ab, sonst stündlich,
  und lädt nur neue Stände. Doku nachgeführt; `neon.sql`: Benutzer wird vor den Funktionen angelegt, damit «ab der
  ersten Funktion» bei bestehenden Datenbanken stimmt. Anleitung für weitere Firmen im README.
- **Davor (17.12.2026):** Erstes Turnier gespielt (6 Personen, Andrea nicht dabei). Feedback: Wer im K.-o. verlor,
  konnte nichts mehr tun. Gelöst mit **freiwilligen Platzierungsspielen** (gepusht): Verlierende einer Runde spielen um
  die Plätze dahinter, vorgeschlagen wird immer der Hauptstrang, jedes offene Spiel antippbar, nicht ausgespielte Plätze
  geteilt (4.–6.). Nur eine Scheibe → bewusst kein Doppel-K.-o. und kein «Jeder gegen jeden» (zu lang). Details `PLAN.md`.
- **Nächster Schritt:** Beim nächsten Turnier Feedback holen: Werden Platzierungsspiele gespielt, dauert es zu lange?
  Plan mit Platzierungsspielen am Tablet anschauen (Hochformat, viele Personen). Danach Tablet-Tests unten.
- **Offene Fragen an Andrea:** Kürzere Platzierungsspiele (301 statt 501) nötig? Papierflieger-Jagd zu leicht/schwer?
- **Voraussetzungen / Startcheck:** keiner. Push löst ein Release aus. CSP sperrt `style="…"` im HTML → Positionen per
  Script setzen. Lokal testen: `python -m http.server 5173` in `site/` (Port 8765 ist unter Windows gesperrt).

## Offen

- **Abgleich, seltener Fall:** Wird etwas geändert, während ein Upload läuft, setzt `syncOnce` danach `cloud.dirty = false`;
  die Änderung geht erst mit der nächsten Änderung in die Datenbank (lokal ist sie gespeichert).
- **Neon-Verbrauch** nach einem Monat im Neon-Dashboard prüfen (Ziel: deutlich unter 100 CU-Stunden).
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
