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

6. Initialize each empty Turso database from a secure terminal with `npm run db:setup:turso`, then deploy. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in that terminal without committing them. The Vercel build only generates Prisma Client and builds Next.js; it does not connect to or modify a database. Give Preview its own database and credentials rather than reusing Production data. After deployment, verify `/api/health` reports `connected: true` before directing users to the app.

### Database Setup

**Vercel requires remote Turso/libSQL.** The application uses Prisma's SQLite-compatible schema and libSQL adapter; a PostgreSQL `DATABASE_URL` is not used by the production client.

Do not use Vercel's ephemeral filesystem or Vercel Blob as a database. Replacing whole database-file snapshots is unsafe for concurrent serverless writes. The app reads and writes directly to the configured Turso database; it does not automatically restore from or upload database snapshots to Blob. The schema setup step creates tables for an empty database and makes only additive schema updates to an existing one; it does not import, replace, or clear existing records. The application fails closed on Vercel if `TURSO_DATABASE_URL` is missing or points to a local file.

#### Manually migrating an existing SQLite backup

The migration script refuses to run if the source snapshot is invalid/empty or if any destination table already has records. It copies all application tables and verifies the row counts after import. For older SQLite snapshots that predate the `CryptoDeposit` table, it imports that table as empty.

1. Pause application writes and take a recoverable backup of the latest SQLite database snapshot. Store it outside the repository.
2. Create an empty Turso database and initialize its schema:
   ```powershell
   $env:TURSO_DATABASE_URL = "libsql://your-database.turso.io"
   $env:TURSO_AUTH_TOKEN = "your-token"
   npm run db:setup:turso
   ```
3. Point `SOURCE_DATABASE_URL` at the backed-up SQLite file and run the migration with the same Turso variables:
   ```powershell
   $env:SOURCE_DATABASE_URL = "file:C:/secure-backup/uzu_bank.db"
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

Local development uses SQLite. Vercel requires a remote Turso/libSQL database;
PostgreSQL URLs are not compatible with the current Prisma schema/adapter.

## Environment Variables

Copy `.env.example` to `.env` and fill in:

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