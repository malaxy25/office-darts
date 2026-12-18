# Backlog Office Darts

## Stand (18.12.2026)

- **Zuletzt (17.12.2026):** Erstes Turnier gespielt (6 Personen, Andrea nicht dabei). Feedback: Wer im K.-o. verlor,
  konnte nichts mehr tun. Gelöst mit **freiwilligen Platzierungsspielen** (gepusht): Verlierende einer Runde spielen um
  die Plätze dahinter, vorgeschlagen wird immer der Hauptstrang, jedes offene Spiel antippbar, nicht ausgespielte Plätze
  geteilt (4.–6.). Nur eine Scheibe → bewusst kein Doppel-K.-o. und kein «Jeder gegen jeden» (zu lang). Details `PLAN.md`.
- **Nächster Schritt:** Beim nächsten Turnier Feedback holen: Werden Platzierungsspiele gespielt, dauert es zu lange?
  Plan mit Platzierungsspielen am Tablet anschauen (Hochformat, viele Personen). Danach Tablet-Tests unten.
- **Offene Fragen an Andrea:** Kürzere Platzierungsspiele (301 statt 501) nötig? Papierflieger-Jagd zu leicht/schwer?
- **Voraussetzungen / Startcheck:** keiner. Push löst ein Release aus. CSP sperrt `style="…"` im HTML → Positionen per
  Script setzen. Lokal testen: `python -m http.server 5173` in `site/` (Port 8765 ist unter Windows gesperrt).

## Offen

Die Phasen und Ideen stehen in `PLAN.md`; hier nur, was konkret ansteht.

- **Abgleich zwischen Geräten (02.12.2026, gepusht, `darts_sync` in Neon angelegt):** Datensätze mit Zeitstempel «u»,
  Grabsteine «removed», `Darts.merge`; App holt den neusten Stand, führt zusammen, hängt an (`darts_sync` mit
  Konfliktprüfung). Offen: an zwei Geräten testen (Tablet + PC: Person erfassen,
  nach max. 1 Minute auf dem anderen da?). Grenze: Turnier nur auf einem Gerät spielen.
- Ranglisten aus Neon auch am Handy anzeigen (`PLAN.md`, «Später möglich»)
- Turnier am echten Tablet testen (Plan bei vielen Personen, Hochformat)
- Ideen Turnier: «Best of 3» für den Final; kürzere Platzierungsspiele (z. B. 301 statt 501), beim Start wählbar
- Am Tablet prüfen: Töne (Mikrofon-Erlaubnis im Huawei-Browser), Abgleich der Aufnahmen, «Nur Töne übernehmen»,
  Easter-Egg-Schwierigkeit, «Mit wem noch nie?»-Raster (gepusht).
