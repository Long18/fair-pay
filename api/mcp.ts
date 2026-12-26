/**
 * FairPay public MCP endpoint for ChatGPT.
 *
 * Proposals use the no-key external-agent API. Reading a ledger needs the
 * read-only key its owner created. It does not expose the session-JWT-bound internal MCP tools or any commit/settlement APIs.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { readLedger } from './_lib/read-ledger.js'

export const config = { maxDuration: 15 }

const BASE_URL = 'https://long-pay.vercel.app'
const PROTOCOL_VERSION = '2025-06-18'
const MAX_BODY_BYTES = 32 * 1024

type JsonRpcRequest = {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

const tools = [
  {
    name: 'get_fairpay_agent_context',
    title: 'Get FairPay capabilities and workflow',
    description: 'Fetch the current FairPay external-agent capability document. Call this before starting a new expense proposal workflow. It contains the authoritative request schema, validation rules, split methods, and safety instructions.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: 'check_fairpay_health',
    title: 'Check FairPay service health',
    description: 'Check whether the FairPay production API is reachable.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  {
    name: 'read_my_fairpay_ledger',
    title: "Read the user's own FairPay ledger",
    description: 'Read-only. Returns the balances, shared expenses and personal entries of the person who owns the key. The key is a "fpr_" read key they create in FairPay under Settings, Privacy; send it in the Authorization header when the client supports it, otherwise pass it as key.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        key: { type: 'string', description: 'Read key starting with fpr_. Leave out when it is sent in the Authorization header.' },
        from: { type: 'string', format: 'date', description: 'First day, YYYY-MM-DD. Default: 90 days ago.' },
        to: { type: 'string', format: 'date', description: 'Last day, YYYY-MM-DD. Default: today.' },
        limit: { type: 'integer', minimum: 1, maximum: 500 },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'submit_fairpay_expense_proposal',
    title: 'Submit a FairPay group expense proposal',
    description: 'Submit a group expense proposal to FairPay. This creates a PENDING proposal only; the real expense is created only after the user reviews and approves it inside FairPay. Before calling: fetch the capability context; explicitly ask the user to confirm their FairPay account email/name; explicitly establish this is a group transaction; collect group, description, integer VND total, payer, split method, and participants; explain the complete summary and obtain final user approval to submit. Never invent account emails or identities. Personal/1-on-1 transactions are not supported. Do not call until the user explicitly confirms submission.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['target_email', 'actor_confirmed', 'transaction_type', 'description', 'amount', 'currency', 'payer', 'split_method', 'participants'],
      properties: {
        target_email: { type: 'string', format: 'email', description: 'Confirmed FairPay account email that will review the proposal.' },
        target_name: { type: 'string', minLength: 1, maxLength: 200 },
        actor_confirmed: { type: 'boolean', const: true, description: 'Set true only after the user explicitly confirms their FairPay account identity.' },
        transaction_type: { type: 'string', const: 'group', description: 'Only group transactions are supported.' },
        group_id: { type: 'string', format: 'uuid' },
        group_name: { type: 'string', minLength: 1, maxLength: 200 },
        source: { type: 'string', default: 'chatgpt' },
        description: { type: 'string', minLength: 1, maxLength: 200 },
        amount: { type: 'integer', minimum: 1, maximum: 9999999999, description: 'Total amount in integer VND.' },
        currency: { type: 'string', const: 'VND' },
        category: { type: 'string', enum: ['Food & Drink', 'Transportation', 'Accommodation', 'Entertainment', 'Shopping', 'Utilities', 'Healthcare', 'Education', 'Other'] },
        expense_date: { type: 'string', format: 'date' },
        comment: { type: 'string', maxLength: 1000 },
        payer: {
          type: 'object', additionalProperties: false,
          properties: { email: { type: 'string', format: 'email' }, display_name: { type: 'string', minLength: 1, maxLength: 200 } },
          anyOf: [{ required: ['email'] }, { required: ['display_name'] }],
        },
        split_method: { type: 'string', enum: ['equal', 'exact', 'fixed_then_equal_remainder'] },
        participants: {
          type: 'array', minItems: 2, maxItems: 100,
          items: {
            type: 'object', additionalProperties: false,
            properties: {
              email: { type: 'string', format: 'email' },
              display_name: { type: 'string', minLength: 1, maxLength: 200 },
              amount: { type: 'integer', minimum: 1 },
              fixed_amount: { type: 'integer', minimum: 1 },
            },
            anyOf: [{ required: ['email'] }, { required: ['display_name'] }],
          },
        },
      },
      allOf: [
        { anyOf: [{ required: ['group_id'] }, { required: ['group_name'] }] },
      ],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
] as const

function json(res: VercelResponse, status: number, body: unknown) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  return res.send(body)
}

function rpcError(id: string | number | null, code: number, message: string) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function textResult(value: unknown, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(value) }],
    ...(isError ? { isError: true } : {}),
  }
}

async function callFairPay(path: string, init?: RequestInit) {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...(init?.headers ?? {}) },
  })
  const body = await response.json().catch(() => ({ detail: 'FairPay returned a non-JSON response.' }))
  if (!response.ok) {
    const error = new Error(typeof body?.detail === 'string' ? body.detail : `FairPay request failed: HTTP ${response.status}`)
    Object.assign(error, { status: response.status, body })
    throw error
  }
  return body
}

async function executeTool(name: string, args: Record<string, unknown>, bearerToken?: string) {
  switch (name) {
    case 'get_fairpay_agent_context':
      return callFairPay('/api/external-agent/context')
    case 'check_fairpay_health':
      return callFairPay('/api/health')
    case 'read_my_fairpay_ledger': {
      const text = (value: unknown) => (typeof value === 'string' ? value : undefined)
      const { status, body } = await readLedger(bearerToken ?? text(args.key), {
        from: text(args.from),
        to: text(args.to),
        limit: typeof args.limit === 'number' ? args.limit : undefined,
      })
      if (status !== 200) throw Object.assign(new Error('Could not read the ledger'), { body })
      return body
    }
    case 'submit_fairpay_expense_proposal': {
      if (args.actor_confirmed !== true || args.transaction_type !== 'group') {
        throw new Error('Submission blocked: explicit account confirmation and group transaction are required.')
      }
      if (!args.target_email || !args.payer || !Array.isArray(args.participants)) {
        throw new Error('Submission blocked: required actor, payer, or participants are missing.')
      }
      return callFairPay('/api/external-agent-submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...args, source: args.source ?? 'chatgpt' }),
      })
    }
    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, Authorization, MCP-Protocol-Version')
    return res.status(204).end()
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS')
    return json(res, 405, { error: 'Method not allowed' })
  }

  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return json(res, 413, rpcError(null, -32004, 'MCP request is too large'))
  }

  let message: JsonRpcRequest
  try {
    message = typeof req.body === 'object' && req.body !== null
      ? req.body as JsonRpcRequest
      : JSON.parse(rawBody) as JsonRpcRequest
  } catch {
    return json(res, 400, rpcError(null, -32700, 'Parse error'))
  }

  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return json(res, 200, rpcError(null, -32600, 'Invalid Request'))
  }
  const id = typeof message.id === 'string' || typeof message.id === 'number' ? message.id : null

  if (message.method === 'notifications/initialized' || id === null) {
    return res.status(202).end()
  }

  try {
    switch (message.method) {
      case 'initialize':
        return json(res, 200, {
          jsonrpc: '2.0', id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: 'fairpay-chatgpt', title: 'FairPay', version: '1.0.0' },
            instructions: 'Use get_fairpay_agent_context before a new expense workflow. Confirm the FairPay account identity explicitly, accept group transactions only, and obtain final approval before submitting. Submission creates a pending proposal only. The user must approve it in FairPay before an expense is created. Never expose or attempt settlement, payment, confirmation, or commit actions.',
          },
        })
      case 'ping':
        return json(res, 200, { jsonrpc: '2.0', id, result: {} })
      case 'tools/list':
        return json(res, 200, { jsonrpc: '2.0', id, result: { tools } })
      case 'tools/call': {
        const params = message.params ?? {}
        const name = params.name
        const args = params.arguments ?? {}
        if (typeof name !== 'string' || typeof args !== 'object' || args === null || Array.isArray(args)) {
          return json(res, 200, rpcError(id, -32602, 'Invalid tool parameters'))
        }
        try {
          const result = await executeTool(
            name,
            args as Record<string, unknown>,
            req.headers.authorization?.replace(/^Bearer\s+/i, ''),
          )
          return json(res, 200, { jsonrpc: '2.0', id, result: textResult(result) })
        } catch (error) {
          const detail = error instanceof Error ? error.message : 'FairPay tool failed'
          const payload = (error as { body?: unknown }).body
          return json(res, 200, { jsonrpc: '2.0', id, result: textResult(payload ?? { error: detail }, true) })
        }
      }
      default:
        return json(res, 200, rpcError(id, -32601, `Method not found: ${message.method}`))
    }
  } catch {
    return json(res, 200, rpcError(id, -32603, 'Internal MCP error'))
  }
}
