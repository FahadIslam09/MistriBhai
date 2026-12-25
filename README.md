# MistriBhai (মিস্ত্রিভাই)

A verified electrician service platform for Bangladesh. Customers describe an electrical problem, share their location, approve a clear price quote before work starts, and verify arrival/completion with 4-digit codes.

## Project Structure

- `packages/shared` — Shared TypeScript types, Zod validators, Bangla formatting helpers, and job state rules
- `apps/api` — Node.js + Express + PostgreSQL + Better Auth + Socket.IO API server
- `apps/web` — React + Vite + Tailwind CSS mobile-first Bangla website

## Prerequisites (Windows)

- **Node.js 22+** and **pnpm 12+**
- **PostgreSQL 16** (either via **Docker Desktop** with `docker compose`, or local **PostgreSQL 16** installed on Windows)

## Quick Start on Windows (PowerShell)

### 1. Install dependencies

```powershell
pnpm install
```

### 2. Create `.env`

Copy `.env.example` to `.env` and set a strong `BETTER_AUTH_SECRET`:

```powershell
Copy-Item .env.example .env
```

### 3. Start PostgreSQL

Choose **either** Option A (Docker) or Option B (local PostgreSQL 16 binaries):

**Option A — Docker Desktop (includes PostGIS):**

```powershell
docker compose up -d
```

Update `DATABASE_URL` and `TEST_DATABASE_URL` in `.env` to match `docker-compose.yml` (port `5432`, user `mistribhai`, password `mistribhai_dev`). Create the test database once:

```powershell
docker exec mistribhai-postgres createdb -U mistribhai mistribhai_test
```

**Option B — Project-local PostgreSQL 16 (no Docker required):**

If PostgreSQL 16 is installed in `C:\Program Files\PostgreSQL\16`:

```powershell
pnpm db:local:init
```

This creates and starts a local cluster in `.pgdata/` on `127.0.0.1:5433` with `mistribhai` and `mistribhai_test` databases (matching the default `.env.example`).

To stop or restart later:

```powershell
pnpm db:local:stop
pnpm db:local:start
```

### 4. Run database migrations & load sample data

```powershell
pnpm db:migrate
pnpm db:seed
```

Running `pnpm db:seed` multiple times is safe and will not create duplicate records.

### 5. Start the API and website

```powershell
pnpm dev
```

- Customer website: `http://localhost:5173`
- Demo electrician page: `http://localhost:5173/demo` (**open in a separate browser or a private/incognito window**, because both sessions share cookies in the same browser profile)
- API health check: `http://localhost:4000/api/health`

### 6. Run tests and typecheck

```powershell
pnpm typecheck
pnpm test
pnpm build
```
