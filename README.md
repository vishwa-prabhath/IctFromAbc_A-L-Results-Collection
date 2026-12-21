# ictfromabc — A/L Results Collection & Verification Portal

Zero-dependency full-stack web application for collecting, verifying, and ranking G.C.E. A/L ICT student results across ~35 operators and an admin team.

Built with Node.js built-in modules (`node:http`, `node:sqlite`, `node:crypto`) and vanilla HTML/CSS/ES-module JS — no `npm install` required.

## Features

- **Access Code Sign-In** — Operators sign in with unique access codes (`ABC-1001`–`ABC-1035` seeded by default). Admins manage, pause, add, or regenerate codes anytime.
- **Server-Side Column Visibility Controls** — Admins toggle any of the 22 student columns ON/OFF. Hidden columns are stripped on the server before data is sent to operator browsers.
- **Fast Result Entry Drawer** — Stream pills (`Maths`, `Commerce`, `Arts`, `ET`, `BST`) with auto-filled subjects, live duplicate `Exam Index` check, ICT grade pills, ranks, Z-Score, live `TOP RANK` badge, and `Save & Next` (`Ctrl/Cmd + Enter`).
- **Admin Dashboard (5 Tabs)** — Overview & QA (stream summary + duplicate/incomplete alerts), Batch Management (100 students per batch, auto-assign), Column Visibility (with live preview), TOP RANK Leaderboard, and Operators & Threshold Settings.
- **CSV Import & Exports** — Import your private `master_combined.csv` securely via **Admin → Batches → Import Master CSV** (so student data is never committed to GitHub), and export Master, TOP RANK, Stream, or Operator Codes CSVs.

## Local Setup

Requires **Node.js >= 22.13** (uses built-in `node:sqlite`).

```bash
node server.mjs
```

Open `http://localhost:3456`.

### Default Credentials

- **Admin Code:** `ADMIN-2025` (change via `ADMIN_CODE` environment variable before deploying!)
- **Seeded Operator Codes:** `ABC-1001` through `ABC-1035`

### Environment Variables

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `ADMIN_CODE` | `ADMIN-2025` | Administrator sign-in code (set a strong secret in production) |
| `PORT` | `3456` | HTTP port to bind |
| `HOST` | `0.0.0.0` | Host interface |
| `DATA_DIR` | `./data` | Directory where `ictfromabc.db` (SQLite) is stored |
| `MASTER_CSV_PATH` | `../master_combined.csv` | Optional auto-seed CSV path for local runs |

## Deploying to the Cloud

Because this app stores all data, logins, and sessions in a single SQLite file (`$DATA_DIR/ictfromabc.db`), deploy it on any container host with a **persistent disk/volume** mounted at `/data`:

1. **Railway (Recommended — easiest setup)**
   - Create a new project → Deploy from this GitHub repo (`Dockerfile` is auto-detected).
   - Add a **Volume** mounted to `/data`.
   - Set env vars: `ADMIN_CODE=<strong-secret>`, `DATA_DIR=/data`.
   - Open the generated HTTPS URL, sign in as Admin, go to **Batches → Import Master CSV**, and upload `master_combined.csv`.
2. **Render**
   - Create a new **Web Service** (Docker runtime) from this repo.
   - Add a **Persistent Disk** (1 GB) mounted at `/data`.
   - Set `ADMIN_CODE` and `DATA_DIR=/data`.
3. **Fly.io**
   - Run `fly launch`, create a volume (`fly volumes create ict_data --size 1`), mount it to `/data` in `fly.toml`, and set `ADMIN_CODE` via `fly secrets set`.

> **Privacy Note:** Student CSV files and SQLite databases are intentionally excluded via `.gitignore` so personal student information is never exposed on GitHub.
