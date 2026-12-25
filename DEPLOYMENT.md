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

6. Initialize each empty Turso database with `npm run db:setup:turso`, then deploy. The Vercel build runs `prisma generate`, validates/initializes the remote schema with the configured Turso credentials, and then runs `next build`.

### Database Setup

**Vercel requires remote Turso/libSQL.** The application uses Prisma's SQLite-compatible schema and libSQL adapter; a PostgreSQL `DATABASE_URL` is not used by the production client.

Do not use Vercel's ephemeral filesystem or Vercel Blob as a database. Blob snapshots copy and replace a whole database file, which is not safe for concurrent serverless writes. The application now fails closed on Vercel if `TURSO_DATABASE_URL` is missing or points to a local file.

#### Migrating existing SQLite/Blob data

The migration script refuses to run if the source snapshot is invalid/empty or if any destination table already has records. It copies all application tables and verifies the row counts after import.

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
do not run the local SQLite `db:push` script against production.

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