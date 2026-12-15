# Virage

Virage is a self-hosted virtual garage for your vehicles: master data, builds and parts, versioned upgrades you can compare, maintenance and documents, and live engine data via OBD.

> Status: early development. This repository currently contains the project scaffold (web app, server, Docker, CI).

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
