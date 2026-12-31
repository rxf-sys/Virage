<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-horizontal.svg" />
    <img src="docs/brand/logo-horizontal-light.svg" alt="Virage" width="320" />
  </picture>
</p>

# Virage

Virage is a self-hosted virtual garage for your vehicles: master data, builds and parts, versioned upgrades you can compare, maintenance and documents, and live engine data via OBD.

> Status: early development. Vehicles, photos, documents, build projects with parts, versioning, maintenance with reminders and costs, VCDS log import with charts, live OBD over Bluetooth, a 3D view with part markers, a fuel log with consumption, documents with expiry dates, OBD fault codes, performance runs, a parts wish list, value tracking, a printable vehicle dossier and backups work.

## Structure

| Path | What |
|---|---|
| `apps/web` | React + TypeScript web app (Vite). Runs in Chrome so it can talk to Bluetooth OBD adapters via Web Bluetooth. |
| `apps/server` | Fastify API server with SQLite. In production it also serves the built web app. |
| `packages/shared` | What both sides agree on: the Zod schemas that check everything sent to the API, the response types and the allowed values. |

## Development

Requires Node.js 22.12+ (24 recommended, see `.nvmrc`).

```bash
npm install
npm run dev        # web on http://localhost:5173, API on http://localhost:3000
npm run check      # lint, typecheck, tests, build
npm run e2e        # browser tests against the build (once: npx playwright install chromium)
```

The Vite dev server proxies `/api` to the API server.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Server and database status |
| `GET` | `/api/auth` | Whether a login is required and whether the request has one |
| `POST` | `/api/auth/login/options`, `/api/auth/login`, `/api/auth/code`, `/api/auth/logout` | Log in with a passkey or a login code, log out |
| `GET`, `POST` | `/api/auth/passkeys` | List passkeys or add one (after `POST /api/auth/passkeys/options`) |
| `DELETE` | `/api/auth/passkeys/:id` | Remove a passkey and end its sessions |
| `GET`, `POST` | `/api/vehicles` | List or create vehicles |
| `GET`, `PATCH`, `DELETE` | `/api/vehicles/:id` | Read, update or delete a vehicle (deleting removes its files) |
| `POST` | `/api/vehicles/:id/mileage` | Enter an odometer reading; lower ones than the known one change nothing |
| `PUT` | `/api/vehicles/:id/cover` | Set or clear the cover photo |
| `GET`, `POST` | `/api/vehicles/:id/files` | List files or upload one (multipart, `?category=` for PDFs, `?kind=sideview` for a 2D side view image) |
| `GET`, `PATCH`, `DELETE` | `/api/files/:id` | Download, update (documents: category, expiry date) or delete a file |
| `GET` | `/api/documents/expiring` | Documents with an expiry date across all vehicles, most urgent first |
| `GET` | `/api/projects` | All projects with vehicle and cost totals |
| `GET`, `POST` | `/api/vehicles/:id/projects` | List or create projects of a vehicle |
| `GET`, `PATCH`, `DELETE` | `/api/projects/:id` | Read (with parts), update or delete a project |
| `POST` | `/api/projects/:id/parts` | Add a part |
| `GET` | `/api/receipts` | Whether receipts can be read |
| `POST` | `/api/receipts/:kind` | Read a photo of a receipt (`fuel`, `service`) without storing anything |
| `GET`, `POST`, `PUT`, `DELETE` | `/api/dashboards`, `/api/dashboards/:id` | Arrangements of gauges for live data |
| `GET`, `POST`, `PUT`, `DELETE` | `/api/custom-pids`, `/api/custom-pids/:id` | Own values for live data |
| `GET` | `/api/integrations/state` | State of the garage for other systems, with an access key as `Authorization: Bearer …` |
| `GET`, `POST`, `DELETE` | `/api/access-keys`, `/api/access-keys/:id` | Access keys for that |
| `GET`, `POST`, `DELETE` | `/api/webhooks`, `/api/webhooks/:id` | Addresses that are told about events (test with `POST /api/webhooks/:id/test`) |
| `GET` | `/api/shopping-list` | Planned parts of open projects and ordered parts, across all vehicles |
| `GET`, `POST` | `/api/stock` | Consumables in the garage |
| `PATCH`, `DELETE` | `/api/stock/:id` | Update or delete a consumable |
| `POST` | `/api/stock/:id/move` | Put something in or take it out (`changeMilli`, negative to take out) |
| `PATCH`, `DELETE` | `/api/parts/:id` | Update or delete a part |
| `GET` | `/api/vehicles/:id/parts` | All parts of a vehicle across its projects |
| `GET`, `POST` | `/api/vehicles/:id/hotspots` | List or create markers on the 3D model |
| `PATCH`, `DELETE` | `/api/hotspots/:id` | Update or delete a marker |
| `GET`, `POST` | `/api/vehicles/:id/versions` | List versions or save the current state |
| `GET` | `/api/versions/:id` | A version with its full snapshot |
| `GET` | `/api/vehicles/:id/compare?from=&to=` | Diff two versions (`to` defaults to `current`) |
| `GET` | `/api/vehicles/:id/changes?limit=` | Change log, newest first |
| `GET` | `/api/vehicles/:id/timeline` | Purchase, services, installed parts and measurements with their odometer readings, oldest first, and the kilometres per month |
| `GET` | `/api/service?limit=` | Latest service entries of all vehicles |
| `GET`, `POST` | `/api/vehicles/:id/service` | Service book of a vehicle, add an entry; with `reminderId` it completes that reminder |
| `PATCH`, `DELETE` | `/api/service/:id` | Update or delete a service entry |
| `GET` | `/api/reminders` | All reminders with due status, most urgent first |
| `GET`, `POST` | `/api/vehicles/:id/reminders` | Reminders of a vehicle, add one |
| `PATCH`, `DELETE` | `/api/reminders/:id` | Update or delete a reminder |
| `GET` | `/api/costs`, `/api/vehicles/:id/costs` | Service, part, fixed and fuel costs by year and by month for the last twelve months; for all vehicles also what each of them cost in these months, per vehicle also the running costs per kilometre |
| `GET`, `POST` | `/api/vehicles/:id/fault-scans` | Fault memory read-outs and clears of a vehicle, add one |
| `DELETE` | `/api/fault-scans/:id` | Delete a stored read-out |
| `GET`, `POST` | `/api/vehicles/:id/wishlist` | Wish list with totals against the vehicle's wish list budget, add an item |
| `PATCH`, `DELETE` | `/api/wishlist/:id` | Update or delete a wish |
| `POST` | `/api/wishlist/:id/move` | Turn a wish into a planned part of a project of the same vehicle |
| `GET` | `/api/vehicles/:id/value` | Invested sum (purchase, parts, service), how it grew day by day, and value estimates with the sum invested by each date |
| `POST` | `/api/vehicles/:id/value-estimates` | Add a value estimate |
| `DELETE` | `/api/value-estimates/:id` | Delete a value estimate |
| `GET`, `POST`, `DELETE` | `/api/calendar` | Address of the calendar feed; create it or replace it with a new one, turn it off |
| `GET` | `/api/calendar/:token/virage.ics` | Calendar feed (iCalendar) with all due dates; no login, the address is the secret |
| `GET` | `/api/push` | Public key for push subscriptions and the devices that get notifications |
| `POST` | `/api/push/devices` | Register a browser for notifications |
| `DELETE` | `/api/push/devices/:id` | Remove a device; `POST …/:id/test` sends a test |
| `GET` | `/api/backup` | Full backup as ZIP: database copy and all uploads |
| `GET` | `/api/backup/status` | Time of the newest automatic backup, how many there are and whether they fail, for the backup folder and the second one |
| `GET`, `POST` | `/api/vehicles/:id/fixed-costs` | Regular payments such as insurance and tax |
| `PATCH`, `DELETE` | `/api/fixed-costs/:id` | Update or delete a regular payment |
| `GET`, `POST` | `/api/vehicles/:id/fuel` | Fuel log with consumption stats, add a fill |
| `PATCH`, `DELETE` | `/api/fuel/:id` | Update or delete a fill |
| `GET`, `POST` | `/api/vehicles/:id/coding-scans` | VCDS Auto-Scans of a vehicle, import one (multipart, `?versionId=`) |
| `PATCH`, `DELETE` | `/api/coding-scans/:id` | Link a scan to a version, delete it |
| `GET` | `/api/coding-scans/:id/file` | Download the original file |
| `GET`, `POST` | `/api/vehicles/:id/logs` | Measuring logs of a vehicle, import a VCDS CSV (multipart, `?title=&versionId=`) |
| `GET`, `PATCH`, `DELETE` | `/api/logs/:id` | A log with all series, update title/notes/version, delete |
| `POST` | `/api/vehicles/:id/logs/recorded` | Save a live recording (JSON); stored as VCDS-style CSV |
| `GET` | `/api/vehicles/:id/performance` | Acceleration runs (0–100, 80–120, 100–200 km/h, quarter mile) of every log of a vehicle |
| `GET` | `/api/logs/:id/file` | Download the original CSV |

Uploads accept JPEG, PNG, WebP, HEIC, PDF and binary glTF (`.glb`) up to 25 MB, recognised by their content. The first photo becomes the cover automatically. `GET /api/files/:id?w=480|960|1600` delivers a photo as a smaller WebP without its metadata; these versions are made on demand and kept in `DATA_DIR/cache`, which can be deleted at any time and is not part of backups. HEIC cannot be converted and is delivered as it is; iPhones convert their photos to JPEG when they are uploaded in the app.

### Versioning

Every create, update and delete of a vehicle, project or part is written to an append-only change log with the changed fields (before and after). A *version* is a frozen snapshot of the vehicle's spec and its installed parts. Versions are saved manually or automatically when a project is marked as done; any two versions (or a version and the current state) can be compared. Money is stored as integer euro cents.

### Measuring logs

VCDS has no API, so measuring values come in as the CSV files VCDS writes when logging (classic measuring blocks with one `TIME STAMP` per group, and advanced measuring values with `TIME`/`STAMP` and an optional marker column). Files re-saved by a German spreadsheet (`;` and decimal comma) work too. The original file is kept; channels, statistics and series are stored for the charts. A log can be linked to a build version, and two logs can be overlaid to compare before and after a modification. Logs with a speed channel (km/h) are scanned for uninterrupted accelerations from 0 to 100, 80 to 120 and 100 to 200 km/h and over a quarter mile (the area below the speed curve); standing starts count from 1 km/h, crossings are interpolated between samples, and runs from logs sampled slower than every 0.5 s are flagged as rough. The data tab shows the best time per build version.

### Live OBD

An Auto-Scan (text file, English or German) shows how the control units are coded. The app keeps part number, software and coding of every unit and its subsystems and lists what is different from the scan before or from any other one, long codings by byte and bit as VCDS counts them. A scan can be linked to a build version. Fault codes of a scan are not evaluated.

The live page talks to ELM327-compatible Bluetooth LE adapters directly from the browser via Web Bluetooth (Chrome or Edge on desktop and Android; not Safari, Firefox or iOS). It reads standard OBD-II mode 01 values (rpm, speed, temperatures, manifold pressure, load, throttle, MAF, ignition timing, voltage), shows them as gauges and 60-second charts, and can record to a vehicle. Recordings are stored in the same CSV layout as VCDS logs, so they can be downloaded, re-imported and compared like any other log. A built-in simulator works without a car. Adapters locked to their vendor app (for example Carly) cannot be used.

With an adapter connected, the live page also reads the engine control unit's fault memory (modes 01 PID 01, 03 and 07: check engine light, stored and pending codes) and can clear it (mode 04) after a confirmation. Codes come with a German description for common generic codes, the code group otherwise; manufacturer-specific codes (P1xxx, U1xxx …) need VCDS for details. Only the engine control unit is reached over standard OBD, other modules are not. Every read-out and clear is saved to the selected vehicle and listed on its data tab.

A read-out also contains what the control unit knows besides the codes, as far as it answers: which self tests have run since the last clear (readiness, mode 01 PID 01), the values at the moment the first code was stored (freeze frame, mode 02) and the measured results and limits of the self tests (mode 06, only on CAN). Mode 06 replies of several frames are dropped if two control units answer at once, because their frames cannot be told apart.

### Garage

The garage shows all vehicles side by side and to one scale, each as a side view of its body type in its own paint. Body type and length are part of the master data (the length is field 18 of the German registration certificate). As long as they are missing, the body follows from the name of the model, and the length is the one of a typical car with that body. The drawings are general shapes, not the exact model; a picture of the real car from the side (*2D-Ansicht hochladen* in the menu of the vehicle page) takes their place.

Vehicles are recognised by their license plate, also in lists across all of them. The seal on the plate has the colour of the year in which the next general inspection is due, as on the road; without a reminder for the inspection it stays empty.

Below the cars stand what is due in the next 90 days (30 on phones), what was spent, and the open projects.

### Odometer line

On its page, a car stands on its own odometer. Below the ground hangs what has happened: services, installed parts and measurements at their mileage, the deeper the more expensive. In front of the car a road leads to what is due. Entries close to each other become one point, and pressing a point leads to the pages of its entries. On phones, the line goes on as two lists, *Voraus* and *Bisher*.

Entries without a mileage get the one the odometer must have shown on their day, between the readings before and after it; such mileages are marked with *etwa*. Readings come from services, fuel stops, installed parts, scans and the master data. One that does not fit to the others is left out, because an odometer never goes back. As long as mileages are missing, the line follows the dates.

### 3D view

Each vehicle page opens an orbitable 3D view with a stylised default car in the colour of the vehicle (three.js with React Three Fiber). It weighs as much as the rest of the app and is only loaded once it is opened. A binary glTF (`.glb`) of the real car can be uploaded instead; it is scaled to about 4.3 m and placed on the ground automatically, whatever its units. Markers (hotspots) are placed by clicking the model and can be linked to a part, so modifications are visible where they sit on the car. The decoder for Draco-compressed models is part of the app.

### Maintenance

Reminders are due by time interval, mileage interval or a fixed date (e.g. the HU sticker). Whichever comes first decides the status: overdue, due soon (within 30 days or 1,000 km) or on track. For a due mileage the app also names the month in which it is likely to be reached, at the pace of the twelve months before the last odometer reading; that is a forecast and does not change the status. *Erledigt* next to a reminder opens a service entry for it. Recording a service entry any other way resets the reminders of the same type, except for *Reparatur* and *Sonstiges*. Both raise the vehicle's mileage if the entry's mileage is higher. The reminder presets are typical VW group intervals and meant as editable suggestions.

### Document expiry

Documents (insurance, HU report, permits) can carry a *valid until* date. It uses the same due logic as reminders: due soon within 30 days, overdue after the date. They are listed under *Fällig* in the garage and on the maintenance tab of their vehicle.

### Notifications and calendar

On the *Benachrichtigungen* page (from the settings, or the bell in the garage) a browser can be registered for Web Push. The server checks reminders and documents once an hour and tells each device 30 days (or 1,000 km) and one week before something is due and once it is overdue, between 9 am and 9 pm server time. Needs:

- https (or localhost), because browsers only run service workers there.
- On iPhones the app has to be on the Home Screen.
- Outgoing internet access for the server and the device: messages travel through the push service of the browser (Apple, Google, Mozilla or Microsoft). They are encrypted for the device; the service sees when a message is sent and how long it is, not what it says.

The calendar is a subscription for calendar apps with an all-day event for everything that is due on a date. Calendar apps cannot log in, so its address contains a secret; it can be replaced or turned off at any time. The app that subscribes has to reach the server, which services such as Google Calendar cannot do in a private network.

### Fixed costs and vehicle tax

Insurance, tax, parking and other regular payments are entered with an amount, a payment interval and the day of the first payment. They count in the year in which they were due. The costs per kilometre add up service and fixed costs between the first and the last odometer reading and the fuel of the fuel log, without parts and loss of value.

With fuel, displacement, CO₂ value and first registration the app calculates the German vehicle tax for cars first registered from 1 July 2009 on (§ 9 KraftStG: 2.00 € for petrol or 9.50 € for diesel per 100 cm³ or part of it, plus CO₂ above 120, 110 or 95 g/km, in bands from 2021 on) and knows the ten-year exemption of electric cars (§ 3d). Older cars are taxed by emission class: enter the amount of the tax notice. The result is a suggestion, the tax notice decides.

### Shopping list and stock

*Einkauf & Lager*, reached from the projects, lists the planned parts of all open projects with their price, the parts on order and the consumables below their minimum. Consumables such as oil and filters belong to one vehicle or to all of them. Amounts are stored in thousandths of a litre, kilogram, metre or piece.

### Fuel log

Consumption uses the full-tank method: the fuel added after one full fill up to and including the next full fill was burned over the distance between them, so partial fills count towards the next full fill. Fills are ordered by odometer. Cost per kilometre leaves out the first fill, because that fuel was driven before the log started. Volumes are stored in millilitres.

### Reading receipts

With a key for the [Claude API](https://platform.claude.com/docs) the forms for fuel stops and service entries offer *Beleg fotografieren*. It fills in what the receipt says; saving stays up to you, and the form names what could not be read. Without a key the button is not there.

Only the photo itself leaves the server: made smaller, without metadata and without anything about the garage. Virage keeps neither the photo nor the answer. Anthropic charges every photo to the account of the key; a spending limit can be set there.

Put both into `.env` next to `docker-compose.yml` and run `docker compose up -d`:

```bash
ANTHROPIC_API_KEY=…
ANTHROPIC_MODEL=…
```

The [model overview](https://platform.claude.com/docs/en/about-claude/models/overview) lists ids and prices. The model has to support images and structured outputs.

### Without a connection

Fills, service entries and odometer readings can be entered while the server is out of reach. They wait on the device (`apps/web/src/lib/outbox.ts`), show up above every page and are sent when the app is open and the server answers again. iPhones do not send anything while the app is closed. Every entry has its id from the start, so an entry whose answer got lost is not stored twice. An entry the server refuses stays with the reason until it is discarded.

The app also keeps a copy of the data last seen (`apps/web/src/lib/snapshot.ts`), without log recordings, photos and logins, and shows it with its date. Logging out removes the copy, an update of the app starts a new one. Everything else can only be changed with a connection.

### Value tracking

The invested sum is the purchase price plus ordered and installed parts (price × quantity) plus service costs. Fuel is left out as a running cost. Each value estimate the owner enters (for example from mobile.de or an appraisal) is compared with what had been invested by its date: parts count from their install date, else from when they were added.

## Live dashboards

The page *Live-Daten* reads values over a Bluetooth OBD adapter (ELM327 compatible) or from the built-in simulator. The browser talks to the adapter, so it needs Web Bluetooth: Chrome or Edge on Android and computers, not Safari on an iPhone.

- *Dashboards* arrange up to six values as dials, bars or numbers, each with an optional warning limit.
- *Vollbild* shows only the gauges on black and keeps the screen on. *Spiegeln* mirrors them, so that a phone on the dashboard is readable as a reflection in the windscreen.
- *Eigene Messwerte* ask a control unit for values that OBD-II does not define: a request of the services 01, 21 or 22 (`22F40C`), the control unit (`7E0` to `7E7`), and a formula with the answer bytes `A` to `D`, for example `(A*256+B)/10` or `signed(A)*256+B`. Other services are refused, so nothing is written to the car. The answer has to fit into one CAN frame.

## Home Assistant and webhooks

*Anbindungen* (in the settings and below the notifications) creates access keys. A key reads `/api/integrations/state` and nothing else: mileage, consumption, costs of the year, due dates, the size of the shopping list. Plates and VINs are left out. Sensors in the `configuration.yaml` of Home Assistant:

```yaml
rest:
  - resource: https://virage.example.ts.net/api/integrations/state
    scan_interval: 900
    headers:
      Authorization: !secret virage_authorization # "Bearer virage_…"
    sensor:
      - name: Golf mileage
        unique_id: virage_golf_mileage
        value_template: "{{ value_json.vehicles[0].mileageKm }}"
        unit_of_measurement: km
        device_class: distance
        state_class: total_increasing
      - name: Golf next service
        unique_id: virage_golf_next_service
        value_template: "{{ value_json.vehicles[0].next.title if value_json.vehicles[0].next else 'none' }}"
      - name: Garage overdue
        unique_id: virage_overdue
        value_template: "{{ value_json.overdue }}"
```

Vehicles are in the order in which they were added; `selectattr('id', 'eq', '…')` picks one by its id.

A webhook gets events as JSON by `POST`, for example at a webhook trigger of Home Assistant (`http://homeassistant.local:8123/api/webhook/<id>`):

- `change`: every entry of the change log, with `vehicle`, `entity`, `action`, `label` and `diff` (`{ "mileageKm": [98000, 98400] }`).
- `due`: what became due soon or overdue, with `items` and a ready-made `message`, between 9 and 21 o'clock.

The app shows whether the last message arrived. Failed ones are not repeated, except for `due` when nobody at all could be reached. Redirects are not followed.

## Web app internals

- Pages are lazy routes (`apps/web/src/app/routes.tsx`), so the start loads only the open page; the others follow in the background. A page that crashes shows an error while the navigation stays usable.
- After an update of the server, a page that is still open reloads itself once when it needs a file of the old build.
- Data is read with TanStack Query through `apps/web/src/lib/queries.ts`. Every successful change marks all data as outdated, so components need no callbacks to refresh each other. Coming back to the app reloads what is on screen.

## Database

SQLite via Drizzle ORM. Migrations live in `apps/server/drizzle` and are applied on startup. After changing `apps/server/src/db/schema.ts`, run `npm run db:generate --workspace @virage/server` and commit the generated SQL.

## Self-hosting with Docker

CI publishes an image of every tested state of `main` as `ghcr.io/rxf-sys/virage:latest` (also tagged with the version and the commit). Start it, and later update it, with:

```bash
docker compose pull
docker compose up -d
```

`docker compose up -d --build` builds from the working copy instead. The app is then available on port 3000. The SQLite database and uploaded files live in `./data` (mounted to `/data` in the container), so back up that folder (see below).

### HTTPS and login

Without further settings there is no login: everyone who reaches port 3000 can use the app. Set `APP_ORIGIN` to the https address of the app to turn on the passkey login. Passkeys belong to that host name, so choose one that stays. HTTPS is also what browsers require for live OBD over Bluetooth.

With [Tailscale](https://tailscale.com/kb/1312/serve) on the host, which provides the name and the certificate:

1. Turn on MagicDNS and HTTPS certificates in the Tailscale admin console.
2. Make the app available in your tailnet:

   ```bash
   tailscale serve --bg 3000
   ```

3. Put the address it prints into `.env` next to `docker-compose.yml`, for example `APP_ORIGIN=https://virage.example.ts.net`, and run `docker compose up -d`.
4. Create a login code, open the address and enter it. It is valid once within 15 minutes:

   ```bash
   docker exec virage node apps/server/dist/cli/login-code.js
   ```

5. Set up a passkey on the *Zugang* page, then a second one on another device.

The same command gets you back in when no passkey is left, after a change of the host name or after restoring a backup from before the login. Sessions last 30 days from the last use; removing a passkey ends the sessions it opened. To go back to no login, empty `APP_ORIGIN`.

With the login on, pages opened at any other address are redirected to `APP_ORIGIN` and API calls there are refused. Without it the app answers at IP addresses, plain machine names and private domains (`.local`, `.lan`, `.internal`, `.home.arpa`, `.fritz.box`, `.ts.net`); add others to `ALLOWED_HOSTS`. Changes sent from other websites are always refused.

### Backup and restore

*Backup herunterladen* on the garage page (or `GET /api/backup`) downloads a ZIP with a consistent copy of the database (`virage.db`), every upload (`uploads/…`) and a `backup.json` with the date. It is streamed, so its size is not limited by memory.

The server also writes the same archive once a day to `DATA_DIR/backups` (`virage-auto-….zip`), at the first hourly check after 3 am server time or right after the start when one was missed, and keeps the newest seven. Each one is a full copy of all uploads, so plan disk space for that or lower `BACKUP_KEEP`. When the disk is too full the backup is skipped.

These backups are on the same disk as the data. Set `BACKUP_COPY_DIR` to a folder on a second disk or a network drive to get every daily backup there as well; it keeps the same number. The folder has to exist and be writable for the user `node` (uid 1000) of the container. Virage does not create it, because a missing folder means that the drive is not there, and catches up once it is back. With Docker, a `docker-compose.override.yml` next to `docker-compose.yml` adds it:

```yaml
services:
  virage:
    environment:
      BACKUP_COPY_DIR: /mnt/nas/virage
    volumes:
      # The folder above the mount point, with `rslave`, so that a drive that is mounted later shows up without a restart.
      - /mnt:/mnt:rslave
```

The sidebar and *Einstellungen* show when the last backup was made and how many there are. When a backup or its copy fails, the garage page says why, and every device with notifications hears about it once and then every week until it works again. The server log has the details.

Before a new version migrates the database, the server saves a copy of it as `virage-before-migration-….db` in the same folder and keeps the newest five.

To restore, stop the server and run the restore command with a backup from the data folder:

```bash
docker compose stop
docker compose run --rm virage node apps/server/dist/cli/restore.js /data/backups/<backup>.zip
docker compose start
```

It checks the whole archive before it changes anything and moves the replaced data to `DATA_DIR/before-restore-…`, which can be deleted once everything works. Backups made by older versions work too and are migrated on the next start.

### Vehicle dossier

*Fahrzeugakte* on a vehicle opens a print layout with master data, purchase and value, installed parts, versions, service history, consumption, documents and the last fault memory read-out. *Drucken oder als PDF sichern* opens the browser's print dialog, where it can be saved as PDF.

*Datei erstellen* writes the same record with the chosen photos into a single HTML file, to send to a buyer for example. It opens in every browser, contains no scripts and loads nothing from the server or the internet. Plate and VIN can be hidden; they then disappear from notes and file names as well, but not from photos. Photos are made smaller and lose their metadata, such as where they were taken. The purchase price and the estimate are part of the record.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port the server listens on |
| `HOST` | `0.0.0.0` | Interface the server binds to |
| `DATA_DIR` | `./data` (`/data` in Docker) | Database and uploads |
| `APP_ORIGIN` | – | Address the app is opened with, e.g. `https://virage.example.ts.net`; turns on the passkey login |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | – | Turn on reading receipts, see [Reading receipts](#reading-receipts) |
| `ALLOWED_HOSTS` | – | Comma-separated host names to accept while the login is off |
| `TZ` | `Europe/Berlin` in `docker-compose.yml` | Time zone for the start of a day (due dates, costs) and the daily backup |
| `BACKUP_DIR` | `DATA_DIR/backups` | Daily backups and database copies made before migrations |
| `BACKUP_KEEP` | `7` | Number of daily backups to keep, `0` turns them off |
| `BACKUP_COPY_DIR` | – | Second folder that gets every daily backup, see [Backup and restore](#backup-and-restore) |
| `WEB_DIST` | `apps/web/dist` | Built web app to serve |

## Brand

The mark (*Apex*) is a straight approach and a curved racing line meeting in a V, with the apex as a sage dot. Sources live in [`docs/brand`](docs/brand): the mark and the horizontal logo for dark and light backgrounds (the wordmark is Manrope Bold (700), converted to outlines), the app icon and a maskable variant. The PNG icons, `favicon.ico` and the web manifest in `apps/web/public` are rendered from these SVGs.

| Colour | Hex | Use |
|---|---|---|
| Deep navy | `#0D1B2A` | Background, icon tile |
| Sand | `#D4C4A8` | Mark on dark, accents |
| Sage | `#778D7A` | Apex dot, success |
| Steel | `#415A77` | Mark on light, surfaces |
| Cream | `#F4F1DE` | Text on dark |

The interface uses the colours of the logo: a navy navigation, a sand header and sand for the ground a car stands on, and white pages where hairlines separate the rows instead of boxes. The dark appearance has steps of its own. A state is red, orange or green and always comes with a symbol and a word. Parts, service, fuel and fixed costs keep their four colours wherever costs are shown. The appearance follows the system by default and can be switched in the sidebar.

The font is Sofia Sans, one file for all weights that the app brings along (`apps/web/src/assets/fonts`, SIL Open Font License); letters outside of western European languages are in a second file that only loads when a page needs it.

In narrow windows and on phones a tab bar at the bottom replaces the sidebar, and the appearance is on the settings page. `useCompactLayout` decides which of the two shells is shown. `PageHeader` renders the title, the areas of a page, the way back and the actions for both; it stays in view while the page moves.

Sizes, distances, radii, colours and durations are tokens in `apps/web/src/styles/tokens.css`; Stylelint (part of `npm run lint`) rejects raw values elsewhere, and `tokens.test.ts` checks the contrast of every text colour in both appearances. Lists, tables and segmented controls each have one component (`List`, `Table`, `SegmentedControl`) with its styles in `apps/web/src/styles/patterns.css`. Animations are CSS only.

Forms open in a `Sheet`, further actions sit in an `ActionMenu` (a menu on large screens, an action sheet on phones), and whatever deletes something asks first with a `ConfirmDialog`. All three build on [React Aria Components](https://react-spectrum.adobe.com/react-aria/) for focus, keyboard and screen readers; their styles are in `apps/web/src/styles/overlays.css`. The library adds two small styles to the page, which the Content Security Policy allows by hash (`apps/server/src/security.ts`); `e2e/overlays.spec.ts` fails if an update changes them.

The charts of costs, consumption and value are plain SVG (`apps/web/src/components/charts`). They are operated by mouse, finger and keyboard, and each of them can be shown as a table instead. Recordings are drawn with [uPlot](https://github.com/leeoniya/uPlot) (`apps/web/src/components/logs`). All plots of a page share one time axis: the crosshair shows the values of the same moment in each of them, and dragging, pinching or `+`/`-` zooms them together. A channel keeps its colour while others are switched on and off; the six colours stay apart for every kind of colour vision, and a recording to compare with is gray. The usual English value names of VCDS are shown in German (`apps/web/src/lib/channelNames.ts`), names that are not known stay as they are.

`⌘K` or `Ctrl+K` opens a search over vehicles and their tabs, projects, pages and actions; on phones it is in the "…" menu of the garage. The app can be installed (*Add to Home Screen* on iPhones, *Install* in Chrome and Edge). A service worker (`apps/web/src/sw.ts`, only over https or on localhost) keeps the app itself, so it opens without a connection. Changing pages uses the View Transitions API (`apps/web/src/app/createAppRouter.ts`), so nothing waits for an animation, and browsers without it simply switch.

## Roadmap

1. Scaffold: web app, server, Docker, CI
2. Garage and vehicles: master data, photos, documents
3. Projects, parts and versioning with diffs
4. Maintenance, reminders and costs
5. VCDS CSV import with charts
6. Live OBD via Web Bluetooth (ELM327)
7. 3D vehicle view
8. Logo, app icon and favicon
9. macOS-style redesign with light and dark appearance
10. Fuel log and consumption
11. Documents with expiry dates and reminders
12. Read and clear OBD fault codes
13. Performance runs (0–100, 100–200 km/h)
14. Parts wish list with budget
15. Value tracking
16. Export and backup
