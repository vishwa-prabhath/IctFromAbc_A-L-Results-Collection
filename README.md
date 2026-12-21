# ictfromabc — A/L Results Collection & Verification Portal

Full-stack web application for collecting, verifying, and ranking G.C.E. A/L ICT student results across ~35 operators and an admin team.

Runs on **Vercel Serverless + Supabase (PostgreSQL)** in production, or locally with Node.js built-in SQLite (`node server.mjs`).

## Features

- **Access Code Sign-In** — Operators sign in with unique access codes (`ABC-1001`–`ABC-1035` seeded by default). Admins manage, pause, add, or regenerate codes anytime.
- **Server-Side Column Visibility Controls** — Admins toggle any of the 22 student columns ON/OFF. Hidden columns are stripped on the server before data reaches operator browsers.
- **Fast Result Entry Drawer** — Stream pills (`Maths`, `Commerce`, `Arts`, `ET`, `BST`) with auto-filled subjects, live duplicate `Exam Index` check, ICT grade pills, ranks, Z-Score, live `TOP RANK` badge, and `Save & Next` (`Ctrl/Cmd + Enter`).
- **Admin Dashboard (5 Tabs)** — Overview & QA (stream summary + duplicate/incomplete alerts), Batch Management (100 students per batch, auto-assign), Column Visibility (with live preview), TOP RANK Leaderboard, and Operators & Threshold Settings.
- **CSV Import & Exports** — Import your private `master_combined.csv` securely via **Admin → Batches → Import Master CSV** (so student data is never committed to GitHub), and export Master, TOP RANK, Stream, or Operator Codes CSVs.

## Deploying on Vercel + Supabase

1. Connect this GitHub repo in **Vercel**.
2. In **Vercel → Project Settings → Environment Variables**, add:
   - `DATABASE_URL` = Your Supabase **Transaction Pooler** connection string (from Supabase Dashboard → **Connect → Transaction Pooler**, port `6543`)
   - `ADMIN_CODE` = Choose a strong secret admin login code (default: `ADMIN-2025`)
3. Redeploy on Vercel.
4. Open your Vercel URL, sign in as **Admin**, go to **Batches → Import Master CSV**, and upload `master_combined.csv`.

## Local Development

```bash
node server.mjs
```

Open `http://localhost:3456`.
