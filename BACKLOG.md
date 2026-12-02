# Backlog Office Darts

## Stand (30.11.2026)

- **Zuletzt (30.11.2026):** Tablet ist da (MatePad 10.4, HarmonyOS 2.0.0, Huawei-Browser 11.1.2.332). Neu:
  installierbar (PNG-Icons, maskable, Service Worker, Vollbild), Neon-Zugang per QR-Code (Einstellungen am PC →
  «QR-Code fürs Tablet», Tablet scannt, Übernahme erst nach Admin-PIN), Auge an Zugangsfeldern, PIN-Hinweis in den
  Einstellungen. Am Tablet bestätigt: Icon da, startet als App ohne Adresszeile (nur Statusleiste sichtbar).
- **Davor (24.11.2026):** Härtung für Tocco, live als v0.2.1: Admin-PIN (beim ersten Öffnen der Einstellungen
  festlegen; schützt Einstellungen, Spielende löschen, Turnier abbrechen, Annullieren), Prüfung geladener Daten,
  CSP, «Letzte Spiele» mit ⚠ und Annullieren. Neon-SQL ist in der Datenbank (darts_save mit Prüfung, 200 Stände +
  einer pro Tag, darts_forget, darts_tablet eingeschränkt) – von Claude im SQL-Editor ausgeführt und geprüft.
  GitHub-Ruleset «protect main» (kein Force-Push, kein Löschen) aktiv.
- **Nächster Schritt:** Tablet fertig einrichten: «Dauerhaft speichern», Admin-PIN und PIN-Hinweis, Neon-Zugang
  per QR, Sicherung laden, Turnier testen. **Kiosk:** App vom Startbildschirm (Vollbild), Bildschirmfixierung bzw.
  App-Fixierung einschalten (Menüpfad am Gerät prüfen), USB-Debugging aus, Gerätesperre mit Code.
  Ständer für Tablet und Pfeile (Stehtisch, mit TOCCO-Logo): v1 gezeichnet in
  `3d-druck/auftraege/aktiv/tablet-halterung/`, wartet auf Pfeilmasse, dann Testkörper und Druck.
- **Offene Fragen an Andrea:** keine
- **Voraussetzungen / Startcheck:** keiner. Push löst ein Release aus.

## Offen

Die Phasen und Ideen stehen in `PLAN.md`; hier nur, was konkret ansteht.

- **Abgleich zwischen Geräten (02.12.2026, lokal committet, noch nicht gepusht):** Datensätze mit Zeitstempel «u»,
  Grabsteine «removed», `Darts.merge`; App holt den neusten Stand, führt zusammen, hängt an (`darts_sync` mit
  Konfliktprüfung). Vor dem Push: `darts_sync` in Neon anlegen (SQL in index.html), sonst fällt die App auf
  `darts_save` ohne Konfliktprüfung zurück. Danach an zwei Geräten testen. Grenze: Turnier nur auf einem Gerät spielen.
- Ranglisten aus Neon auch am Handy anzeigen (`PLAN.md`, «Später möglich»)
- Turnier am echten Tablet testen (Plan bei vielen Personen, Hochformat)
- Ideen Turnier: «Best of 3» für den Final
