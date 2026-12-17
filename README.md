# office-darts

Eine kleine Website für die Dartscheibe im Büro: Spielregeln, Hausregeln, Resultate, Ranglisten –
und Vorschläge, mit wem man als Nächstes spielen könnte. Ziel ist nicht nur Spass, sondern dass
Leute zusammen spielen, die sich im Arbeitsalltag sonst kaum begegnen.

> **Status:** Tablet-App im Ordner [`site/`](site/). Tests: `node test/scoring.test.js`.
> Weiteres in [PLAN.md](PLAN.md), offene Punkte in [BACKLOG.md](BACKLOG.md).

## Grundsätze

1. **Spielzeit ist keine Arbeitszeit.** Gespielt wird in der Pause oder vor bzw. nach der Arbeit.
   Wer spielt, ist ausgestempelt bzw. erfasst die Zeit nicht als Arbeitszeit. Das steht auf jeder
   Seite gut sichtbar – nicht im Kleingedruckten.
2. **Freiwillig.** Niemand muss mitspielen, niemand muss in einer Rangliste erscheinen.
3. **Rücksicht.** Lärm, Sicherheitsabstand, Pfeile wegräumen – die Hausregeln gelten für alle.
4. **Datenschutz.** Nur so viele Daten wie nötig. Mitmachen per Opt-in, Spitzname statt echtem
   Namen möglich, auf Wunsch gelöscht (Schweizer revDSG): Löschen geht über die Admin-PIN; ältere
   Stände in Neon bereinigt `darts_forget` (Befehl wird beim Löschen angezeigt). Heruntergeladene
   Sicherungsdateien enthalten den Namen weiterhin – darum nur so viele aufbewahren wie nötig.
5. **Begegnungen zählen.** Ein Spiel mit jemandem, mit dem man selten oder noch nie gespielt hat,
   gibt einen Bonus.

## Was die App kann

Eine statische Seite ([`site/`](site/)), als App auf dem Tablet neben der Scheibe installiert:

- **Treffer erfassen:** Scheibe antippen, wo die drei Pfeile stecken – 501/301 (Double- oder Single-Out,
  Finish-Vorschlag), Cricket und Around the Clock. Das Resultat ergibt sich daraus, kein Login nötig.
  Falsch erfasst: Pfeil antippen und Feld neu wählen; «Rückgängig» geht auch über den Spielerwechsel zurück.
- **Zwei Ranglisten** (Gesamt, Jahr, Quartal, Monat) mit Ehrentafel:
  - **Können** – eine Elo-Wertung: Wer gegen Stärkere gewinnt, steigt mehr.
  - **Vernetzung** – 1 Punkt pro Gegenüber und Monat (die Anzahl Spiele zählt nicht); «Mit wem noch nie?».
- **Turnier (K.-o.)** mit Auslosung pro Runde, Freilos, kleinem Final, Podest und freiwilligen Platzierungsspielen.
- **Töne** (Standard aus, pro Gerät): je Ereignis (Daneben, Bust, 180, Sieg …) eine Mischung aus eingebauten Tönen und
  eigenen Aufnahmen auf einer Zeitleiste; Aufnahmen über die Neon-Tabelle `darts_sound` (Abschnitt «Töne» in `site/neon.sql`).
- **Info:** Spielregeln, Hausregeln und der Hinweis zur Arbeitszeit.
- **Daten:** im Browser des Tablets, dazu Sicherungsdatei und optional eine Neon-Datenbank, über die sich
  mehrere Geräte abgleichen (siehe unten).

Verworfen (23.11.2026): eigene Konten und Resultate am Handy – siehe [PLAN.md](PLAN.md).

## Datenbank einrichten (Neon, optional)

Ohne Datenbank bleibt alles im Browser des Tablets. Mit Neon (Postgres, gratis) gibt es eine Geschichte
der Stände und den Abgleich zwischen Geräten (Tablet, PC).

1. Bei [neon.tech](https://neon.tech) ein Projekt anlegen (Datenbank `neondb`).
2. Im **SQL Editor** den Inhalt von [`site/neon.sql`](site/neon.sql) ausführen – vorher
   `LANGES-ZUFALLS-PASSWORT` durch ein eigenes langes Passwort ersetzen. Bei einer bestehenden Datenbank
   genügt alles ab der ersten `create or replace function` (Tabelle und Benutzer gibt es schon); so
   kommen neue Funktionen wie `darts_sync` dazu.
3. In Neon die Verbindungsadresse kopieren und Benutzer und Passwort durch `darts_tablet` und das
   Passwort aus Schritt 2 ersetzen: `postgresql://darts_tablet:…@ep-….neon.tech/neondb`.
4. In der App am PC: Einstellungen (Admin-PIN) → «Datenbank (Neon)» → Adresse eintragen,
   «Speichern und testen».
5. Tablet: am PC «QR-Code fürs Tablet» zeigen, mit dem Tablet scannen, Admin-PIN eingeben.

Person auch aus alten Ständen löschen: im SQL Editor `select darts_forget('<id>');` – die App zeigt
den Befehl beim Löschen an. Dasselbe SQL steht auch in der App unter «Datenbank einrichten».

## Versionen

Die Version steht in keiner Datei. Bei jedem Push auf `main` laufen die Tests; hat sich die App
(`site/`, `test/`) seit dem letzten Tag geändert, erstellt `.github/workflows/release.yml` Tag und
GitHub-Release: Patch +1, mit `[minor]` bzw. `[major]` im Commit-Betreff die entsprechende Stelle.
Release-Notes = Commit-Betreffe (also aussagekräftig schreiben, ohne Versionsnummer). Die App zeigt
die Version aus dem neuesten Release. Render deployt jeden Push selbst; Cache-Control `no-cache`
ist dort als Header gesetzt, darum gibt es kein `?v=` an CSS/JS.

## Sicherheit

Das Tablet hängt offen im Büro – geschützt ist, was Spass-Sabotage verhindert:
- **Admin-PIN** (beim ersten Öffnen der Einstellungen festgelegt, dort änderbar; vergessen → mit dem Neon-Zugang neu
  setzen) für Einstellungen, Löschen von Spielenden, Turnier abbrechen und Annullieren.
- **Geladene Daten werden geprüft** (Sicherungsdatei, Neon): fremde IDs, zu lange Texte oder unbekannte Personen
  werden abgelehnt; alles, was angezeigt wird, ist escaped; eine Content-Security-Policy lässt nur eigene Skripte
  und Verbindungen zu Neon und GitHub zu.
- **Neon:** Der Tablet-Benutzer darf nur `darts_save` und `darts_sync` aufrufen und lesen. Die Datenbank prüft Form und Grösse und
  behält 200 Stände plus einen pro Tag während eines Jahres – Spam kann die Geschichte nicht löschen.
- **Erfundene Resultate:** «Letzte Spiele» in der Rangliste markiert Unmögliches (zu wenige Pfeile, zu schnell
  erfasst); Annullieren mit PIN.
- **Neon-Zugang per QR-Code** (nur in den Einstellungen, also hinter der PIN): der Zugang steht nach «#» in der
  Adresse und geht nie an einen Server; das Tablet übernimmt ihn erst nach der Admin-PIN und bereinigt die Adresse sofort.
- **Kiosk-Modus** auf dem Tablet (Bildschirmfixierung), damit niemand an Adresszeile und Browser kommt.

## Mitmachen

Ideen und Rückmeldungen gerne als Issue. Der Plan mit den offenen Fragen steht in [PLAN.md](PLAN.md).

## Lizenz

MIT – siehe [LICENSE](LICENSE).
