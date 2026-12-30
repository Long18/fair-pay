# @fairpay/emails

React Email templates for the **Invite users by email** and **Debt reminder** emails. One source renders:

- the admin previews (People → Invite, DevTool → Debt reminder) in the browser,
- the admin **Email templates** editor tab (DevTool → Email templates),
- the real SMTP sends in `supabase/functions/send-email-notifications` via a pre-built Deno bundle.

```
emails/
  src/
    content/*.static.json   static copy (edited in the admin Email templates tab)
    components/             transactional shell + footer, rich text
    reminder-view-model.ts  pure TS: per-person lines, totals, copy, CTA, plain text (shared with Edge)
    fixtures.ts             reminder fixtures F1–F12 (tests, editor, previews)
    invite-email.tsx        <InviteEmail />
    debt-reminder-email.tsx <DebtReminderEmail /> rendered from the view model
    render-*.tsx            render() + plain-text builders → { subject, previewText, html, text }
    edge-entry.ts           entry for the Supabase Edge bundle
  templates/                default exports for `email dev`
```

## Workflows

| Task | Command |
|------|---------|
| Live preview server (React Email UI, port 3030) | `pnpm email:dev` |
| Static HTML + text previews of every fixture in `tmp/email-previews/` (gitignored) | `pnpm email:previews` |
| Rebuild the Edge bundle after any change in `emails/src` | `pnpm email:build` |
| Verify the committed bundle is fresh (CI) | `node scripts/bundle-transactional-emails.mjs --check` |

### Editing copy

1. Open **Admin → DevTool → Email templates**, pick a template.
2. Edit `*Html` fields in the embedded [React Email editor](https://react.email/docs/editor/overview) (select text for the bubble menu, `/` for blocks) and the plain text fields. The live preview uses the same renderer as real sends.
3. **Download JSON** (or Copy JSON) and save it over `emails/src/content/<file>`.
4. Run `pnpm email:build` and commit the content file together with `supabase/functions/_shared/transactional-email.bundle.*`, then deploy the Edge worker to project `nowtovakbozjjkdsjmtd`:
   - **Cursor + Supabase MCP (recommended):** add `.cursor/mcp.json` with the [Supabase MCP URL](https://supabase.com/docs/guides/getting-started/mcp) scoped to this project, then `agent mcp enable supabase` and `agent mcp login supabase`. Ask the agent to call `deploy_edge_function` with the full `send-email-notifications` sources (never partial/stub uploads).
   - **CLI / script:** `pnpm deploy:email-worker` (needs `SUPABASE_ACCESS_TOKEN` from [Account → Access Tokens](https://supabase.com/dashboard/account/tokens)) or `pnpm exec supabase functions deploy send-email-notifications --project-ref nowtovakbozjjkdsjmtd` after `supabase login`.

Drafts are kept in the browser's localStorage until reset; nothing is written to the database.

### Placeholders

`{{token}}` placeholders are filled at render time. Values are HTML-escaped inside `*Html` fields.

- Invite: `{{inviterName}}`, `{{appUrl}}`, `{{year}}`
- Debt reminder: `{{people}}`, `{{name}}`, `{{amount}}`, `{{items}}`, `{{total}}`, `{{counterpartyCount}}`, `{{namesPreview}}`, `{{asOf}}`, `{{userName}}`, `{{senderName}}`, `{{groupName}}`, `{{n}}`, `{{year}}`

Copy is Vietnamese only. The debt reminder never shows the in-app `title`/`message`; per-person lines, sorting, overflow and CTA targets come from `reminder-view-model.ts`, not from the editable copy.

## Edge bundle notes

`scripts/bundle-transactional-emails.mjs` bundles React, `react-dom/server` (browser/Deno build) and `@react-email/render` into `transactional-email.bundle.mjs` (~380 KB). Prettier is stubbed out because `pretty()` is never used. Edge Functions cannot import from outside `supabase/functions/`, which is why the bundle is generated and committed rather than imported from source.
