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
