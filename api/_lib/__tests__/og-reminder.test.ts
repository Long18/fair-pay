// @vitest-environment node
import sharp from 'sharp'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderReminder } from '../../og/[action]'
import { reminderCard, reminderSheetSvg, type ReminderPerson } from '../og-reminder'

const person = (name: string, state: ReminderPerson['state'] = 'owes'): ReminderPerson => ({ name, state, avatar_url: null })
const crowd = (count: number, state: ReminderPerson['state'] = 'owes') => Array.from({ length: count }, (_, i) => person(`Bạn ${i}`, state))

describe('reminderCard', () => {
  it('counts someone waiting for an answer apart from those who still owe', () => {
    const card = reminderCard([person('Trần Minh'), person('Lê Hà', 'paid'), person('Đỗ Linh', 'waiting')], 'vi')
    expect(card.headline).toBe('Còn 1 người chưa trả')
    expect(card.sub).toBe('1/3 người đã trả · 1 người chờ xác nhận')
    expect(card.tabs.map((tab) => tab.name)).toEqual(['Minh', 'Hà', 'Linh'])
  })

  it('says it is settled only when everyone has paid', () => {
    expect(reminderCard(crowd(3, 'paid'), 'vi').headline).toBe('Sạch nợ')
    expect(reminderCard([...crowd(2, 'paid'), person('Linh', 'waiting')], 'vi').headline).toBe('Chờ xác nhận 1 người')
    expect(reminderCard([person('Alex')], 'en').headline).toBe('1 person still owes')
  })

  it('folds a long list and keeps a tab for whoever still owes', () => {
    const card = reminderCard([...crowd(12, 'paid'), ...crowd(8)], 'vi')
    expect(card.tabs).toHaveLength(16)
    expect(card.tabs.filter((tab) => tab.state === 'owes')).toHaveLength(8)
    expect(card.tabs[15]).toMatchObject({ name: '+5', more: true })
    expect(card.sub).toContain('12/20')
  })

  it('shows Vietnam time', () => {
    expect(reminderCard(crowd(1), 'vi', new Date('2026-12-31T18:05:00Z')).updated).toBe('Cập nhật 01:05 · 01/01')
  })

  it('leaves out the photo of someone who has paid', () => {
    const card = reminderCard([person('Minh'), person('Hà', 'paid')], 'vi')
    const svg = reminderSheetSvg(card, ['data:a', 'data:b'])
    expect(svg).toContain('data:a')
    expect(svg).not.toContain('data:b')
  })
})

describe('renderReminder', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('draws the photos, also when the first download fails', async () => {
    const red = await sharp({ create: { width: 90, height: 90, channels: 3, background: '#f00' } }).webp().toBuffer()
    const fetch = vi.fn().mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(new Response(new Uint8Array(red)))
    vi.stubGlobal('fetch', fetch)
    const image = await renderReminder(reminderCard([{ ...person('Minh'), avatar_url: 'https://example.com/a' }], 'vi'), 'vi')
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(await sharp(image).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 })
    const face = await sharp(await sharp(image).extract({ left: 590, top: 400, width: 20, height: 20 }).toBuffer()).stats()
    expect(face.channels[0].mean).toBeGreaterThan(220)
    expect(face.channels[1].mean).toBeLessThan(40)
  }, 20_000)
})
