# 🏦 UZU UNION BANK

**Account-management web application** — User and administrator dashboards backed by a persistent database. This application does not currently connect to an external payment network.

![Next.js](https://img.shields.io/badge/Next.js-14-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue)
![Prisma](https://img.shields.io/badge/Prisma-5-SQLite)
![Tailwind](https://img.shields.io/badge/Tailwind-3-cyan)

---

## ✨ Features

### 💰 Accounts
- Checking and savings account records
- Dashboard balances and transaction history
- Currency formatting based on the account and user locale
- Exchange-rate quotes when data is available; quotes are not guaranteed

### 🌐 Transfers
- Internal account transfer workflows are available where configured
- International wire requests use a three-step details, review, and request-receipt flow; they remain pending and never debit or reserve funds until a verified payment processor and settlement flow are integrated
- The application does not claim SWIFT, ISO 20022, or other payment-network connectivity

### ₿ Crypto
- Market quotes are displayed when the external data source is available
- Deposit-address administration is present; this does not establish custody or on-chain settlement

### 🔐 Authentication
- Password and bank-PIN sign-in
- Passwords and PINs are stored as one-way hashes
- JWT-based session management
- Card issuance, biometrics, and authenticator-based two-factor authentication are not available

### 🛠️ Admin Panel
- User management and KYC status administration
- Administrative account balance adjustments and transaction status management
- Crypto-address administration

> **Production limitations:** This application does not verify banking authorization, deposit-insurance coverage, payment-network connectivity, or card-program availability. It does not provide statement downloads or a configured support workflow. Do not represent it as a live bank or accept customer funds until those services, disclosures, controls, and required integrations have been independently established.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn

### Installation

```bash
# Clone the repository
git clone https://github.com/mrmolly90/uzu-union-bank.git
cd uzu-union-bank

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your values

# Generate Prisma client & push the local SQLite schema
npm run db:generate:dev
npm run db:push:dev

# Seed demo data (optional)
npm run db:seed

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🏗️ Production Deployment

### Vercel (Recommended)

All Vercel environments require a remote Turso/libSQL database plus a
separate strong `JWT_SECRET`. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`
in Vercel's environment settings. The app refuses to use Vercel's ephemeral
filesystem as a database and never automatically restores or uploads Blob
database snapshots. See [DEPLOYMENT.md](./DEPLOYMENT.md) for schema setup and
manual migration of an existing SQLite backup.

```bash
vercel
```

### Manual Deployment

```bash
npm run build
npm start
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed instructions.

---

## 📁 Project Structure

```
uzu-union-bank/
├── prisma/              # Database schema & seeds
├── src/
│   ├── app/             # Next.js App Router pages
│   │   ├── (admin)/     # Admin panel
│   │   ├── (auth)/      # Login & Register
│   │   ├── (dashboard)/ # Dashboard & Transfer
│   │   └── api/         # API routes
│   ├── components/      # UI & layout components
│   ├── hooks/           # Custom React hooks
│   ├── lib/             # Utilities & helpers
│   ├── store/           # Zustand state stores
│   └── types/           # TypeScript types
├── server/              # Legacy Express server
└── public/              # Static assets
```

---

## 🧪 Test Accounts

| Role    | Email              | Password        |
|---------|--------------------|-----------------|
| Admin   | admin@uzu.com      | Admin123!       |
| User    | (register via UI)  | (your choice)   |

---

## 📄 License

Private — All rights reserved.

---

## 🤝 Support

The in-app support workflow is not configured. Use only contact details verified through official account materials.