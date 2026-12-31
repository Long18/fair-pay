import { displayNames } from './og-card-model.js'
import type { OgLang } from './og-format.js'
import { CARD_WIDTH, INKS, linePath, randomFrom, ribbon, rosette, type Point } from './og-sheet.js'

/**
 * The picture of a Slack reminder: a sheet with one tear-off tab per person who
 * owes. A tab is torn off once the money is confirmed.
 */

export interface ReminderPerson {
  name: string | null
  avatar_url: string | null
  state: 'owes' | 'waiting' | 'paid'
}

export interface ReminderTab {
  name: string
  avatarUrl: string | null
  state: ReminderPerson['state']
  /** "+4": people who did not fit. */
  more?: boolean
  x: number
  width: number
  /** Hangs above the sheet instead of below it. */
  up: boolean
}

export interface ReminderCard {
  height: number
  sheet: { x: number; y: number; width: number; height: number }
  tabs: ReminderTab[]
  headline: string
  sub: string
  updated: string
}

const ONE_ROW = 7
const MAX_TABS = 16
export const TAB_LENGTH = { one: 202, two: 214 }
/** How far a tab leans while its payment waits for an answer. */
export const TAB_LEAN = 4

const ORDER = { owes: 0, waiting: 1, paid: 2 }

export function reminderCard(people: ReminderPerson[], lang: OgLang, now = new Date()): ReminderCard {
  const vi = lang === 'vi'
  const names = displayNames(people.map((person) => person.name || (vi ? 'Khách' : 'Guest')))
  let shown: Array<Pick<ReminderTab, 'name' | 'avatarUrl' | 'state' | 'more'>> = people.map((person, i) => ({
    name: names[i], avatarUrl: person.avatar_url, state: person.state,
  }))
  if (shown.length > MAX_TABS) {
    // Whoever still owes keeps a tab of their own.
    const sorted = [...shown].sort((a, b) => ORDER[a.state] - ORDER[b.state])
    const rest = sorted.slice(MAX_TABS - 1)
    shown = [...sorted.slice(0, MAX_TABS - 1), { name: `+${rest.length}`, avatarUrl: null, state: rest[0].state, more: true }]
  }

  const two = shown.length > ONE_ROW
  const below = two ? Math.ceil(shown.length / 2) : shown.length
  const width = Math.min(1120, Math.max(two ? 940 : 760, below * 165))
  const x = (CARD_WIDTH - width) / 2
  const tabs = shown.map((tab, i): ReminderTab => {
    const up = i >= below
    const tabWidth = width / (up ? shown.length - below : below)
    return { ...tab, up, width: tabWidth, x: x + (up ? i - below : i) * tabWidth }
  })

  const total = people.length
  const owing = people.filter((person) => person.state === 'owes').length
  const waiting = people.filter((person) => person.state === 'waiting').length
  const paid = total - owing - waiting
  const persons = (count: number) => (vi ? `${count} người` : count === 1 ? '1 person' : `${count} people`)

  let headline: string
  let sub: string
  if (paid === total) {
    headline = vi ? 'Sạch nợ' : 'All settled'
    sub = vi ? (total === 1 ? 'Đã trả xong' : `Cả ${total} người đã trả xong`) : total === 1 ? 'Paid in full' : `All ${total} people have paid`
  } else {
    headline = owing > 0
      ? vi ? `Còn ${owing} người chưa trả` : `${persons(owing)} still ${owing === 1 ? 'owes' : 'owe'}`
      : vi ? `Chờ xác nhận ${waiting} người` : `${persons(waiting)} to confirm`
    sub = [
      paid > 0 ? (vi ? `${paid}/${total} người đã trả` : `${paid} of ${total} paid`) : vi ? `${total} người trong danh sách` : `${persons(total)} on the list`,
      owing > 0 && waiting > 0 ? (vi ? `${waiting} người chờ xác nhận` : `${waiting} to confirm`) : '',
    ].filter(Boolean).join(' · ')
  }

  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh', ...options }).format(now)
  const time = part({ hour: '2-digit', minute: '2-digit', hour12: false })
  const day = part({ day: '2-digit', month: '2-digit' }).replace('-', '/')
  return {
    height: two ? 900 : 630,
    sheet: { x, y: two ? 290 : 36, width, height: two ? 320 : 302 },
    tabs,
    headline,
    sub,
    updated: vi ? `Cập nhật ${time} · ${day}` : `Updated ${time} · ${day}`,
  }
}

export const FACE_TOP = 16

export const faceSize = (tab: ReminderTab) => Math.min(112, tab.width * 0.66)

/**
 * Paper, tabs, torn edges and photos; words are laid on top. The photos are in
 * here because the card renderer cuts the edge off round pictures it has to turn.
 */
export function reminderSheetSvg({ height, sheet, tabs }: ReminderCard, photos: Array<string | null>): string {
  const { x, y, width } = sheet
  const bottom = y + sheet.height
  const length = tabs.some((tab) => tab.up) ? TAB_LENGTH.two : TAB_LENGTH.one
  const [paper, lineA, lineB] = INKS.teal
  const random = randomFrom(`reminder${tabs.length}`)

  const faces: string[] = []
  const pieces = tabs.map((tab, i) => {
    const base = tab.up ? y : bottom
    const away = tab.up ? -1 : 1
    const wobble = randomFrom(`${tab.name}${i}`)
    let points: Point[]
    if (tab.state === 'paid') {
      const steps = Math.max(6, Math.round(tab.width / 11))
      points = [[tab.x, base - away * 3]]
      for (let step = 0; step <= steps; step++) points.push([tab.x + (step * tab.width) / steps, base + away * (16 + wobble() * 20)])
      points.push([tab.x + tab.width, base - away * 3])
    } else {
      const [left, right] = [tab.x + 3, tab.x + tab.width - 3]
      points = [
        [left, base - away * 3], [left + wobble() * 3, base + (away * length) / 2], [left, base + away * length],
        [right, base + away * (length - 2 + wobble() * 5)], [right - wobble() * 3, base + (away * length) / 2], [right, base - away * 3],
      ]
    }
    const lean = tab.state === 'waiting' ? ` transform="rotate(${-away * TAB_LEAN} ${tab.x + tab.width - 3} ${base})"` : ''
    if (photos[i] && tab.state !== 'paid') {
      const size = faceSize(tab)
      const [cx, cy] = [tab.x + tab.width / 2, (tab.up ? base - length : base) + FACE_TOP + size / 2]
      faces.push(
        `<g${lean}><clipPath id="face${i}"><circle cx="${cx}" cy="${cy}" r="${size / 2}"/></clipPath>`
        + `<image href="${photos[i]}" x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}" clip-path="url(#face${i})"/></g>`,
      )
    }
    return `<path d="${linePath(points, true)}"${lean}/>`
  }).join('')

  const middle = (y + bottom) / 2
  const cut = (at: number) => `<path d="M${x} ${at}h${width}"/>`
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${height}" viewBox="0 0 ${CARD_WIDTH} ${height}">`,
    `<defs><linearGradient id="ink" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${lineA}"/><stop offset=".5" stop-color="${lineB}"/><stop offset="1" stop-color="${lineA}"/></linearGradient>`,
    '<filter id="blur" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="9"/></filter>',
    `<clipPath id="sheet"><rect x="${x}" y="${y}" width="${width}" height="${sheet.height}"/></clipPath></defs>`,
    `<g fill="#0A2A28" opacity=".26" filter="url(#blur)" transform="translate(0 9)"><rect x="${x}" y="${y}" width="${width}" height="${sheet.height}"/>${pieces}</g>`,
    `<g fill="#fff">${pieces}</g>`,
    ...faces,
    `<g clip-path="url(#sheet)"><rect x="${x}" y="${y}" width="${width}" height="${sheet.height}" fill="${paper}"/><g fill="none" stroke="url(#ink)" stroke-width="1.4">`,
    `<path opacity=".32" d="${ribbon(random, y + 40, 64, 8)}${ribbon(random, bottom - 40, 60, 8)}"/>`,
    `<path opacity=".5" d="${rosette(random, x + 30, middle, 150, 10)}${rosette(random, x + width - 30, middle, 150, 10)}"/>`,
    `<path opacity=".2" d="${rosette(random, CARD_WIDTH / 2, middle, 230, 12)}"/></g></g>`,
    `<g stroke="#fff" stroke-width="3" stroke-dasharray="9 9" opacity=".75">${cut(bottom - 9)}${tabs.some((tab) => tab.up) ? cut(y + 9) : ''}</g>`,
    '</svg>',
  ].join('')
}
