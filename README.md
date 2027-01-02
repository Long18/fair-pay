<p align="center">
  <a href="docs/media/fairpay-demo.mp4"><img src="docs/media/fairpay-preview.gif" alt="Bình checks his share in FairPay on a laptop and scans the payment QR code with his banking app" width="100%"></a>
</p>

<p align="center">
  <strong>FairPay splits shared expenses with friends and groups.</strong><br>
  <a href="https://long-pay.vercel.app">long-pay.vercel.app</a> · <a href="docs/media/fairpay-demo.mp4">Watch the 48-second demo</a>
</p>

<p align="center">
  <a href="https://long-pay.vercel.app"><img src="https://img.shields.io/badge/live-long--pay.vercel.app-0f766e?labelColor=0b1413" alt="Open the live FairPay app"></a>
  <a href="docs/media/fairpay-demo.mp4"><img src="https://img.shields.io/badge/demo-48s-4d89d9?labelColor=0b1413" alt="Watch the FairPay demo"></a>
  <a href="#license"><img src="https://img.shields.io/badge/license-MIT-6574cf?labelColor=0b1413" alt="MIT license"></a>
</p>

FairPay keeps track of who owes whom, for what, and how to pay them back. It speaks Vietnamese and English. The demo has Vietnamese audio and subtitles.

## Run

Needs Node.js 20.19+ or 22.12+, and pnpm.

```bash
pnpm install
cp .env.example .env.local
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
pnpm dev   # http://localhost:3000
```

A hosted Supabase project is enough. Local Supabase is optional: with Docker running, `pnpm db:local:bootstrap`, then copy the keys from `pnpm supabase:status`. Do not use `pnpm db:reset` alone. Agent checks and the local schema caveats are in [AGENTS.md](AGENTS.md).

`pnpm build` · `pnpm type-check` · `pnpm exec vitest run path/to/file.test.ts`

## Screenshots

These screens are in Vietnamese. Every name and amount is made up.

| Balances | One person's debt | An expense |
|---|---|---|
| ![Home page listing three people with what each owes or is owed](docs/media/screenshots/home.webp) | ![Debt page where a smiling receipt points at the pay button](docs/media/screenshots/debt.webp) | ![Hotpot expense drawn as a bill torn into four shares, one of them paid](docs/media/screenshots/expense.webp) |

## Features

### Split the bill

- **Group and one-to-one expenses.** Split equally, by exact amount, or by percentage. Attach a receipt, or scan one to fill the form.
- **Recurring costs, budgets, and templates.** A cycle creates the next expense on its own. Categories and monthly budgets stay with the group.
- **Built for daily use.** Light and dark mode, colour themes, and haptic feedback on supported devices.

### Pay people back

- **One pay button.** VietQR and MoMo codes, or SePay when the payee has set it up.
- **Confirm before the debt moves.** The debtor reports a payment. The creditor confirms it.
- **Optional [Pay2S bank sync](docs/pay2s-oauth.md).** It suggests matching transfers and never settles by itself.

### Know who owes what

- **Live balances.** Activity, history, spending insights, and CSV or PDF export. My money is a private ledger of income and spending.
- **Share without an account.** Expense links open for anyone. Chat apps preview them as the same receipt.
- **Assist, then confirm.** The in-app assistant runs on the device. The [Agent API](docs/developer-quickstart.md) and [ChatGPT MCP endpoint](docs/chatgpt-mcp.md) can propose an expense. Settling stays in FairPay.

Email and Google sign-in, push and email notifications, row-level security, and an admin dashboard with user journey tracking.

React 19, TypeScript, Refine v5, Supabase, Vite, and a PWA service worker. Hosted on Vercel.

## Contributing

Open a pull request against `main`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
