import {
  formatOgAmount,
  formatOgDate,
  sanitizeOgText,
  shortName,
  type OgLang,
} from './og-format.js'

export type OgIcon =
  | 'food' | 'transport' | 'home' | 'fun' | 'shopping' | 'utilities' | 'health' | 'education' | 'other' | 'broken'
export type OgInk = 'orange' | 'blue' | 'cyan' | 'violet' | 'teal' | 'green' | 'amber' | 'rose' | 'indigo' | 'grey'

export interface OgPerson {
  name: string
  avatarUrl?: string | null
  paid?: boolean
  /** Dashed circle for the reader of the link. */
  you?: boolean
  /** FairPay's own logo in place of a face. */
  logo?: boolean
  /** "+4": people who did not fit. */
  more?: boolean
  /** What this person still owes. */
  owes?: string
}

export interface OgRow {
  label: string
  amount: string
  icon?: OgIcon
  photoPath?: string | null
}

/** Everything a card shows. The picture and the text beside it come from the same model. */
export interface OgCardModel {
  /** Seeds how the paper lies, so one link always looks the same. */
  id: string
  ink: OgInk
  icon?: OgIcon
  photoPath?: string | null
  rows?: OgRow[]
  people: OgPerson[]
  /** Everyone gets a strip of their own, torn off while they still owe. */
  strips?: boolean
  /** Three receipts instead of one, for links about a crowd. */
  crowd?: boolean
  top: string
  headline: string
  tone: 'owed' | 'settled' | 'neutral'
  sub: string
  subOwed?: boolean
  date?: string
  title: string
  description: string
}

const CATEGORY: Record<string, { icon: OgIcon; ink: OgInk }> = {
  'Food & Drink': { icon: 'food', ink: 'orange' },
  Transportation: { icon: 'transport', ink: 'blue' },
  Accommodation: { icon: 'home', ink: 'cyan' },
  Entertainment: { icon: 'fun', ink: 'violet' },
  Shopping: { icon: 'shopping', ink: 'green' },
  Utilities: { icon: 'utilities', ink: 'amber' },
  Healthcare: { icon: 'health', ink: 'rose' },
  Education: { icon: 'education', ink: 'indigo' },
}

export function categoryLook(category: string | null | undefined) {
  return CATEGORY[category ?? ''] ?? { icon: 'other' as const, ink: 'teal' as const }
}

/** Short names, made longer only for people who would otherwise share one. */
export function displayNames(fullNames: string[]): string[] {
  const clean = fullNames.map(sanitizeOgText)
  const forms = [
    shortName,
    (name: string) => name.split(' ').filter((_, i, words) => i === 0 || i === words.length - 1).join(' '),
    (name: string) => name,
  ]
  return clean.map((name) => {
    const unique = forms.find((form) => clean.filter((other) => form(other) === form(name)).length === 1)
    return (unique ?? shortName)(name)
  })
}

function truncate(text: string, max: number): string {
  const chars = [...text]
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : text
}

// ── Expense ─────────────────────────────────────────────────────────────

export interface OgExpense {
  id: string
  description: string
  amount: number
  currency: string
  category: string | null
  expense_date: string
  payer: { id: string | null; name: string } | null
  photo_path: string | null
  participants: Array<{ user_id: string | null; name: string | null; avatar_url: string | null; remaining: number }>
}

const MAX_CIRCLES = 6

function fold(people: OgPerson[], slots: number): OgPerson[] {
  if (people.length <= slots) return people
  const shown = people.slice(0, slots - 1)
  return [...shown, { name: `+${people.length - shown.length}`, more: true, paid: people[0].paid }]
}

export function expenseCard(expense: OgExpense, lang: OgLang): OgCardModel {
  const vi = lang === 'vi'
  const money = (value: number) => formatOgAmount(value, expense.currency)
  const guest = vi ? 'Khách' : 'Guest'
  const names = displayNames(expense.participants.map((p) => p.name || guest))
  const everyone = expense.participants.map((p, i) => ({
    name: names[i],
    avatarUrl: p.avatar_url,
    paid: p.remaining <= 0 || (p.user_id !== null && p.user_id === expense.payer?.id),
    remaining: p.remaining,
  }))
  const paid = everyone.filter((p) => p.paid)
  const unpaid = everyone.filter((p) => !p.paid)
  const owed = unpaid.reduce((sum, p) => sum + p.remaining, 0)

  const unpaidSlots = Math.min(unpaid.length, Math.max(3, MAX_CIRCLES - paid.length))
  const right = fold(unpaid, unpaidSlots).map((person, i) => {
    const folded = person.more ? unpaid.slice(i) : unpaid.slice(i, i + 1)
    return { ...person, owes: money(folded.reduce((sum, p) => sum + p.remaining, 0)) }
  })
  const people = [...fold(paid, MAX_CIRCLES - unpaidSlots), ...right].map(({ name, avatarUrl, paid: done, more, owes }: OgPerson) => ({
    name, avatarUrl, paid: done, more, owes,
  }))

  const payerIndex = expense.participants.findIndex((p) => p.user_id !== null && p.user_id === expense.payer?.id)
  const payer = payerIndex >= 0 ? names[payerIndex] : expense.payer ? shortName(expense.payer.name) : null
  const to = payer ? ` ${payer}` : ''
  let status: string
  if (everyone.length === 0) {
    status = payer ? (vi ? `${payer} đã trả` : `paid by ${payer}`) : ''
  } else if (unpaid.length === 0) {
    status = vi
      ? everyone.length === 1 ? 'đã trả đủ' : `cả ${everyone.length} người đã trả đủ`
      : everyone.length === 1 ? 'fully paid' : `all ${everyone.length} people have paid`
  } else if (unpaid.length === 1) {
    status = vi ? `${unpaid[0].name} còn nợ${to} ${money(owed)}` : `${unpaid[0].name} still owes${to} ${money(owed)}`
  } else {
    status = vi
      ? `${unpaid.length} người còn nợ${to} ${money(owed)}`
      : `${unpaid.length} people still owe${to} ${money(owed)}`
  }

  const what = sanitizeOgText(expense.description) || (vi ? 'Khoản chi' : 'Expense')
  const settled = everyone.length > 0 && unpaid.length === 0
  const date = expense.expense_date ? formatOgDate(expense.expense_date, lang) : undefined
  return {
    id: expense.id,
    ...categoryLook(expense.category),
    photoPath: expense.photo_path,
    people,
    strips: people.length > 0,
    top: what,
    headline: money(expense.amount),
    tone: settled ? 'settled' : 'neutral',
    sub: status,
    subOwed: unpaid.length > 0,
    date,
    title: `${truncate(what, 60)} · ${money(expense.amount)}`,
    description: [status, date].filter(Boolean).join(' · '),
  }
}

// ── Debt between two people ─────────────────────────────────────────────

export interface OgDebtItem {
  expense_id: string
  description: string
  category: string | null
  expense_date: string
  remaining: number
  settled_amount: number
  i_owe_them: boolean
  photo_path?: string | null
}

export interface OgDebt {
  viewer: { id: string; name: string; avatar_url: string | null }
  counterparty: { id: string; name: string; avatar_url: string | null }
  currency: string
  items: OgDebtItem[]
}

const MAX_ROWS = 3

/** The open expenses a debt card prints. Photos are only fetched for these. */
export function visibleDebtItems(items: OgDebtItem[]): OgDebtItem[] {
  const open = items.filter((item) => item.remaining > 0)
  return open.length > MAX_ROWS ? open.slice(0, MAX_ROWS - 1) : open
}

export function debtCard(debt: OgDebt, lang: OgLang): OgCardModel {
  const vi = lang === 'vi'
  const money = (value: number) => formatOgAmount(value, debt.currency)
  const open = debt.items.filter((item) => item.remaining > 0)
  const viewerOwes = open.reduce((sum, item) => sum + (item.i_owe_them ? item.remaining : -item.remaining), 0)
  const net = Math.round(Math.abs(viewerOwes))
  const [viewerName, counterpartyName] = displayNames([debt.viewer.name, debt.counterparty.name])
  const viewer = { name: viewerName, avatarUrl: debt.viewer.avatar_url }
  const counterparty = { name: counterpartyName, avatarUrl: debt.counterparty.avatar_url }
  const viewerIsDebtor = viewerOwes >= 0
  const [debtor, creditor] = viewerIsDebtor ? [viewer, counterparty] : [counterparty, viewer]
  // The same two people always get the same paper, whoever shares the link.
  const id = [debt.viewer.id, debt.counterparty.id].sort().join('')
  const both = vi ? `${debtor.name} và ${creditor.name}` : `${debtor.name} and ${creditor.name}`

  if (open.length === 0) {
    const paidTotal = debt.items.reduce((sum, item) => sum + item.settled_amount, 0)
    const sub = debt.items.length === 0
      ? vi ? 'chưa có khoản nào' : 'nothing shared yet'
      : vi ? `đã trả đủ ${money(paidTotal)}` : `${money(paidTotal)} fully paid`
    const look = debt.items.length === 1 ? categoryLook(debt.items[0].category) : { ink: 'teal' as const }
    return {
      id, ...look, people: [debtor, creditor],
      top: both, headline: vi ? 'Hết nợ' : 'All settled', tone: 'settled', sub,
      title: vi ? `${both} đã hết nợ` : `${both} are all settled`, description: sub,
    }
  }

  const label = (item: OgDebtItem) => sanitizeOgText(item.description) || (vi ? 'Khoản chi' : 'Expense')
  const owedByDebtor = (item: OgDebtItem) => (item.i_owe_them === viewerIsDebtor ? item.remaining : -item.remaining)
  const shown = visibleDebtItems(debt.items)
  const names = shown.map(label)
  const hidden = open.length - shown.length
  const more = vi ? `và ${hidden} khoản nữa` : `and ${hidden} more`
  const list = truncate(names.join(', '), 120) + (hidden > 0 ? ` ${more}` : '')
  const people = [debtor, creditor]

  if (open.length === 1) {
    const [item] = open
    const what = label(item)
    return {
      id, ...categoryLook(item.category), photoPath: item.photo_path, people,
      top: vi ? `${debtor.name} nợ ${creditor.name}` : `${debtor.name} owes ${creditor.name}`,
      headline: money(net), tone: 'owed', sub: what,
      date: item.expense_date ? formatOgDate(item.expense_date, lang) : undefined,
      title: vi ? `${debtor.name} nợ ${creditor.name} ${money(net)}` : `${debtor.name} owes ${creditor.name} ${money(net)}`,
      description: what,
    }
  }

  const rows: OgRow[] = shown.map((item) => {
    const value = owedByDebtor(item)
    return {
      label: value < 0
        ? vi ? `${creditor.name} nợ lại: ${label(item)}` : `${creditor.name} owes back: ${label(item)}`
        : label(item),
      amount: money(value),
      icon: categoryLook(item.category).icon,
      photoPath: item.photo_path,
    }
  })
  if (hidden > 0) {
    const rest = open.slice(shown.length).reduce((sum, item) => sum + owedByDebtor(item), 0)
    rows.push({ label: more, amount: money(rest) })
  }
  const mutual = open.some((item) => owedByDebtor(item) < 0)
  const count = vi ? `${open.length} khoản chưa trả` : `${open.length} unpaid expenses`

  if (net === 0) {
    const sub = vi ? 'hai bên nợ qua lại bằng nhau' : 'what they owe each other cancels out'
    return {
      id, ink: 'teal', rows, people, top: both,
      headline: vi ? 'Hoà nhau' : 'Even', tone: 'settled', sub,
      title: vi ? `${both} đang hoà nhau` : `${both} are even`, description: list,
    }
  }
  const relation = vi ? `${debtor.name} nợ ${creditor.name}` : `${debtor.name} owes ${creditor.name}`
  return {
    id, ink: 'teal', rows, people, top: relation,
    headline: money(net), tone: 'owed',
    sub: mutual ? (vi ? 'sau khi trừ qua lại' : 'after what is owed back') : count,
    title: `${relation} ${money(net)}`, description: list,
  }
}

/** A debt link copied from the address bar says who it is with, not who is asking. */
export function debtWithCard(person: { id: string; name: string; avatar_url: string | null }, lang: OgLang): OgCardModel {
  const vi = lang === 'vi'
  const name = sanitizeOgText(person.name)
  return {
    id: person.id, ink: 'teal',
    people: [{ name: vi ? 'bạn' : 'you', you: true }, { name, avatarUrl: person.avatar_url }],
    top: vi ? `Bạn và ${name}` : `You and ${name}`,
    headline: vi ? 'Xem sổ nợ' : 'See the balance', tone: 'settled',
    sub: vi ? 'đăng nhập để biết ai nợ ai' : 'sign in to see who owes whom',
    title: vi ? `Sổ nợ với ${name}` : `Balance with ${name}`,
    description: vi ? 'Đăng nhập để biết ai nợ ai, nợ khoản nào.' : 'Sign in to see who owes whom, and for what.',
  }
}

// ── Everything else ─────────────────────────────────────────────────────

export function groupCard(
  group: { id: string; name: string; description: string | null; avatar_url: string | null; member_count: number | null },
  lang: OgLang,
): OgCardModel {
  const vi = lang === 'vi'
  const name = sanitizeOgText(group.name)
  const count = group.member_count ?? 0
  const members = count > 0
    ? vi ? `${count} thành viên` : `${count} member${count === 1 ? '' : 's'}`
    : vi ? 'chia tiền chung' : 'splitting expenses'
  return {
    id: group.id, ink: 'cyan', crowd: true, people: [{ name, avatarUrl: group.avatar_url }],
    top: vi ? 'Nhóm' : 'Group', headline: name, tone: 'neutral', sub: members,
    title: vi ? `Nhóm ${name}` : name,
    description: (group.description && sanitizeOgText(group.description))
      || (vi ? `${members} · Chia tiền chung trên FairPay` : `${members} · Split expenses on FairPay`),
  }
}

export interface OgProfile {
  id: string
  full_name: string
  avatar_url: string | null
}

export function profileCard(
  profile: OgProfile,
  lang: OgLang,
): OgCardModel {
  const vi = lang === 'vi'
  const name = sanitizeOgText(profile.full_name)
  return {
    id: profile.id, ink: 'blue', people: [{ name: shortName(name), avatarUrl: profile.avatar_url }],
    top: vi ? 'Kết nối với' : 'Connect with', headline: name, tone: 'neutral',
    sub: vi ? 'trên FairPay' : 'on FairPay',
    title: vi ? `${name} trên FairPay` : `${name} on FairPay`,
    description: vi ? `Kết nối với ${name} để chia tiền chung trên FairPay.` : `Connect with ${name} to split expenses on FairPay.`,
  }
}

/** A friend link carries the friendship, so it shows both friends and no amounts. */
export function friendsCard(friendshipId: string, friends: [OgProfile, OgProfile], lang: OgLang): OgCardModel {
  const vi = lang === 'vi'
  const names = displayNames(friends.map((friend) => friend.full_name))
  const both = names.join(vi ? ' và ' : ' and ')
  return {
    id: friendshipId, ink: 'blue',
    people: friends.map((friend, i) => ({ name: names[i], avatarUrl: friend.avatar_url })),
    top: vi ? 'Bạn bè trên FairPay' : 'Friends on FairPay', headline: both, tone: 'neutral',
    sub: vi ? 'chia tiền chung' : 'splitting expenses',
    title: vi ? `${both} trên FairPay` : `${both} on FairPay`,
    description: vi ? 'Mở để xem các khoản chung của hai người.' : 'Open to see what they share.',
  }
}

export function inviteCard(inviter: OgProfile | null, lang: OgLang): OgCardModel {
  const vi = lang === 'vi'
  const name = inviter ? shortName(inviter.full_name) : null
  const invitation = name
    ? vi ? `${name} rủ bạn chia tiền chung` : `${name} wants to split with you`
    : vi ? 'Rủ bạn chia tiền chung' : 'Split expenses together'
  return {
    id: inviter?.id ?? 'invite', ink: 'teal',
    people: [
      name ? { name, avatarUrl: inviter?.avatar_url } : { name: 'FairPay', logo: true },
      { name: vi ? 'bạn' : 'you', you: true },
    ],
    top: invitation,
    headline: vi ? 'Còn thiếu bạn' : 'Only you missing', tone: 'settled',
    sub: vi ? 'vào FairPay cùng mình nhé' : 'join me on FairPay',
    title: name ? invitation : vi ? 'Vào FairPay cùng mình nhé' : 'Join me on FairPay',
    description: vi ? 'Chia tiền chung, ai nợ ai rõ từng khoản.' : 'Split expenses and see who owes whom, item by item.',
  }
}

export function homeCard(lang: OgLang): OgCardModel {
  const vi = lang === 'vi'
  return {
    id: 'home', ink: 'teal', crowd: true, people: [],
    top: vi ? 'Chia tiền chung' : 'Split expenses',
    headline: vi ? 'Ai nợ ai, nợ gì' : 'Who owes what', tone: 'settled',
    sub: vi ? 'rõ từng khoản' : 'clear to the last item',
    title: vi ? 'FairPay · Chia tiền chung' : 'FairPay · Split expenses',
    description: vi ? 'Chia tiền chung, ai nợ ai rõ từng khoản.' : 'Split expenses and see who owes whom, item by item.',
  }
}

export function missingCard(lang: OgLang): OgCardModel {
  const vi = lang === 'vi'
  return {
    id: 'missing', ink: 'grey', icon: 'broken', people: [],
    top: vi ? 'Không mở được' : 'Nothing to show',
    headline: vi ? 'Link này không còn' : 'This link is gone', tone: 'neutral',
    sub: vi ? 'link sai hoặc khoản đã bị xoá' : 'wrong link, or it was deleted',
    title: vi ? 'Link này không còn' : 'This link is gone',
    description: vi ? 'Link sai hoặc khoản đã bị xoá.' : 'The link is wrong, or it was deleted.',
  }
}

/** Raise this whenever the pictures are redrawn, and regenerate public/og-home.jpg (see its test). */
export const OG_DESIGN = '2'

/**
 * Chat apps keep a picture for as long as its address stays the same, so the
 * address has to change with anything the card shows, and with how it is drawn.
 */
export function cardVersion(card: OgCardModel): string {
  let hash = 2166136261
  for (const char of OG_DESIGN + JSON.stringify(card)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return (hash >>> 0).toString(36)
}
