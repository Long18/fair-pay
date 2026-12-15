# ChatGPT MCP integration

FairPay exposes a public, stateless Streamable HTTP MCP endpoint at:

`https://long-pay.vercel.app/api/mcp`

The endpoint is implemented in `api/mcp.ts` and deployed by Vercel with the main FairPay application. It is a separate adapter from the internal Supabase-session MCP endpoint.

## Tools

| Tool | Behavior |
| --- | --- |
| `get_fairpay_agent_context` | Fetches the authoritative external-agent workflow and schema. |
| `check_fairpay_health` | Checks the production API health endpoint. |
| `submit_fairpay_expense_proposal` | Submits a group expense proposal through the existing no-key external-agent API. |

## Security boundary

- No Supabase JWT, service-role key, API key, or user credential is accepted or forwarded by this adapter.
- Proposal submissions are limited to the existing external-agent intake API.
- The adapter does not expose the internal session-bound MCP tools.
- It does not expose expense confirmation, commit, settlement, payment, raw SQL, or database access.
- A successful submission is only a pending proposal. A signed-in FairPay user must approve it in FairPay before an expense is created.
- The caller must explicitly confirm the target FairPay identity, confirm the transaction is a group expense, summarize the proposal, and obtain final approval before invoking the submission tool.
- The external-agent API remains responsible for schema validation, rate limiting, duplicate/pending limits, trace IDs, and persistence.

## Local verification

After deployment, verify:

1. `GET https://long-pay.vercel.app/api/health` returns HTTP 200.
2. MCP `initialize` succeeds at `POST /api/mcp`.
3. `tools/list` returns the three tools above.
4. `get_fairpay_agent_context` returns the current capability document.
5. A test submission is performed only with an explicitly authorized test account and after confirming the complete proposal. Do not use a real expense as a smoke test.

## ChatGPT connection

In ChatGPT web, open **Plugins → Add custom MCP server**, set the server URL to `https://long-pay.vercel.app/api/mcp`, choose **No authentication**, review the risk warning, then create the plugin connection and scan the tools. The server is public because the existing external-agent intake API is intentionally unauthenticated; only connect it if you trust the FairPay service and understand that proposal creation is a write action.
