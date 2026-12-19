# The Waffle Point — Money Desk

A mobile-first business ledger for three partners. It tracks daily collections, personal and counter expenses, partner capital, transfers, cash held by each person, bank/digital-wallet balances, and bill photos.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Without cloud credentials the dashboard uses browser storage. With MongoDB and `AUTH_SECRET` configured, the app automatically requires a secure partner login and stores business data in MongoDB.

## Connect MongoDB and Cloudinary

1. Copy `.env.example` to `.env.local`.
2. Add the MongoDB Atlas connection string and database name.
3. Add the three Cloudinary server-side values.
4. Restart the development server.

## Authentication and partner accounts

- Passwords are hashed with bcrypt before they enter MongoDB.
- Sessions use signed, HTTP-only, same-site cookies.
- The initial admin is created with `npm run seed:admin`; values are read from `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD` environment variables.
- Admins can create partner accounts from **Settings → Partners & access**. Each partner automatically receives a zero-balance wallet.
- Password-reset links are single-use, expire after 30 minutes, and are delivered through Resend.
- Five failed login attempts lock the account for 15 minutes.

Never expose `CLOUDINARY_API_SECRET` or the full MongoDB URI in browser code.

## Production checklist

- Replace the demo partner names with the real three names.
- Add audit logs and transaction editing/reversal rules.
- Create a MongoDB Atlas backup policy.
- Deploy to Vercel and configure the same environment variables there.
