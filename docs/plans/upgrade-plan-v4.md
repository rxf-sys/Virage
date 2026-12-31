# Virage – Upgrade-Plan v4

Stand: 31.12.2026 · Status: Phase 6 und Phase 7 umgesetzt und abgenommen. Phase 8 bis 11 warten auf Freigabe. Plan v3 ist vollständig umgesetzt (PRs #20 bis #25), die Phasen zählen deshalb ab 6 weiter.

Umfang: S = eine Stelle, M = ein Bereich mit mehreren Dateien, L = Server, Web und Datenbank zusammen.

## 1. Kurzfassung

Die Technik ist gesund: 466 Tests grün, Lint, Typprüfung und Build ohne Fehler, keine bekannten Sicherheitslücken in den Laufzeit-Abhängigkeiten. Ein Wechsel von React, Fastify oder SQLite brächte nichts, was Du merken würdest. Verbesserungen liegen an fünf Stellen:

1. **Laden:** Die App wird unkomprimiert ausgeliefert, am Handy wird die 3D-Ansicht immer mitgeladen.
2. **Zahlen:** Garage und Home Assistant nennen für dasselbe Jahr verschiedene Ausgaben.
3. **Aussehen:** Alle Autos teilen sich eine Silhouette, Daten stehen in Listen statt in Diagrammen.
4. **Bedienung:** Tanken erfassen dauert zu lange, die Suche kennt keine Teile, Löschen ist endgültig.
5. **Voraussicht:** Termine nach Kilometern erscheinen nicht im Kalender und rechnen mit alten Kilometerständen.

## 2. Befunde

Gemessen am 26.12.2026 mit Beispieldaten. Handy heißt 393 × 852 px, 4-fach gedrosselte CPU, DevTools-Profil „Fast 4G“, erster Aufruf ohne Vorrat des Service Workers.

| # | Befund | Beleg | Phase |
|---|---|---|---|
| 1 | Alle Dateien und API-Antworten gehen unkomprimiert raus. Das bremst den ersten Aufruf und jedes Update, danach kommt die App aus dem Vorrat des Service Workers. | `apps/server/src/app.ts:113`: kein `content-encoding`, `max-age=0`. Garage am Handy 778 kB, mit Brotli 220 kB; Inhalt sichtbar nach 1,87 s statt 1,54 s. Vorrat 1.148 kB statt 385 kB. | 6 |
| 2 | Die Fahrzeugseite lädt den 3D-Code sofort, obwohl die Ansicht weit unten steht. | 1.032 von 1.985 kB JavaScript, bewusst nicht im Vorrat und deshalb bei jedem Besuch neu angefragt; die 3D-Fläche beginnt am Handy bei 1.681 px. | 6 |
| 3 | Zwei Summen für dieselben Ausgaben. | Garage 3.677,80 €, Home Assistant 4.296,54 €: `garageState.ts:38` zählt Kraftstoff mit, `summarizeCosts` (`routes/maintenance.ts:48`) nicht. Nur die Kostenseite weist darauf hin („ohne Kraftstoff“), die Garage nicht. | 6 |
| 4 | Das 3D-Standardauto ist immer blau. | `CarModel.tsx:53` hat eine feste Farbe, das 2D-Bild nimmt die Lackfarbe. | 6 |
| 5 | Gleiche Zustände, verschiedene Farben. | „Überfällig“ ist auf der Wartungsseite orange, in der Garage rot; „Bald fällig“ sieht aus wie „In Arbeit“. | 6 |
| 6 | Log-Listen lesen alle Messreihen, um sie wegzuwerfen. | `routes/logs.ts:124`: 43 Logs 71 ms, ohne Messreihen 0,8 ms. `/performance` rechnet jedes Mal neu (72 bis 79 ms bei 40 Logs) und blockiert solange den Server. | 6 |
| 7 | Eine fehlgeschlagene Sicherung bemerkt niemand. | Sie steht nur im Server-Log (`backup.ts:189`). Alle Sicherungen liegen auf derselben Platte wie die Daten. | 6 |
| 8 | Zwischen 0 und 2 Uhr gilt noch der Vortag. | `todayIso()` (`maintenance.ts:86`) und `isoToday()` im Web rechnen in UTC. | 6 |
| 9 | Golf, S3 und Caddy haben dieselbe Silhouette. | Es gibt kein Feld für die Karosserie. Ein weißes Auto ist auf hellem Grund kaum zu sehen. | 7 |
| 10 | 71 Tankfüllungen und 4 Wertschätzungen ohne Diagramm. | Seiten am Handy bis 3.460 px lang (Wartung). | 7 |
| 11 | `motion` wird nur für Einblendungen, Balken und Rundinstrumente gebraucht. | 7 Dateien, geschätzt 55 kB komprimiert. | 7 |
| 12 | Tanken erfassen: 3 Taps und 1,6 Bildschirme Scrollen bis zum Formular, dann 7 Felder. | Der letzte Kilometerstand wird nicht angezeigt. | 8 |
| 13 | Termine nach Kilometern fehlen im Kalender. | `calendar.ts:48` übernimmt nur Einträge mit Datum. | 9 |
| 14 | „Noch 602 km“ rechnet mit dem letzten Stand, auch wenn er Monate alt ist. | `due.ts:35` | 9 |
| 15 | Die Suche (⌘K) kennt nur Fahrzeuge, Projekte und Seiten. | `CommandPalette.tsx:26`: keine Teile, Teilenummern, Wartungen, Dokumente, Fehlercodes. | 10 |
| 16 | Löschen ist überall endgültig. | 17 Texte mit „endgültig“, kein Papierkorb. | 10 |
| 17 | Live-Daten gehen auf dem iPhone nicht. | Safari kann kein Web Bluetooth. | 11 |

## 3. Reihenfolge

**6 → 7 → 8 → 9 → 10 → 11**

- Phase 6 ist unabhängig vom Design und wirkt sofort.
- Phase 7 bringt die Prognose der Kilometer schon mit, weil die Linie auf der Fahrzeugseite sie braucht. Phase 9 nutzt sie für Kalender, Push und Wartung.
- Phase 11 beginnt mit einem Versuch an Deinem Gerät. Den kannst Du jederzeit vorziehen.
- Je Phase ein eigener Branch und PR.

## 4. Phasen

### Phase 6 – Korrekturen und Auslieferung (M)
- Dateien beim Build mit `node:zlib` vorkomprimieren, `@fastify/static` liefert sie mit `preCompressed` aus. Dateien mit Hash im Namen dürfen ein Jahr im Cache bleiben, `index.html` und Service Worker nicht. API-Antworten über `@fastify/compress`.
- 3D-Ansicht erst laden, wenn sie geöffnet wird. Standardauto in der Lackfarbe des Fahrzeugs.
- Eine Kostenfunktion für Garage, Fahrzeug, Kostenseite und Home Assistant. Kraftstoff zählt mit und wird als „davon Kraftstoff“ ausgewiesen.
- Log-Listen ohne Messreihen abfragen. Beschleunigungsläufe nicht bei jedem Aufruf neu berechnen.
- „Heute“ in Ortszeit, eine Funktion in `packages/shared`.
- Farben für Zustände überall gleich: überfällig rot, in den nächsten 30 Tagen orange, geplant neutral, immer mit Symbol und Text.
- Sicherung: letzter Erfolg und Anzahl in der Seitenleiste, Push bei Fehlschlag, auf Wunsch zusätzliche Kopie in einen zweiten Ordner (NAS oder zweite Platte).
- *Verifikation:* Test auf `content-encoding` und Cache-Header, Garage am Handy unter 230 kB, Fahrzeugseite ohne 3D-Code bis zum Öffnen, gleiche Summe an allen vier Stellen, Datumstest um 00:30 Uhr, Sicherung in einen schreibgeschützten Ordner löst Hinweis und Push aus.
- *Ergebnis (29.12.2026):* umgesetzt, alle Punkte der Verifikation erfüllt. Alter und neuer Stand im Wechsel gemessen, erster Aufruf am Handyprofil über HTTP/2:

| | vorher | nachher |
|---|---|---|
| Garage, übertragen | 770 kB | 226 kB |
| Garage, Inhalt sichtbar | 1,75 s | 1,18 s |
| Fahrzeugseite, übertragen | 1.921 kB | 263 kB |
| Fahrzeugseite, Inhalt sichtbar | 1,83 s | 1,69 s |
| Liste mit 43 Logs | 77 ms | 5 ms |
| Beschleunigungsläufe aus 43 Logs | 78 ms je Aufruf | 90 ms einmal je Serverstart, danach 4 ms |

- *Abweichung vom Vorschlag:* Die Läufe stehen nicht in der Datenbank. Die Berechnung dauert 0,9 ms, teuer ist nur das Einlesen der Messreihen. Der Server liest sie deshalb einmal und merkt sich die Läufe. Das spart eine Datenbankänderung, und bei einer besseren Erkennung veraltet nichts.

### Phase 7 – Neues Design (L, in drei Teilen mit je eigener Bildabnahme)
Leitidee: **Das Auto steht auf seinem eigenen Kilometerzähler.** Unter dem Boden liegt, was war: je tiefer der Punkt, desto teurer. Vor dem Auto liegt, was kommt. Die Form greift das Logo auf (Anfahrt, Scheitelpunkt, Ausfahrt).

- **7a Grundlage:** Farben (Sand, Navy, Weiß; dunkel als eigene Abstufung), Schrift Sofia Sans für alles (lokal, 38 kB, freie Lizenz), Seitenrahmen, Tabellen und Listen ohne Kästen. Animationen in CSS und View Transitions, `motion` entfällt.
- **7b Fahrzeuge:** Felder für Karosserie und Länge. Seitenansichten je Karosserie in Lackfarbe, in der Garage maßstäblich nebeneinander. Kennzeichen als Erkennungszeichen, die HU-Plakette trägt die Farbe des nächsten HU-Jahres. Eigene Seitenbilder und 3D-Modelle bleiben möglich.
- **7c Seiten und Diagramme:** Kilometerlinie, am Handy als Listen „Voraus“ und „Bisher“. Kosten nach Art, Verbrauch vor und nach dem Umbau, Wert gegen Investition, jeweils auch als Tabelle. uPlot bleibt für Messreihen, die drei neuen Diagramme sind eine kleine SVG-Komponente.
- Umbau, Wartung, Daten, Kosten und Projekte wie in der Vorschau. Versionen, Dokumente, Lager, Live-Instrumente, Fahrzeugakte, Vergleich und Einstellungen behalten ihren Aufbau und bekommen Schrift, Farben und Tabellen.
- *Verifikation:* axe ohne Verstöße hell und dunkel, kein Überlauf bei 16 Breiten von 320 bis 1.920 px, keine überlappenden Beschriftungen auf der Linie (Test mit 0, 1 und 200 Einträgen sowie ohne Kilometerstand), Bedienung per Tastatur, Fahrzeugseite am Handy unter 1.700 px (heute 2.337 px), Bilder vorher/nachher.
- *Ergebnis 7a (30.12.2026):* umgesetzt. axe ohne Verstöße auf allen Seiten hell und dunkel, bei 16 Breiten von 320 bis 1.920 px läuft auf 20 Seiten nichts über und nichts überdeckt sich. Ein Test rechnet für jede Textfarbe den Kontrast auf jeder Fläche nach, auf der sie vorkommt. Die Schrift ist auch in der exportierten Fahrzeugakte und ohne Verbindung da. Gemessen am Handyprofil:

| | nach Phase 6 | nach 7a |
|---|---|---|
| Garage, übertragen | 223 kB | 227 kB, davon 40 kB Schrift |
| Fahrzeugseite, übertragen | 258 kB | 262 kB |
| Fahrzeugseite, Höhe | 2.138 px | 1.836 px |
| Fahrzeug, Tab „Daten“, Höhe | 2.865 px | 2.418 px |

- *Ergebnis 7b (30.12.2026):* umgesetzt. Neun Karosserien, in der Garage im selben Maßstab nebeneinander. Fehlt die Karosserie, schätzt die App sie aus dem Namen, fehlt die Länge, gilt die übliche der Karosserie. Das Kennzeichen steht am Fahrzeug und an den Einträgen in „Wartung & Kosten“ und „Projekte“. Die Migration ergänzt zwei leere Spalten; an einer Kopie der Beispieldaten blieben alle 257 Zeilen gleich, der Schnappschuss lag vorher da. axe ohne Verstöße hell und dunkel, 20 Seiten bei 16 Breiten ohne Überlauf, in der Garage auch beim Ziehen am Fensterrand. Was die meisten Seiten gemeinsam brauchen, liegt jetzt in einer Datei statt in 16 kleinen, deshalb lädt die App trotz der Zeichnungen etwas weniger als vorher. Gemessen am Handyprofil mit drei Fahrzeugen:

| | nach 7a | nach 7b |
|---|---|---|
| Garage, übertragen | 227 kB in 41 Anfragen | 226 kB in 33 Anfragen |
| Fahrzeugseite, übertragen | 262 kB in 57 Anfragen | 258 kB in 46 Anfragen |
| Garage, Höhe | 1.422 px | 852 px, passt auf einen Bildschirm |
| Fahrzeugseite, Höhe | 1.836 px | 1.753 px |

- *Ergebnis 7c (31.12.2026):* umgesetzt. Das Auto steht auf seiner Kilometerlinie: Teure Einträge hängen tief, kommende Termine liegen auf der Straße davor. Am Handy sind es die Listen „Voraus“ und „Bisher“. Termine nach Kilometern bekommen dort, in der Garage und unter „Wartung“ einen voraussichtlichen Monat, und jeder Termin lässt sich gleich in der Liste mit „Erledigt“ abschließen. Kosten nach Art, Verbrauch vor und nach dem Umbau und Wert gegen Investition gibt es als Diagramm und als Tabelle. Die Kosten zeigen die letzten zwölf Monate statt des Kalenderjahrs, damit das Diagramm im Januar nicht mit einem einzigen Balken beginnt. „Wartung & Kosten“ heißt jetzt „Kosten“, weil in der Garage steht, was fällig ist. axe ohne Verstöße hell und dunkel, 20 Seiten bei 16 Breiten ohne Überlauf. Auf der Linie überlappt nichts, geprüft mit 0, 1 und 200 Einträgen und ohne Kilometerstand, und sie lässt sich mit der Tastatur bedienen. Die Garage ist länger, weil Termine, Ausgaben und Projekte dort neu sind; ihr Budget von 230 kB ist damit fast ausgeschöpft. Die Fahrzeugseite lädt für Linie und Diagramme 15 kB mehr. „Verschieben“ aus der Vorschau steht in keiner Phase und fehlt deshalb. Gemessen am Handyprofil mit drei Fahrzeugen, beide Stände am selben Tag:

| | nach 7b | nach 7c |
|---|---|---|
| Garage, übertragen | 225 kB in 33 Anfragen | 229 kB in 26 Anfragen |
| Fahrzeugseite, übertragen | 258 kB in 46 Anfragen | 274 kB in 40 Anfragen |
| Garage, Höhe | 852 px | 1.739 px |
| Fahrzeugseite, Höhe | 1.753 px | 1.694 px |
| Fahrzeug, Tab „Daten“, Höhe | 2.418 px | 1.876 px |

### Phase 8 – Schnell erfassen (M)
- Ein Formular für Tanken, Wartung, Stand und Beleg, erreichbar von jeder Seite: Taste N, „+“ in der Tab-Leiste, am Mac zusätzlich über das Dock-Symbol. iPhones zeigen solche Kurzbefehle für Web-Apps nicht an, dort hilft eine feste Adresse für die App „Kurzbefehle“, sie öffnet sich in Safari.
- Fahrzeug, Datum und Tankstelle sind vorbelegt, letzter und erwarteter Kilometerstand stehen am Feld. Verbrauch und Literpreis erscheinen beim Tippen, unplausible Werte werden gemeldet.
- Läuft über die vorhandene Offline-Warteschlange.
- *Verifikation:* E2E am Handyformat: 1 Tap und 3 Felder bis zur gespeicherten Tankfüllung, auch offline.

### Phase 9 – Vorausschau (M)
- Kilometer je Monat aus den letzten zwölf Monaten. Termine nach Kilometern bekommen ein voraussichtliches Datum („etwa Oktober 2027“); was zuerst kommt, zählt.
- Diese Termine erscheinen in Kalender, Push und Home Assistant.
- Ist der letzte Stand älter als 45 Tage, rechnet die App mit dem erwarteten Stand und sagt das dazu.
- *Verifikation:* Tests mit festen Daten (kein Stand, ein Stand, lange Pause), Rückrechnung an vorhandenen Einträgen: Abweichung zwischen Prognose und tatsächlichem Termin wird ausgewiesen.

### Phase 10 – Finden und Rückgängig (L)
- Suche mit SQLite FTS5 über Teile und Teilenummern, Wartung, Projekte, Dokumente samt PDF-Text, Fehlercodes und Codierungen. Versuch mit 20.000 Einträgen: 10,6 ms, Umlaute und Teilenummern werden gefunden.
- Löschen verschiebt in einen Papierkorb: sofort „Rückgängig“, danach 30 Tage in den Einstellungen. Gelöschtes wird als Schnappschuss samt Unterdaten und Dateien abgelegt, damit nicht jede Abfrage Gelöschtes ausfiltern muss. Beim Fahrzeug bleibt die Rückfrage.
- *Verifikation:* für jede löschbare Art: löschen, wiederherstellen, Daten und Dateien identisch; Gelöschtes taucht in der Suche nicht auf; Aufräumen nach 30 Tagen.

### Phase 11 – Live-Daten auf dem iPhone (Versuch S, danach Entscheidung)
1. Versuch mit der kostenlosen Safari-Erweiterung „Web Bluetooth for Safari“ (ab iOS 26). Sie stellt die Schnittstelle bereit, die Virage schon nutzt. Ungeprüft ist, ob sie in der App vom Home-Bildschirm wirkt. Der Adapter muss Bluetooth Low Energy können, zum Beispiel OBDLink CX; der OBDLink MX+ kann es nicht.
2. Reicht das nicht: kleine iOS-Hülle mit Capacitor um dieselbe Oberfläche. Das braucht Xcode auf dem Mac und eine regelmäßige Signierung.
- *Verifikation:* Verbindung, zehn Minuten Aufzeichnung und Wiederverbindung am echten Adapter. Das geht nur an Deinem Gerät.

## 5. Stack

| Bereich | Vorschlag | Grund |
|---|---|---|
| Schrift | Sofia Sans statt Systemschrift | eigenes Gesicht, auf Mac, iPhone und Windows gleich |
| Animation | CSS statt `motion` | weniger Code für dieselben Effekte |
| Diagramme | eigene SVG-Komponente neben uPlot | 12 Balken brauchen keine Bibliothek, Messreihen schon |
| Suche | SQLite FTS5 | ist im vorhandenen SQLite enthalten |
| PDF-Text | `unpdf` (neu) | Belege und Gutachten nach Inhalt finden |
| Auslieferung | `node:zlib` beim Build, `@fastify/compress` (neu) für die API | siehe Befund 1 |
| iPhone | Safari-Erweiterung, sonst Capacitor (neu) | siehe Phase 11 |

**Bleibt:** React 19, Vite 8, react-router 8, TanStack Query, React Aria, Fastify 5, better-sqlite3, drizzle 0.45, Zod 4, three/r3f, uPlot.
**Geprüft und verschoben:** drizzle 1.0 (nur Release Candidate), `node:sqlite` (in Node 26 noch „Release candidate“). Neu bewerten, sobald beide stabil sind.
**Weiter verworfen (v3):** SSR-Frameworks, Svelte/Solid, Postgres, Tailwind, Bun/Deno/Hono, ECharts, Mehrbenutzer, KI-Assistent.

## 6. Datenbankänderungen

Alle ergänzen nur, vorhandene Spalten bleiben. Vor jeder Migration entsteht wie bisher ein Schnappschuss, ausgeführt wird sie erst nach Deiner Bestätigung.

| Phase | Änderung |
|---|---|
| 6 | keine; der Zustand der Sicherungen steht in der vorhandenen Tabelle `settings` |
| 7 | `vehicles`: Karosserie, Länge |
| 10 | Suchindex, Papierkorb, extrahierter Dokumenttext |

## 7. Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| Neues Design bricht Funktionen | E2E-Kernflüsse laufen vor jedem Teil von Phase 7; drei getrennte Abnahmen |
| Zeichnung passt nicht zum Auto | allgemeine Form je Karosserie, eigenes Seitenbild hat Vorrang |
| Kilometerlinie bei sehr vielen Einträgen unübersichtlich | nahe Einträge werden zusammengefasst, Filter nach Art; Test mit 200 Einträgen |
| Prognose liegt daneben | immer als „etwa“ gekennzeichnet, festes Datum hat Vorrang |
| Kostenzahlen ändern sich sichtbar, weil Kraftstoff dazukommt | Anteil wird ausgewiesen, Hinweis in der Beschreibung des PR |
| Komprimierung schon durch `tailscale serve` | geprüft: `tailscale serve` komprimiert nicht, der Punkt bleibt nötig |

## 8. Offene Entscheidungen

| # | Frage | Empfehlung |
|---|---|---|
| 1 | Design wie in der Vorschau? | ja; ohne Phase 7 bleiben 6, 8, 9 und 10 trotzdem sinnvoll |
| 2 | Neue Abhängigkeiten `unpdf` und `@fastify/compress`, Schriftdatei Sofia Sans? | ja |
| 3 | Zweiter Ort für Sicherungen? | ja, ein Ordner auf NAS oder zweiter Platte genügt |
| 4 | Welchen OBD-Adapter hast Du? | bestimmt, ob Phase 11 überhaupt möglich ist |

Nicht eingeplant, als Idee notiert: Kostenvorschau für zwölf Monate, Container-Image für ARM.

## 9. Grundlage

- Geprüft: Lint, Typprüfung, Build, 466 Unit-Tests, `npm audit --omit=dev`, 15 Seiten am Mac- und Handyformat hell und dunkel. E2E-Tests lokal nicht ausgeführt, in der CI zuletzt grün (23.12.2026).
- Vorschau: 56 axe-Läufe ohne Befund, kein Überlauf bei 16 Breiten. Die Daten darin sind erfunden.

## 10. Quellen

- Web Bluetooth in Safari: https://caniuse.com/web-bluetooth · https://bugs.webkit.org/show_bug.cgi?id=101034
- Safari-Erweiterung: https://apps.apple.com/app/id6761301368 · https://webble-safari-extension.pages.dev/docs
- Capacitor und Bluetooth LE: https://github.com/capacitor-community/bluetooth-le
- OBDLink CX (Bluetooth LE): https://support.obdlink.com/support/solutions/articles/43000746707-obdlink-cx-adapter-notes · MX+ (Bluetooth 3.0): https://www.obdlink.com/faq/
- Kurzbefehle im Manifest, nur macOS ab Safari 17.4: https://bugs.webkit.org/show_bug.cgi?id=201964 · https://firt.dev/notes/pwa-ios/
- drizzle 1.0: https://orm.drizzle.team/docs/v0-v1-changes · https://newreleases.io/project/npm/drizzle-orm/release/1.0.0-rc.6
- `node:sqlite`: https://nodejs.org/download/release/v26.13.1/docs/api/sqlite.html
- Farben der HU-Plakette: https://www.tuvsud.com/de-de/presse-und-medien/2026/januar/hu-plakette-2026-ist-braun · https://www.kfz-auskunft.de/news/20837.html
- Paketversionen: npm-Registry, abgefragt am 26.12.2026
