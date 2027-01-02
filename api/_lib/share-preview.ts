import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import { SLACK_UNFURL_HOST } from './slack-share-url'
import type { ExpensePreviewDTO, GroupPreviewDTO, SettlementStatus } from './share-preview-types'

export type {
  ExpensePreviewDTO,
  GroupPreviewDTO,
  PreviewStatus,
  SettlementStatus,
  SharePreviewDTO,
} from './share-preview-types'

function createPreviewClient() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey) return null
  return createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function openExpenseUrl(id: string): string {
  return `https://${SLACK_UNFURL_HOST}/expenses/show/${id}`
}

function openGroupUrl(id: string): string {
  return `https://${SLACK_UNFURL_HOST}/groups/show/${id}`
}

function settlementFromFlag(allSettled: unknown): SettlementStatus {
  if (allSettled === true) return 'settled'
  if (allSettled === false) return 'open'
  return 'unknown'
}

/**
 * Load public expense preview for /share/expenses/:id.
 * Uses get_expense_og_data; group name via optional expenses.context lookup when available.
 */
export async function loadExpensePreview(id: string): Promise<ExpensePreviewDTO> {
  const base: ExpensePreviewDTO = {
    kind: 'expense',
    id,
    title: 'FairPay Expense',
    amount: 0,
    currency: 'VND',
    groupName: null,
    expenseDate: null,
    settlementStatus: 'unknown',
    openUrl: openExpenseUrl(id),
    status: 'error',
  }

  const sb = createPreviewClient()
  if (!sb) return base

  try {
    const { data, error } = await sb.rpc('get_expense_og_data', { p_expense_id: id })
    if (error) return { ...base, status: 'error' }
    if (!data || data.length === 0) return { ...base, status: 'not_found' }

    const row = data[0] as Record<string, unknown>
    let groupName: string | null = null

    try {
      const { data: expenseRow } = await sb
        .from('expenses')
        .select('context_type, group_id')
        .eq('id', id)
        .maybeSingle()

      const groupId =
        expenseRow &&
        (expenseRow as { context_type?: string; group_id?: string | null }).context_type ===
          'group'
          ? (expenseRow as { group_id?: string | null }).group_id
          : null

      if (groupId) {
        groupName = await readGroupName(sb, groupId)
      }
    } catch {
      // Group name is optional on the public card.
    }

    return {
      kind: 'expense',
      id: String(row.id ?? id),
      title: String(row.description ?? 'Expense'),
      amount: Number(row.amount ?? 0),
      currency: String(row.currency ?? 'VND'),
      groupName,
      expenseDate: row.expense_date ? String(row.expense_date) : null,
      settlementStatus: settlementFromFlag(row.all_settled),
      openUrl: openExpenseUrl(id),
      status: 'ok',
    }
  } catch {
    return { ...base, status: 'error' }
  }
}

async function readGroupName(sb: SupabaseClient, id: string): Promise<string | null> {
  const { data } = await sb.from('groups').select('name').eq('id', id).maybeSingle()
  const name = data && typeof (data as { name?: unknown }).name === 'string' ? (data as { name: string }).name : null
  return name
}

export async function loadGroupPreview(id: string): Promise<GroupPreviewDTO> {
  const base: GroupPreviewDTO = {
    kind: 'group',
    id,
    title: 'FairPay Group',
    memberCount: null,
    openUrl: openGroupUrl(id),
    status: 'error',
  }

  const sb = createPreviewClient()
  if (!sb) return base

  try {
    const [{ data, error }, members] = await Promise.all([
      sb.from('groups').select('id, name').eq('id', id).maybeSingle(),
      sb.from('group_members').select('id', { count: 'exact', head: true }).eq('group_id', id),
    ])
    if (error) return { ...base, status: 'error' }
    if (!data) return { ...base, status: 'not_found' }
    const row = data as { id?: string; name?: string | null }
    return {
      kind: 'group',
      id: String(row.id ?? id),
      title: row.name?.trim() || 'FairPay Group',
      memberCount: members.count,
      openUrl: openGroupUrl(id),
      status: 'ok',
    }
  } catch {
    return { ...base, status: 'error' }
  }
}
