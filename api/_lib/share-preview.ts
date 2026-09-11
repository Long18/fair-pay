import { createClient } from '@supabase/supabase-js'

import { fetchGroupOgData } from './entity-og-data'
import { SLACK_UNFURL_HOST } from './slack-share-url'

export type SettlementStatus = 'settled' | 'open' | 'unknown'

export type PreviewStatus = 'ok' | 'not_found' | 'error'

/** Public share DTO — intentionally narrower than authenticated expense detail. */
export type ExpensePreviewDTO = {
  kind: 'expense'
  id: string
  title: string
  amount: number
  currency: string
  groupName: string | null
  expenseDate: string | null
  settlementStatus: SettlementStatus
  openUrl: string
  status: PreviewStatus
}

export type GroupPreviewDTO = {
  kind: 'group'
  id: string
  title: string
  memberCount: number | null
  openUrl: string
  status: PreviewStatus
}

export type SharePreviewDTO = ExpensePreviewDTO | GroupPreviewDTO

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
        const group = await fetchGroupOgData(groupId)
        groupName = group?.name ?? null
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

export async function loadGroupPreview(id: string): Promise<GroupPreviewDTO> {
  const base: GroupPreviewDTO = {
    kind: 'group',
    id,
    title: 'FairPay Group',
    memberCount: null,
    openUrl: openGroupUrl(id),
    status: 'error',
  }

  try {
    const group = await fetchGroupOgData(id)
    if (!group) return { ...base, status: 'not_found' }
    return {
      kind: 'group',
      id: group.id,
      title: group.name,
      memberCount: group.member_count,
      openUrl: openGroupUrl(id),
      status: 'ok',
    }
  } catch {
    return { ...base, status: 'error' }
  }
}
