# Virage – Upgrade-Plan v3

Stand: 22.12.2026 · Ersetzt Plan v2 (nicht im Repo). Dieses Dokument ist eigenständig lesbar.

Aufwand: S = bis ½ Tag, M = 1–2 Tage, L = 3+ Tage.

## 1. Was sich gegenüber v2 geändert hat

| # | Befund bei der Prüfung | Konsequenz in v3 |
|---|---|---|
| 1 | Passkeys brauchen einen Domainnamen und HTTPS; mit `http://<IP>:3000` funktionieren sie nicht. Dasselbe gilt für PWA, Web Push und Web Bluetooth (Live-Seite). | HTTPS mit festem Hostnamen ist der erste Schritt von Phase 0B, der Login kommt danach. Der Hostname ist danach fix, weil Passkeys an ihn gebunden sind. |
| 2 | `typescript-eslint` 8.77 verlangt TypeScript `<6.1.0`. „TS 7“ und „ESLint bleibt für die Hooks-Regeln“ schließen sich aus. oxlint 1.99 bringt die React-Hooks-Regeln selbst mit. | ESLint entfällt ganz: erst oxlint, danach TS 7. |
| 3 | sharp 0.35 liest in der fertigen npm-Version kein HEIC, nur AVIF (nachgemessen). „HEIC → JPEG mit sharp“ geht nicht. | iOS wandelt selbst in JPEG um, wenn `image/heic` nicht im `accept` steht. Für Altbestand ein WASM-Decoder, nur falls nötig. |
| 4 | Der Draco-Decoder kommt von `gstatic.com`. Eine Content-Security-Policy (helmet) hätte 3D-Modelle still kaputt gemacht. | Decoder wird selbst gehostet (Bugfix B), CSP kommt erst danach. Das Inline-Theme-Script in `index.html` braucht einen CSP-Hash. |
| 5 | Backup und Migrationen: Phase 0 (Login-Tabellen) wäre die erste Migration, der Snapshot davor aber Teil derselben Phase. | Phase 0 geteilt: 0A Datensicherheit zuerst, 0B Zugang danach. |
| 6 | Phase 2 zerlegt Komponenten, die Phase 3 neu baut. | Zerlegt wird erst beim Umbau in Phase 3. Phase 2 enthält nur das Fundament. |
| 7 | Playwright war erst ab Phase 2 in CI, Phase 1 braucht es aber zur Verifikation. iPhone-Fehler zeigen sich in Chromium nicht zuverlässig. | Playwright und axe kommen in Phase 1 und in die CI. Dort läuft zusätzlich WebKit. Vitest Browser Mode entfällt. |
| 8 | „Keine Touch-Ziele unter 44 px“ ist für Links im Fließtext nicht sinnvoll (WCAG nimmt sie aus). | 44 px gelten für Buttons, Felder, Tabs und Listenzeilen auf Touch-Geräten; Textlinks sind ausgenommen. |
| 9 | Nachgemessen: 5–10 API-Requests je Fahrzeug-Tab statt ~18; WAL und `foreign_keys` sind schon aktiv; `mm/dd/yyyy` ist die Sprache des Testbrowsers, kein App-Fehler. | TanStack Query bleibt (Cache, Neuladen bei Fokus), die Begründung ist aber Aktualität, nicht die Request-Zahl. Die beiden anderen Punkte entfallen. |

Bestätigt wurden unter anderem: Überlauf der Umbau-Seite (606 px) und der Wartung (402 px) bei 393 px, 12 Schriftgrößen, doppeltes `.segmented`, Backup komplett im RAM, 211 grüne Tests, Haupt-Bundle 512 kB.

## 2. Reihenfolge

**B → 1 → 0A → 0B → 2 → 3 → 4 → 5**

- Phase 1 hängt von nichts ab, ist klein und liefert das Testnetz für alles Weitere.
- 0A muss vor der ersten neuen Migration fertig sein.
- 0B liefert HTTPS und damit die Voraussetzung für PWA, Push und Live-Daten am Handy.
- Phase 2 (Data Mode) ist Voraussetzung für die View Transitions in Phase 3.

## 3. Phasen

### Bug B – 3D-Modell fehlt am Handy (S)
Reproduziert sind vier Wege, auf denen das Modell am Handy fehlt, während es am PC erscheint:
1. Die Seite war am Handy schon offen: Beim Zurückkehren wird nicht neu geladen.
2. Der Draco-Decoder von `gstatic.com` ist nicht erreichbar: Es bleibt das Standardauto, ohne jede Meldung.
3. Der Browser entzieht den WebGL-Context (Speicherdruck): leere Fläche, ohne Meldung.
4. Der Download bricht einmal ab: Der Fehler bleibt bis zum Neuladen der Seite gespeichert.

- Fix: bei Rückkehr neu laden, Decoder selbst hosten, Context-Loss abfangen und Szene neu aufbauen, Fehler mit „Erneut versuchen“, weniger GPU-Last auf Touch-Geräten.
- *Verifikation:* je Weg ein Test. Echte iPhone-Speichergrenzen lassen sich im Test nicht nachstellen, das wird am Gerät geprüft.

### Phase 1 – Responsive-Sofortfixes (M)
- Horizontale Überläufe, zerquetschte Zeilen, Touch-Ziele ≥ 44 px, Eingabefelder ≥ 16 px auf Touch-Geräten, `viewport-fit=cover` mit Safe-Area-Abständen (`lang="de"` ist schon gesetzt).
- Fokusring, Kontraste, Tabelle „Werte“, Geldbeträge rechtsbündig.
- `@playwright/test` und `@axe-core/playwright`, Audit-Skripte als E2E-Tests, eigener CI-Job.
- *Verifikation:* kein Überlauf auf 375/393/768, Touch-Ziele nach Regel 8, axe ohne AA-Verstöße hell und dunkel, Screenshots vorher/nachher.

### Phase 0A – Datensicherheit (M)
- Backup streamen (mit ZIP64), Restore als CLI-Befehl, nächtliches Auto-Backup mit Rotation, Snapshot vor Migrationen, Dateityp per Magic Bytes.
- *Verifikation:* Backup/Restore-Roundtrip, Speicherverbrauch beim Backup, Migration auf einer Kopie echter Daten.

### Phase 0B – Zugang & Betrieb (M)
1. HTTPS mit festem Hostnamen über Tailscale.
2. Host- und Origin-Prüfung, helmet mit CSP.
3. Passkey-Login (SimpleWebAuthn) samt Notfallzugang per CLI auf dem Server, Rate-Limit nur auf den Login-Routen. `/api/health` bleibt offen (Docker-Healthcheck).
4. GHCR-Image aus der CI, manuelles Update per Befehl, Renovate, Versionsnummer aus `package.json`.
- *Verifikation:* Origin-Tests, Aufruf ohne Login liefert 401, Notfallzugang geprobt.

### Phase 2 – Fundament (L)
- `packages/shared` mit Zod 4, TanStack Query, react-router Data Mode mit Lazy-Routen, Error Boundary, zentraler Error-Handler.
- Fehlende `/assets/*`-Dateien mit 404 beantworten statt mit `index.html`; nach einem Deploy lädt eine noch offene Seite dann neu, statt beim Nachladen abzubrechen.
- oxlint ersetzt ESLint, danach TS 7.
- *Verifikation:* Haupt-Bundle vorher/nachher (Ziel < 300 kB), alle Tests grün.

### Phase 3 – Design (L, in vier Teilen mit je eigener Bildabnahme)
- **3a Token-System:** Typo-Skala nach HIG (Mobile 34/22/17/15/13), Einrückung 16/20 px, Radien, Motion-Tokens, Stylelint gegen Rohwerte; je Muster genau eine Komponente (Segmented Control, Liste, Tabelle).
- **3b Shells:** unter 820 px Tab-Bar mit Safe Area, Large Title und Zurück-Button statt Sidebar; ab 1024 px Sidebar als Quellliste, Sticky-Toolbar, Inhalt bis ~1.200 px, Radien 6–7 px statt Pillen.
- **3c Seiten:** Fahrzeugseite mit 4 statt 6 Tabs, gruppierte Listen statt Karten in Karten, Verlauf gruppiert und begrenzt, Sheets und Action Sheets mit React Aria. Große Komponenten werden dabei zerlegt. Kicker-Zeilen, Farbstreifen und pulsierende Tags entfallen.
- **3d Charts und Feinschliff:** uPlot mit Crosshair, Zoom und gekoppelten Plots, View Transitions, Command Palette (⌘K), Leerzustände, Garage mit Übersichtszeile.
- Serverseitige GLB-Optimierung (Texturen 2048 px, Meshopt) nur, wenn die Diagnose am Gerät große Modelle als Ursache zeigt.

### Phase 4 – Features (L)
- PWA mit Web Push für Fälligkeiten, abonnierbarer ICS-Kalender, Fixkosten und Kfz-Steuer, Codierungs-Historie aus VCDS-Autoscans, OBD Freeze Frame/Readiness/Mode 06, Bild-Thumbnails, weitere Leistungsläufe.
- Zu beachten: Der ICS-Kalender braucht eine Token-URL, weil Kalender-Apps keinen Passkey-Login können. Web Bluetooth und Web Serial gibt es in Safari auf dem iPhone nicht, Live-OBD bleibt dort außen vor.

### Phase 5 – Große Features (je L, nach Rücksprache)
Je Teil ein eigener Branch, in dieser Reihenfolge:

- 5a Offline-Erfassung: Tanken, Wartung und Kilometerstand ohne Verbindung, spätere Übertragung.
- 5b Teile-Planer und Lager: Einkaufsliste über alle Projekte, Bestand an Verbrauchsmaterial.
- 5c Home Assistant und Webhooks.
- 5d Live-Dashboards mit HUD und eigenen PIDs.
- 5e KI-Belegerfassung: Nur das aufgenommene Bild geht an die Claude API, die Werte werden vor dem Speichern geprüft. Ohne API-Schlüssel ist die Funktion ausgeblendet. Kein Assistent.
- 5f Teilen: Export der Fahrzeugakte als einzelne HTML-Datei statt eines Links, Kennzeichen und FIN ausblendbar.

## 4. Risiken

| Risiko | Gegenmaßnahme |
|---|---|
| Aussperren durch Passkey-Verlust oder geänderten Hostnamen | Notfallzugang per CLI, zwei Passkeys (iPhone und Mac) |
| Visueller Umbau bricht Funktionen | E2E-Kernflüsse vor Phase 3 vollständig |
| `@react-three/fiber` 9 erlaubt React nur bis `<19.4` | Renovate-Gruppe React + r3f, kein Auto-Merge |
| `fastify-type-provider-zod` 7 zieht `@fastify/swagger` als Pflicht-Peer nach | vor Phase 2 entscheiden: mitnehmen oder eigener kleiner Zod-Compiler |

## 5. Entscheidungen (22.12.2026)

- Zugang: Passkeys in der App, Tailscale für HTTPS und Fernzugriff.
- Deployment: Image aus der CI, Aktualisierung von Hand.
- Cloud-KI: nur für die Belegerfassung (Phase 5e), kein Assistent.

**Stack bleibt:** React 19, Vite 8, Fastify 5, SQLite mit drizzle 0.45, plain CSS mit Tokens, motion, three/r3f.
**Verworfen:** SSR-Frameworks, Svelte/Solid, Postgres, Tailwind, Bun/Deno/Hono, ECharts, i18n, Multi-User.

## 6. Quellen

- typescript-eslint und TS 7: https://github.com/typescript-eslint/typescript-eslint/issues/12518
- RP-ID bei Passkeys (keine IP-Adressen): https://web.dev/articles/webauthn-rp-id
- iOS Safari und große Texturen: https://bugs.webkit.org/show_bug.cgi?id=232357
- Paketversionen und Peer-Bereiche: npm-Registry, abgefragt am 22.12.2026
- drizzle 1.0 (abwarten bis stabil): https://orm.drizzle.team/docs/latest-releases
