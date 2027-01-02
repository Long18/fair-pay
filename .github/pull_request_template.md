## Summary

<!-- What changed, and why. One or two sentences is enough. -->

## Area

- [ ] Expenses and splits
- [ ] Balances and debts
- [ ] Payments
- [ ] Groups and friends
- [ ] Auth, notifications, or share links
- [ ] AI chat, Agent API, or MCP
- [ ] Admin
- [ ] Docs or local setup

## How to test

<!-- Commands you ran, and the flow a reviewer should click. -->

- [ ] Path-scoped tests: `pnpm exec vitest run path/to/file.test.ts`
- [ ] `pnpm type-check`
- [ ] `pnpm exec eslint` on the files this PR touches
- [ ] React UI: `pnpm doctor -- --verbose --scope changed`

## Screenshots

<!-- Required for UI changes. Made-up names and amounts only. Delete this section if the PR has no UI change. -->

## Checklist

- [ ] No secrets, `.env` files, or real payment details
- [ ] Status colors use `@/lib/status-colors`, not hardcoded Tailwind status classes
- [ ] Schema or RPC changes ship as a new migration under `supabase/migrations/`
- [ ] New tables keep RLS on; new Edge Functions use the shared CORS helper
- [ ] AI tools can propose an expense; confirm, settle, and payment stay in the FairPay UI
