# Hisabi (حسابي)

Personal finance app: income, expenses, transfers, multiple accounts, SDG/USD with manual exchange rates, receipts, and reports.

Stack: Next.js 14, React, TypeScript, Tailwind CSS, Recharts, Supabase (Auth, Postgres, Storage).

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase URL and anon key
npm run dev                  # http://localhost:3000
```

## Notes

- Row Level Security protects all data; the anon key is safe to expose in the browser.
- Never commit `.env.local` or any Supabase service-role key.
