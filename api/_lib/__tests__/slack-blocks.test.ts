import { describe, expect, it } from 'vitest'

import {
  buildExpenseUnfurl,
  buildGroupUnfurl,
  buildShareUnfurl,
} from '../slack-blocks'
import type { ExpensePreviewDTO, GroupPreviewDTO } from '../share-preview'

const OPEN_URL = 'https://long-pay.vercel.app/expenses/show/a1b2c3d4-e5f6-7890-abcd-ef1234567890'

function collectActionIds(blocks: Record<string, unknown>[]): string[] {
  const ids: string[] = []
  for (const block of blocks) {
    if (block.type !== 'actions' || !Array.isArray(block.elements)) continue
    for (const el of block.elements) {
      if (
        el &&
        typeof el === 'object' &&
        'action_id' in el &&
        typeof (el as { action_id: unknown }).action_id === 'string'
      ) {
        ids.push((el as { action_id: string }).action_id)
      }
    }
  }
  return ids
}

function findOpenButton(blocks: Record<string, unknown>[]) {
  for (const block of blocks) {
    if (block.type !== 'actions' || !Array.isArray(block.elements)) continue
    for (const el of block.elements) {
      if (
        el &&
        typeof el === 'object' &&
        (el as { type?: string }).type === 'button'
      ) {
        return el as {
          type: string
          text?: { text?: string }
          url?: string
          action_id?: string
        }
      }
    }
  }
  return undefined
}

function hasAmountField(blocks: Record<string, unknown>[]): boolean {
  for (const block of blocks) {
    if (!Array.isArray(block.fields)) continue
    for (const field of block.fields) {
      if (
        field &&
        typeof field === 'object' &&
        typeof (field as { text?: unknown }).text === 'string' &&
        (field as { text: string }).text.includes('*Amount*')
      ) {
        return true
      }
    }
  }
  return false
}

describe('buildExpenseUnfurl', () => {
  it('builds an ok expense card with FairPay header, Amount, and Open in FairPay', () => {
    const dto: ExpensePreviewDTO = {
      kind: 'expense',
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      title: 'Team lunch',
      amount: 150_000,
      currency: 'VND',
      groupName: 'Office',
      expenseDate: '2026-03-01',
      settlementStatus: 'open',
      openUrl: OPEN_URL,
      status: 'ok',
    }

    const unfurl = buildExpenseUnfurl(dto)
    const header = unfurl.blocks.find((b) => b.type === 'header') as
      | { text?: { text?: string } }
      | undefined

    expect(header?.text?.text).toBe('FairPay')
    expect(hasAmountField(unfurl.blocks)).toBe(true)

    const button = findOpenButton(unfurl.blocks)
    expect(button?.text?.text).toBe('Open in FairPay')
    expect(button?.url).toBe(OPEN_URL)
    expect(button?.action_id).toBe('fairpay_open')
    expect(collectActionIds(unfurl.blocks)).toEqual(['fairpay_open'])
  })

  it('builds a limited not_found card without mutation action_ids', () => {
    const dto: ExpensePreviewDTO = {
      kind: 'expense',
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      title: 'FairPay Expense',
      amount: 0,
      currency: 'VND',
      groupName: null,
      expenseDate: null,
      settlementStatus: 'unknown',
      openUrl: OPEN_URL,
      status: 'not_found',
    }

    const unfurl = buildExpenseUnfurl(dto)
    expect(unfurl.blocks.length).toBeLessThanOrEqual(3)
    expect(unfurl.fallback).toContain('not found')
    expect(collectActionIds(unfurl.blocks)).toEqual(['fairpay_open'])
    expect(hasAmountField(unfurl.blocks)).toBe(false)
  })
})

describe('buildGroupUnfurl / buildShareUnfurl', () => {
  it('only exposes fairpay_open action_id on group cards', () => {
    const dto: GroupPreviewDTO = {
      kind: 'group',
      id: '11111111-2222-3333-4444-555555555555',
      title: 'Roommates',
      memberCount: 3,
      openUrl: 'https://long-pay.vercel.app/groups/show/11111111-2222-3333-4444-555555555555',
      status: 'ok',
    }

    const unfurl = buildShareUnfurl(dto)
    expect(collectActionIds(unfurl.blocks)).toEqual(['fairpay_open'])
    expect(buildGroupUnfurl(dto).blocks).toEqual(unfurl.blocks)
  })
})
