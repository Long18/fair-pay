import { createClient, type SupabaseClient } from '@supabase/supabase-js'

import {
  debtCard,
  debtWithCard,
  expenseCard,
  friendsCard,
  groupCard,
  homeCard,
  inviteCard,
  missingCard,
  profileCard,
  visibleDebtItems,
  type OgCardModel,
  type OgDebtItem,
  type OgExpense,
  type OgProfile,
} from './og-card-model.js'
import type { OgLang } from './og-format.js'
import type { ReminderPerson } from './og-reminder.js'

type Row = Record<string, unknown>

export type OgKind = 'expense' | 'debt' | 'group' | 'friend' | 'profile' | 'invite' | 'home'

export interface OgTarget {
  kind: OgKind
  /** Expense, group, friendship, profile or debt counterparty id; the code of an invite. */
  id?: string
  /** Whose side a debt link is told from. */
  viewerId?: string
}

function connect(key: string | undefined): SupabaseClient {
  const url = process.env.VITE_SUPABASE_URL
  if (!url || !key) throw new Error('Missing Supabase environment variables')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

/** Reads what any visitor may read. */
function publicClient(): SupabaseClient {
  return connect(process.env.VITE_SUPABASE_ANON_KEY)
}

export function serverClient(): SupabaseClient {
  return connect(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY)
}

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0)
  return Number.isFinite(parsed) ? parsed : 0
}

function toText(value: unknown): string | null {
  return value === null || value === undefined || value === '' ? null : String(value)
}

async function fetchProfiles(ids: string[]): Promise<Map<string, OgProfile>> {
  const { data, error } = await serverClient().from('profiles').select('id, full_name, avatar_url').in('id', ids)
  if (error) throw error
  return new Map(
    ((data ?? []) as Row[]).map((row) => [
      String(row.id),
      { id: String(row.id), full_name: toText(row.full_name) ?? 'FairPay', avatar_url: toText(row.avatar_url) },
    ]),
  )
}

async function fetchExpense(id: string): Promise<OgExpense | null> {
  const db = publicClient()
  const [summary, detail, splits] = await Promise.all([
    db.rpc('get_expense_og_data', { p_expense_id: id }),
    db.rpc('get_expense_public', { p_expense_id: id }),
    db.rpc('get_expense_splits_public', { p_expense_id: id }),
  ])
  if (summary.error) throw summary.error
  const row = (summary.data as Row[] | null)?.[0]
  if (!row) return null

  const payerName = toText(row.payer_name)
  return {
    id,
    description: toText(row.description) ?? '',
    amount: toNumber(row.amount),
    currency: toText(row.currency) ?? 'VND',
    category: toText(row.category),
    expense_date: toText(row.expense_date) ?? '',
    payer: payerName ? { id: toText((detail.data as Row | null)?.paid_by_user_id), name: payerName } : null,
    photo_path: toText(row.receipt_storage_path),
    // Pending people come with an e-mail instead of a name; it never goes on a card.
    participants: ((splits.data ?? []) as Row[]).map((split) => ({
      user_id: toText(split.user_id),
      name: toText(split.full_name),
      avatar_url: toText(split.avatar_url),
      remaining: split.is_settled ? 0 : Math.max(0, toNumber(split.computed_amount) - toNumber(split.settled_amount)),
    })),
  }
}

async function fetchPhotoPath(expenseId: string): Promise<string | null> {
  const { data } = await publicClient().rpc('get_expense_og_data', { p_expense_id: expenseId })
  return toText((data as Row[] | null)?.[0]?.receipt_storage_path)
}

async function loadDebtCard(viewerId: string, counterpartyId: string, lang: OgLang): Promise<OgCardModel> {
  const [details, profiles] = await Promise.all([
    serverClient().rpc('get_user_debt_details', { p_user_id: viewerId, p_counterparty_id: counterpartyId }),
    fetchProfiles([viewerId, counterpartyId]),
  ])
  // An unread balance must not be shown as "all settled".
  if (details.error) throw details.error
  const viewer = profiles.get(viewerId)
  const counterparty = profiles.get(counterpartyId)
  if (!viewer || !counterparty) return homeCard(lang)

  const rows = (details.data ?? []) as Row[]
  const items: OgDebtItem[] = rows.map((row) => ({
    expense_id: String(row.expense_id),
    description: toText(row.description) ?? '',
    category: toText(row.category),
    expense_date: toText(row.expense_date) ?? '',
    remaining: row.is_settled ? 0 : Math.max(0, toNumber(row.remaining_amount)),
    settled_amount: toNumber(row.settled_amount),
    i_owe_them: Boolean(row.i_owe_them),
  }))
  await Promise.all(
    visibleDebtItems(items).map(async (item) => {
      item.photo_path = await fetchPhotoPath(item.expense_id)
    }),
  )
  return debtCard(
    {
      viewer: { ...viewer, name: viewer.full_name },
      counterparty: { ...counterparty, name: counterparty.full_name },
      currency: toText(rows[0]?.currency) ?? 'VND',
      items,
    },
    lang,
  )
}

async function loadFriendCard(id: string, lang: OgLang): Promise<OgCardModel> {
  const { data } = await serverClient().from('friendships').select('user_a, user_b').eq('id', id).maybeSingle()
  if (data) {
    const ids = [String(data.user_a), String(data.user_b)]
    const profiles = await fetchProfiles(ids)
    const [a, b] = ids.map((userId) => profiles.get(userId))
    if (a && b) return friendsCard(id, [a, b], lang)
  }
  return loadProfileCard(id, lang)
}

async function loadProfileCard(id: string, lang: OgLang): Promise<OgCardModel> {
  const profile = (await fetchProfiles([id])).get(id)
  return profile ? profileCard(profile, lang) : homeCard(lang)
}

async function loadGroupCard(id: string, lang: OgLang): Promise<OgCardModel> {
  const db = serverClient()
  const [group, members] = await Promise.all([
    db.from('groups').select('id, name, description, avatar_url').eq('id', id).maybeSingle(),
    db.from('group_members').select('id', { count: 'exact', head: true }).eq('group_id', id),
  ])
  if (group.error || !group.data) return homeCard(lang)
  return groupCard(
    {
      id,
      name: toText(group.data.name) ?? 'FairPay',
      description: toText(group.data.description),
      avatar_url: toText(group.data.avatar_url),
      member_count: members.count,
    },
    lang,
  )
}

async function loadInviteCard(code: string, lang: OgLang): Promise<OgCardModel> {
  const { data } = await serverClient().from('referral_codes').select('user_id').eq('code', code).maybeSingle()
  const userId = toText(data?.user_id)
  const inviter = userId ? (await fetchProfiles([userId])).get(userId) : undefined
  return inviteCard(inviter ?? null, lang)
}

async function load({ kind, id, viewerId }: OgTarget, lang: OgLang): Promise<OgCardModel> {
  if (kind === 'home' || !id) return homeCard(lang)
  switch (kind) {
    case 'expense': {
      const expense = await fetchExpense(id)
      return expense ? expenseCard(expense, lang) : missingCard(lang)
    }
    case 'debt': {
      if (viewerId) return loadDebtCard(viewerId, id, lang)
      const person = (await fetchProfiles([id])).get(id)
      return person ? debtWithCard({ ...person, name: person.full_name }, lang) : homeCard(lang)
    }
    case 'group':
      return loadGroupCard(id, lang)
    case 'friend':
      return loadFriendCard(id, lang)
    case 'profile':
      return loadProfileCard(id, lang)
    case 'invite':
      return loadInviteCard(id, lang)
  }
}

/** Never throws: a link whose data can't be read still gets FairPay's own card. */
export async function loadOgCard(target: OgTarget, lang: OgLang): Promise<OgCardModel> {
  try {
    return await load(target, lang)
  } catch (error) {
    console.error(`[og] ${target.kind} data unavailable:`, error)
    return homeCard(lang)
  }
}

/** The people on a Slack reminder, or null once it is closed, expired or unknown. */
export async function loadReminderPeople(token: string | undefined): Promise<ReminderPerson[] | null> {
  if (!token || !/^[0-9a-f]{32}$/.test(token)) return null
  const { data, error } = await serverClient().rpc('get_slack_reminder_people', { p_token: token })
  if (error) throw error
  return (data as ReminderPerson[] | null) ?? null
}
