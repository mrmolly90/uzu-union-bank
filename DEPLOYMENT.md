# =============================================================================
# UZU UNION BANK — Production Deployment Guide
# =============================================================================
# This file documents how to deploy the application to production.
# =============================================================================

## Prerequisites

- Node.js 18+ installed
- npm or yarn
- A hosting provider (Vercel, Railway, Render, Fly.io, or any Node.js host)

## Quick Deploy (Vercel — Recommended)

### One-Click Deploy

1. Push code to GitHub: `https://github.com/mrmolly90/uzu-union-bank`
2. Go to [https://vercel.com/import](https://vercel.com/import)
3. Select the `mrmolly90/uzu-union-bank` repository
4. Vercel auto-detects Next.js — no configuration needed
5. Create a separate remote Turso database for each Vercel environment and set these **Environment Variables** in Vercel Dashboard → Project Settings → Environment Variables:

| Variable | Value | Secret |
|----------|-------|--------|
| `TURSO_DATABASE_URL` | Remote `libsql://...` database URL | ✅ Yes |
| `TURSO_AUTH_TOKEN` | Turso authentication token | ✅ Yes |
| `JWT_SECRET` | A unique, cryptographically random secret | ✅ Yes |
| `NEXT_PUBLIC_APP_URL` | `https://uzu-union-bank.vercel.app` | No |
| `NEXT_PUBLIC_WS_URL` | `https://uzu-union-bank.vercel.app` | No |

6. Configure each Vercel environment with its own Turso database credentials and JWT secret. Initialize each empty Turso database with `npm run db:setup:turso` from a secure local terminal, then deploy. The Vercel build only generates Prisma Client and builds Next.js; it does not connect to or modify a database. Give Preview its own database and credentials rather than reusing Production data. After deployment, verify `/api/health` reports `connected: true` before directing users to the app.

### Local Turso environment

The repository root `.env` may contain a Firebase service-account JSON file; it is not database configuration and must not be overwritten or committed. Local Turso settings belong in `.env.turso`:

```powershell
Copy-Item .env.turso.example .env.turso
# Edit .env.turso locally with the Turso URL, auth token, and a strong JWT secret.
npm run db:setup:turso
npm run dev
```

`.env.turso` is Git-ignored. The development, Turso connection check, schema setup, and SQLite migration commands load it explicitly. Run `npm run db:setup:turso` to create or safely extend the schema, then `npm run db:check:turso` to verify connectivity and the wire-request detail columns. Keep distinct Turso credentials for Preview and Production; do not point local tools at Production unless the operation is explicitly intended.

### Database Setup

**Vercel requires remote Turso/libSQL.** The application uses Prisma's SQLite-compatible schema and libSQL adapter; a PostgreSQL `DATABASE_URL` is not used by the production client.

Do not use Vercel's ephemeral filesystem or Vercel Blob as a database. Replacing whole database-file snapshots is unsafe for concurrent serverless writes. The app reads and writes directly to the configured Turso database; it does not automatically restore from or upload database snapshots to Blob. The schema setup step creates tables for an empty database and makes only additive schema updates to an existing one; it does not import, replace, or clear existing records. The application fails closed on Vercel if `TURSO_DATABASE_URL` is missing or points to a local file.

#### Manually migrating an existing SQLite backup

The migration script refuses to run if the source snapshot is invalid/empty or if any destination table already has records. It copies all application tables and verifies the row counts after import. For older SQLite snapshots that predate the `CryptoDeposit` table, it imports that table as empty.

1. Pause application writes and take a recoverable backup of the latest SQLite database snapshot. Store it outside the repository.
2. Put the destination Turso URL and token in `.env.turso`, then initialize the empty database schema:
   ```powershell
   npm run db:setup:turso
   ```
3. Point `SOURCE_DATABASE_URL` at the backed-up SQLite file and run the migration with the same Turso variables:
   ```powershell
   # Set SOURCE_DATABASE_URL in .env.turso to file:C:/secure-backup/uzu_bank.db
   npm run db:migrate:turso
   ```
4. Confirm the migration's row-count verification succeeds, configure the same Turso URL/token in the Vercel environment, then deploy and verify `/api/health` reports `provider: "turso"` and `connected: true`.
5. Keep writes paused until the production deployment is verified. Retain the source backup until post-deployment reconciliation is complete.

Do not run the migration against a populated Turso database. If an import is interrupted, preserve the source backup and use a newly provisioned empty destination rather than clearing a database that may contain production data.

### CLI Deploy (Alternative)

```bash
npm i -g vercel
vercel login
vercel --prod
```

## Database Setup

The default local development command (`npm run dev`) loads remote Turso settings
from `.env.turso`. To use local SQLite instead, configure `DATABASE_URL` in a
local ignored env file and run `npm run dev:local`. Vercel requires a remote
Turso/libSQL database; PostgreSQL URLs are not compatible with the current
Prisma schema/adapter.

## Environment Variables

For local SQLite development, copy `.env.example` to a suitable local env file. For local Turso development, use `.env.turso.example` as described above. Do not replace a Firebase service-account JSON file stored at `.env`.

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | Local SQLite development URL | Local only |
| `TURSO_DATABASE_URL` | Remote Turso URL used in Vercel | Yes in Vercel |
| `TURSO_AUTH_TOKEN` | Remote Turso authentication token | Yes in Vercel |
| `JWT_SECRET` | Secret for signing JWT tokens | Yes |
| `NEXT_PUBLIC_APP_URL` | Public URL of your app | Yes |
| `NEXT_PUBLIC_WS_URL` | WebSocket server URL | Optional |
| `NEXT_PUBLIC_SMARTSUPP_KEY` | SmartSupp chat widget key | Optional |

## Build for Production

```bash
# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Build the application
npm run build

# Start the production server
npm start
```

## Deployment Platforms

### Vercel (easiest)
```bash
vercel --prod
```

Initialize the remote schema with `npm run db:setup:turso` before deploying;
do not run the local SQLite `db:push` script against production. Vercel builds
do not run schema setup, so a failed database connection cannot modify the
production schema or masquerade as a successful deployment.

### Docker
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

### Manual (any Node.js host)
```bash
npm run build
npm start
```

## Post-Deployment Checklist

- [ ] Environment variables set correctly
- [ ] Database migrations applied
- [ ] JWT secret changed from default
- [ ] SSL/HTTPS enabled
- [ ] Domain DNS configured
- [ ] WebSocket server running (if applicable)
- [ ] Admin account created via seed script