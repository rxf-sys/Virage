# Virage

Virage is a self-hosted virtual garage for your vehicles: master data, builds and parts, versioned upgrades you can compare, maintenance and documents, and live engine data via OBD.

> Status: early development. Vehicles, photos, documents, build projects with parts and versioning work; maintenance and OBD follow.

## Structure

| Path | What |
|---|---|
| `apps/web` | React + TypeScript web app (Vite). Runs in Chrome so it can talk to Bluetooth OBD adapters via Web Bluetooth. |
| `apps/server` | Fastify API server with SQLite. In production it also serves the built web app. |

## Development

Requires Node.js 22.12+ (24 recommended, see `.nvmrc`).

```bash
npm install
npm run dev        # web on http://localhost:5173, API on http://localhost:3000
npm run check      # lint, typecheck, tests, build
```

The Vite dev server proxies `/api` to the API server.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Server and database status |
| `GET`, `POST` | `/api/vehicles` | List or create vehicles |
| `GET`, `PATCH`, `DELETE` | `/api/vehicles/:id` | Read, update or delete a vehicle (deleting removes its files) |
| `PUT` | `/api/vehicles/:id/cover` | Set or clear the cover photo |
| `GET`, `POST` | `/api/vehicles/:id/files` | List files or upload one (multipart, `?category=` for PDFs) |
| `GET`, `DELETE` | `/api/files/:id` | Download or delete a file |
| `GET` | `/api/projects` | All projects with vehicle and cost totals |
| `GET`, `POST` | `/api/vehicles/:id/projects` | List or create projects of a vehicle |
| `GET`, `PATCH`, `DELETE` | `/api/projects/:id` | Read (with parts), update or delete a project |
| `POST` | `/api/projects/:id/parts` | Add a part |
| `PATCH`, `DELETE` | `/api/parts/:id` | Update or delete a part |
| `GET`, `POST` | `/api/vehicles/:id/versions` | List versions or save the current state |
| `GET` | `/api/versions/:id` | A version with its full snapshot |
| `GET` | `/api/vehicles/:id/compare?from=&to=` | Diff two versions (`to` defaults to `current`) |
| `GET` | `/api/vehicles/:id/changes?limit=` | Change log, newest first |

Uploads accept JPEG, PNG, WebP, HEIC and PDF up to 25 MB. The first photo becomes the cover automatically.

### Versioning

Every create, update and delete of a vehicle, project or part is written to an append-only change log with the changed fields (before and after). A *version* is a frozen snapshot of the vehicle's spec and its installed parts. Versions are saved manually or automatically when a project is marked as done; any two versions (or a version and the current state) can be compared. Money is stored as integer euro cents.

## Database

SQLite via Drizzle ORM. Migrations live in `apps/server/drizzle` and are applied on startup. After changing `apps/server/src/db/schema.ts`, run `npm run db:generate --workspace @virage/server` and commit the generated SQL.

## Self-hosting with Docker

```bash
docker compose up -d --build
```

The app is then available on port 3000. The SQLite database and uploaded files live in `./data` (mounted to `/data` in the container), so back up that folder.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port the server listens on |
| `HOST` | `0.0.0.0` | Interface the server binds to |
| `DATA_DIR` | `./data` (`/data` in Docker) | Database and uploads |
| `WEB_DIST` | `apps/web/dist` | Built web app to serve |

## Roadmap

1. Scaffold: web app, server, Docker, CI
2. Garage and vehicles: master data, photos, documents
3. Projects, parts and versioning with diffs
4. Maintenance, reminders and costs
5. VCDS CSV import with charts
6. Live OBD via Web Bluetooth (ELM327)
7. 3D vehicle view
8. Logo, app icon and favicon
