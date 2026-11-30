# Backlog Office Darts

## Stand (30.11.2026)

- **Zuletzt (30.11.2026):** Tablet ist da (MatePad 10.4, HarmonyOS 2.0.0, Huawei-Browser 11.1.2.332). Neu:
  installierbar (PNG-Icons, maskable, Service Worker, Vollbild), Neon-Zugang per QR-Code (Einstellungen am PC →
  «QR-Code fürs Tablet», Tablet scannt, Übernahme erst nach Admin-PIN), Auge an Zugangsfeldern, PIN-Hinweis in den
  Einstellungen. Lokal getestet, am Tablet noch nicht.
- **Davor (24.11.2026):** Härtung für Tocco, live als v0.2.1: Admin-PIN (beim ersten Öffnen der Einstellungen
  festlegen; schützt Einstellungen, Spielende löschen, Turnier abbrechen, Annullieren), Prüfung geladener Daten,
  CSP, «Letzte Spiele» mit ⚠ und Annullieren. Neon-SQL ist in der Datenbank (darts_save mit Prüfung, 200 Stände +
  einer pro Tag, darts_forget, darts_tablet eingeschränkt) – von Claude im SQL-Editor ausgeführt und geprüft.
  GitHub-Ruleset «protect main» (kein Force-Push, kein Löschen) aktiv.
- **Nächster Schritt:** Tablet einrichten: alte Startbildschirm-Verknüpfung löschen, Seite im Huawei-Browser neu
  laden und neu hinzufügen (prüfen: Icon da, startet ohne Adresszeile?), «Dauerhaft speichern», Admin-PIN festlegen,
  Neon-Zugang per QR, Sicherung laden, Turnier testen. **Plan B**, falls der Huawei-Browser nicht als App startet:
  HarmonyOS 2 ist Android-basiert → Kiosk-Browser als APK von der Herstellerseite (z. B. Fully Kiosk Browser). **Kiosk:** App vom Startbildschirm (Vollbild), Bildschirmfixierung bzw.
  App-Fixierung einschalten (Menüpfad am Gerät prüfen), USB-Debugging aus, Gerätesperre mit Code.
  Halterung für Tablet und Pfeile: Auftrag in 3d-druck (Fragen offen).
- **Offene Fragen an Andrea:** keine
- **Voraussetzungen / Startcheck:** keiner. Push löst ein Release aus.

## Offen

Die Phasen und Ideen stehen in `PLAN.md`; hier nur, was konkret ansteht.

- Ranglisten aus Neon auch am Handy anzeigen (`PLAN.md`, «Später möglich»)
- Turnier am echten Tablet testen (Plan bei vielen Personen, Hochformat)
- Ideen Turnier: «Best of 3» für den Final
