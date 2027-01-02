import { formatOgAmount, formatOgDate } from './og-format'
import type { ExpensePreviewDTO, GroupPreviewDTO, SharePreviewDTO } from './share-preview-types'

/** Minimal Block Kit shapes used for chat.unfurl (no rich_text). */
export type SlackBlock = Record<string, unknown>

export type SlackUnfurlAttachment = {
  blocks: SlackBlock[]
  fallback?: string
}

function settlementLabel(status: ExpensePreviewDTO['settlementStatus']): string {
  if (status === 'settled') return 'Settled'
  if (status === 'open') return 'Open'
  return 'Unknown'
}

function openButton(url: string): SlackBlock {
  return {
    type: 'actions',
    elements: [
      {
        type: 'button',
        text: { type: 'plain_text', text: 'Open in FairPay', emoji: true },
        url,
        action_id: 'fairpay_open',
        style: 'primary',
      },
    ],
  }
}

export function buildExpenseUnfurl(dto: ExpensePreviewDTO): SlackUnfurlAttachment {
  if (dto.status !== 'ok') {
    const title =
      dto.status === 'not_found' ? 'Expense not found' : 'Unable to load expense'
    const fallback = `FairPay · ${title}`
    return {
      fallback,
      blocks: [
        {
          type: 'header',
          text: { type: 'plain_text', text: 'FairPay', emoji: true },
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*${title}*\nOpen FairPay to view details.`,
          },
        },
        openButton(dto.openUrl),
      ],
    }
  }

  const amount = formatOgAmount(dto.amount, dto.currency)
  const date = dto.expenseDate ? formatOgDate(dto.expenseDate) : '—'
  const group = dto.groupName?.trim() || '—'
  const fallback = `FairPay · ${dto.title} · ${amount}`

  return {
    fallback,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: 'FairPay', emoji: true },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${dto.title}*\n_Expense_`,
        },
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Amount*\n${amount}` },
          { type: 'mrkdwn', text: `*Group*\n${group}` },
          { type: 'mrkdwn', text: `*Date*\n${date}` },
          {
            type: 'mrkdwn',
            text: `*Settlement*\n${settlementLabel(dto.settlementStatus)}`,
          },
        ],
      },
      openButton(dto.openUrl),
    ],
  }
}

export function buildGroupUnfurl(dto: GroupPreviewDTO): SlackUnfurlAttachment {
  if (dto.status !== 'ok') {
    const title =
      dto.status === 'not_found' ? 'Group not found' : 'Unable to load group'
    const fallback = `FairPay · ${title}`
    return {
      fallback,
      blocks: [
        {
          type: 'header',
          text: { type: 'plain_text', text: 'FairPay', emoji: true },
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*${title}*\nOpen FairPay to view details.`,
          },
        },
        openButton(dto.openUrl),
      ],
    }
  }

  const members =
    dto.memberCount != null
      ? `${dto.memberCount} member${dto.memberCount === 1 ? '' : 's'}`
      : '—'
  const fallback = `FairPay · ${dto.title}`

  return {
    fallback,
    blocks: [
      {
        type: 'header',
        text: { type: 'plain_text', text: 'FairPay', emoji: true },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${dto.title}*\n_Group_`,
        },
      },
      {
        type: 'section',
        fields: [{ type: 'mrkdwn', text: `*Members*\n${members}` }],
      },
      openButton(dto.openUrl),
    ],
  }
}

export function buildShareUnfurl(dto: SharePreviewDTO): SlackUnfurlAttachment {
  return dto.kind === 'expense' ? buildExpenseUnfurl(dto) : buildGroupUnfurl(dto)
}
