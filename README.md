<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/logo-light.svg">
  <img src="public/logo.svg" alt="Hisabi حسابي" height="72">
</picture>

**A personal finance manager for tracking every income, expense and transfer, in SDG and USD.**

Next.js · React · TypeScript · Tailwind CSS · Supabase

</div>

---

## Features

- **Dashboard**: total balance, monthly income and expenses, savings, account cards, and charts for income vs expenses, spending by category and balance distribution.
- **Transactions**: record income, expenses and transfers; search and filter by type, account, category, currency and date; edit and delete.
- **Receipts**: attach an image or PDF to any transaction, stored privately in Supabase Storage.
- **Multiple accounts**: cash, bank, savings and other, each in its own currency, with balances that update automatically.
- **Multi-currency transfers**: move money between SDG and USD accounts with a manual rate and the received amount. Transfers never count as income or expenses.
- **Exchange rates**: manual USD/SDG rates with effective dates and history. Each transaction keeps the rate it was saved with.
- **Categories**: separate income and expense categories you can add, rename and delete.
- **Fees and loans**: every transaction fee is saved as its own linked expense in a protected Transaction Fees category (none for cash). Money you lend or borrow is tracked as a debt with repayments, separate from expenses.
- **Price indexes**: a Food Price Index and a Transport Index (fuel and public transport fares) built from monthly prices you enter, with editable item weights. The first month is the base (100), kept separate from your accounts.
- **Accounts and security**: email and password login, password reset, and an account settings page for name, email and password.
- **Responsive**: sidebar on desktop, bottom navigation on mobile, light and dark themes, and an installable Home Screen icon.
- **Row Level Security**: every table and storage file is private to the signed-in user.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Recharts, Lucide |
| Backend | Supabase: PostgreSQL, Auth, Storage, Row Level Security |

## Getting started

### 1. Clone and install

```bash
git clone https://github.com/Kozmo18/hisabi.git
cd hisabi
npm install
```

### 2. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run these files in order:
   1. `supabase/01_schema.sql`
   2. `supabase/02_multicurrency.sql`
   3. `supabase/03_frontend_alignment.sql`
   4. `supabase/04_price_indexes.sql`
   5. `supabase/05_fees_loans.sql`
3. In **Authentication → URL Configuration**, set the Site URL to your app address (`http://localhost:3000` for local use) and add it to Redirect URLs.

### 3. Add your keys

```bash
cp .env.example .env.local
```

Fill in your project URL and anon key from **Project Settings → API**:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR-ANON-KEY
```

### 4. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, and set your USD/SDG rate on the **Exchange Rates** page so combined totals are correct.

To test on your phone over Wi-Fi: `npm run dev -- -H 0.0.0.0`.

## Deploy

1. Import the repository on [Vercel](https://vercel.com).
2. Add the two environment variables above.
3. Deploy, then set the Vercel address as the Site URL in Supabase.
4. On iPhone, open the address in Safari and choose **Share → Add to Home Screen**.

## Project structure

```
app/            pages (dashboard, transactions, transfers, accounts, categories, rates, settings), icons, manifest
components/     shell, forms, transaction list, login
lib/            Supabase client, data store and sync, financial calculations
public/         logos and app icons
supabase/       database setup (SQL)
```

## Security

- The anon key is public by design. Data is protected by Row Level Security, not by hiding the key.
- Never commit `.env.local` or a Supabase **service-role** key.
- Receipts live in a private bucket and are opened through short-lived signed links.

## Roadmap

- [ ] Reports page with date ranges and per-currency monthly summaries
- [ ] Automatic monthly summary snapshots
- [ ] Manual balance adjustments
- [ ] Category icons and colors
- [ ] Delete account

---

<div align="center">Built by Ahmed Abdelmagid</div>
