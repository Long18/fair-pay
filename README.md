# FairPay

A modern expense-sharing web application built with React and Supabase.

[![Bình checks his share in FairPay on a laptop and scans the payment QR code with his banking app](docs/media/fairpay-preview.gif)](docs/media/fairpay-demo.mp4)

[Watch the 48-second demo](docs/media/fairpay-demo.mp4) · Vietnamese audio and subtitles

## About

FairPay keeps track of shared expenses between friends, colleagues and family: who owes whom, for what, and how to pay them back. Live at [long-pay.vercel.app](https://long-pay.vercel.app).

## Screenshots

The app speaks Vietnamese and English. These screens are in Vietnamese and every name and amount is made up.

| Balances | One person's debt | An expense |
|---|---|---|
| ![Home page listing three people with what each owes or is owed](docs/media/screenshots/home.webp) | ![Debt page where a smiling receipt points at the pay button](docs/media/screenshots/debt.webp) | ![Hotpot expense drawn as a bill torn into four shares, one of them paid](docs/media/screenshots/expense.webp) |

**A group**

![Group page printed like a receipt, with the net balance and spending by category](docs/media/screenshots/group.webp)

**Spending insights**

![Monthly spending drawn as a banknote, coloured by category](docs/media/screenshots/spending.webp)

**Shared links** preview as the same receipt in chat apps:

![FairPay link preview with three smiling receipts](public/og-home.jpg)

## Tech Stack

- **Frontend**: React 19 + TypeScript
- **Framework**: Refine v5
- **Backend**: Supabase (PostgreSQL, Auth, Storage, Realtime, Edge Functions)
- **UI**: shadcn/ui (Radix UI + Tailwind CSS)
- **Build**: Vite
- **PWA**: Service worker with auto-update flow
- **Hosting**: Vercel (app, link previews, `api/` functions)

## Getting Started

### Prerequisites

- Node.js 20.19+ or 22.12+
- pnpm
- (Optional, local backend only) Docker Desktop + Supabase CLI

### Installation

```bash
# Install dependencies
pnpm install

# Configure env (preferred filename for this repo)
cp .env.example .env.local
# Set at least VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
# Hosted Supabase project: paste its URL and anon key. Local Supabase: see below.

# Run development server
pnpm dev   # http://localhost:3000
```

See [AGENTS.md](AGENTS.md) for the agent-oriented validation recipe (`test:mcp`, scoped vitest, etc.) and local Supabase caveats.

### Environment Variables

Copy `.env.example` to **`.env.local`** (preferred) or `.env` and configure:

```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_anon_key
```

### Local Supabase (optional)

With Docker running, build the whole local database, sample data included:

```bash
pnpm db:local:bootstrap
pnpm supabase:status   # copy the URL and anon key to .env.local
```

Do not use `pnpm supabase:start` or `pnpm db:reset` alone: the migrations start mid-history and need [`supabase/baseline.sql`](supabase/baseline.sql) first, which the bootstrap applies.

## Development

```bash
# Development server
pnpm dev

# Build for production
pnpm build

# Preview production build
pnpm start

# Type checking
pnpm type-check

# Tests for one file
pnpm exec vitest run path/to/file.test.ts
```

## Features

**Expenses**
- Group and one-to-one expenses, split equally, by exact amount or by percentage
- Receipt photos with a zoomable viewer, and receipt scanning that fills in the form
- Recurring expenses that create themselves each cycle
- Monthly budgets, categories and expense templates

**Paying back**
- One pay button with the payee's VietQR and MoMo codes, or SePay when they have set it up
- The debtor reports a payment and the creditor confirms it before the debt goes down
- Optional [Pay2S bank sync](docs/pay2s-oauth.md) that suggests matching transfers and never settles by itself

**Keeping track**
- Balances that update in real time, activity and history
- Spending insights with CSV and PDF export
- My money: a private ledger of income and spending
- In-app, push and email notifications

**Sharing and AI**
- Expense links anyone can open without an account
- Link previews that show what is paid and what is still owed
- In-app assistant that runs on the device with WebLLM; it prepares expenses, you confirm them
- [Agent API](docs/developer-quickstart.md) and [ChatGPT MCP endpoint](docs/chatgpt-mcp.md) that can propose expenses but never settle them

**Everything else**
- Email and Google sign-in
- Vietnamese and English, light and dark mode, colour themes
- Haptic feedback on supported devices
- Row Level Security on the database
- Admin dashboard with user journey tracking

## License

MIT
