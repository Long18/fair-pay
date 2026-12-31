import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { ImageResponse } from '@vercel/og'
import type { CSSProperties } from 'react'
import sharp from 'sharp'

import { homeCard, type OgCardModel, type OgPerson, type OgRow } from '../_lib/og-card-model.js'
import { loadOgCard, loadReminderPeople, type OgKind } from '../_lib/og-data.js'
import { parseOgLang, type OgLang } from '../_lib/og-format.js'
import { OG_ICONS } from '../_lib/og-icons.js'
import { loadAttachment, loadAvatar } from '../_lib/og-photos.js'
import { faceSize, FACE_TOP, reminderCard, reminderSheetSvg, TAB_LEAN, TAB_LENGTH, type ReminderCard, type ReminderTab } from '../_lib/og-reminder.js'
import { CARD_HEIGHT, CARD_WIDTH, SHEET_OVERHANG, sheetSvg } from '../_lib/og-sheet.js'

// The drawing lives in this file, not in _lib: Vercel leaves a .tsx module out of
// the function when it is imported from another one.

const PAPER = '#EDF2F1'
const INK = '#17302E'
const MUTED = '#506461'
const RED = '#C2352B'
const TEAL = '#00716F'
const INITIAL_COLORS = ['#1F5E8C', '#8A4B14', '#6A3F92', '#00716F', '#97324B']
const AMBER = '#A35200'
const TONES = { owed: RED, settled: TEAL, neutral: INK }

const THUMBNAIL = 48
const PRINT_WIDTH = 276

const ASSETS = path.join(process.cwd(), 'api/_lib/og-assets')

async function readAssets() {
  // Written out one by one so the deploy step can see which files to ship.
  const [bold, heavy, logo] = await Promise.all([
    readFile(path.join(ASSETS, 'google-sans-flex-700.ttf')),
    readFile(path.join(ASSETS, 'google-sans-flex-800.ttf')),
    readFile(path.join(ASSETS, 'logo.png')),
  ])
  const font = { name: 'Google Sans Flex', style: 'normal' as const }
  return {
    fonts: [
      { ...font, data: bold, weight: 700 as const },
      { ...font, data: heavy, weight: 800 as const },
    ],
    logo: `data:image/png;base64,${logo.toString('base64')}`,
  }
}

let assets: ReturnType<typeof readAssets> | undefined

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

const at = (style: CSSProperties): CSSProperties => ({ position: 'absolute', display: 'flex', ...style })

/** Rough text width in ems, on the generous side, to pick a size that fits on one line. */
function widthInEms(text: string): number {
  let width = 0
  for (const char of text) {
    if (/[.,ilI ]/.test(char)) width += 0.28
    else if (/[0-9]/.test(char)) width += 0.6
    else if (/[mwMW]/.test(char)) width += 0.9
    else if ((char.codePointAt(0) ?? 0) > 0x2000) width += 1
    else width += char === char.toLowerCase() ? 0.57 : 0.7
  }
  return width
}

const fitSize = (text: string, width: number, max: number, min = 0) =>
  Math.max(min, Math.min(max, Math.floor(width / widthInEms(text))))

interface Photos {
  print: string | null
  rows: Array<string | null>
  people: Array<string | null>
}

function Tick({ size, style }: { size: number; style: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ position: 'absolute', ...style }}>
      <circle cx="12" cy="12" r="12" fill="#fff" />
      <circle cx="12" cy="12" r="10" fill={TEAL} />
      <path d="M7.3 12.4l3.2 3.2 6.2-6.6" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function Avatar({ person, photo, logo, x, y, size, index }: {
  person: OgPerson
  photo: string | null
  logo: string
  x: number
  y: number
  size: number
  index: number
}) {
  const ring = 7
  const box = size + ring * 2
  const frame: CSSProperties = person.you
    ? { border: `5px dashed ${TEAL}`, background: PAPER }
    : { background: '#fff', boxShadow: '0 4px 14px rgba(10,42,40,.25)' }
  const initial = person.more ? person.name : [...person.name][0]?.toUpperCase() ?? '?'
  return (
    <div style={at({ left: x - box / 2, top: y - box / 2, width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center', ...frame })}>
      {person.you ? (
        <div style={{ display: 'flex', fontSize: size * 0.24, fontWeight: 700, color: TEAL }}>{person.name}</div>
      ) : person.logo ? (
        <img src={logo} width={size * 0.66} height={size * 0.66} />
      ) : photo ? (
        <img src={photo} width={size} height={size} style={{ borderRadius: size / 2 }} />
      ) : (
        <div style={{ display: 'flex', width: size, height: size, borderRadius: size / 2, background: INITIAL_COLORS[index % INITIAL_COLORS.length], color: '#fff', fontSize: size * (initial.length > 2 ? 0.36 : 0.46), fontWeight: 800, alignItems: 'center', justifyContent: 'center' }}>
          {initial}
        </div>
      )}
      {person.paid && !person.more ? (
        <Tick size={size * 0.36} style={{ right: -2, bottom: -2 }} />
      ) : null}
    </div>
  )
}

/** What was bought on the left piece, what it costs on the right one. */
function SheetRow({ row, photo, top }: { row: OgRow; photo: string | null; top: number }) {
  const half = CARD_WIDTH / 2 - 56
  const text: CSSProperties = { color: '#fff', fontSize: 38, fontWeight: 700, letterSpacing: -0.5 }
  const labelWidth = 440
  return (
    <div style={{ display: 'flex' }}>
      <div style={at({ left: 0, top, width: half, height: 52, justifyContent: 'flex-end', alignItems: 'center', transform: 'rotate(-2deg)' })}>
        {photo ? (
          <img src={photo} width={THUMBNAIL} height={THUMBNAIL} style={{ borderRadius: 8, marginRight: 14 }} />
        ) : row.icon ? (
          <img
            src={svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${OG_ICONS[row.icon]}</svg>`)}
            width={40}
            height={40}
            style={{ marginRight: 14 }}
          />
        ) : null}
        <div style={{ ...text, display: 'block', lineClamp: 1, maxWidth: labelWidth, fontSize: fitSize(row.label, labelWidth, 38, 30) }}>{row.label}</div>
      </div>
      <div style={at({ ...text, left: CARD_WIDTH / 2 + 56, top, width: half, height: 52, alignItems: 'center', transform: 'rotate(2deg)' })}>
        {row.amount}
      </div>
    </div>
  )
}

function layout(card: OgCardModel) {
  const { people, tears, named, rows } = card
  const count = people.length
  const height = rows ? 292 : named ? 262 : 282
  const size = named ? (count > 5 ? 96 : 112) : rows ? 124 : 158
  const avatarY = height - (rows ? 18 : named ? 16 : 34)

  const pitch = Math.min(300, CARD_WIDTH / Math.max(count, 1))
  const center = CARD_WIDTH / 2
  const cuts = tears.map((after) => (named ? center + (after - count / 2) * pitch : center))
  const avatarX = people.map((_, i) => {
    if (!named) return count === 1 ? center : center + (i ? 1 : -1) * (tears.length ? 178 : size * 0.42)
    const x = center + (i - (count - 1) / 2) * pitch
    // Everyone moves along with the piece of paper behind them.
    if (tears.length === 1) return x + (i < tears[0] ? -20 : 20)
    return x + (tears.filter((after) => after <= i).length - tears.length / 2) * 26
  })
  return { height, size, avatarY, avatarX, cuts, pitch, textTop: avatarY + size / 2 + (named ? 44 : 12) }
}

function Card({ card, photos, logo }: { card: OgCardModel; photos: Photos; logo: string }) {
  const { height, size, avatarY, avatarX, cuts, pitch, textTop } = layout(card)
  const { rows, named, people } = card
  const sheet = sheetSvg({
    id: card.id,
    ink: card.ink,
    height,
    cuts,
    icon: rows ? undefined : card.icon,
    iconTop: named ? 42 : cuts.length ? 22 : 4,
    iconScale: named ? 5.5 : 7.2,
    photo: photos.print,
    quiet: Boolean(rows),
  })
  const headlineSize = fitSize(card.headline, named ? 640 : 760, card.tone === 'settled' && !named ? 104 : named ? 108 : 122, 44)
  return (
    <div style={{ display: 'flex', position: 'relative', width: CARD_WIDTH, height: CARD_HEIGHT, overflow: 'hidden', fontFamily: 'Google Sans Flex', background: PAPER, color: INK }}>
      <img src={svgUri(sheet)} width={CARD_WIDTH} height={height + SHEET_OVERHANG} style={{ position: 'absolute', left: 0, top: 0 }} />
      {rows?.map((row, i) => (
        <SheetRow key={i} row={row} photo={photos.rows[i]} top={(rows.length < 3 ? 56 : 30) + i * 54} />
      ))}
      {people.map((person, i) => (
        <div key={i} style={{ display: 'flex' }}>
          <Avatar person={person} photo={photos.people[i]} logo={logo} x={avatarX[i]} y={avatarY} size={size} index={i} />
          {named && !person.more ? (
            <div style={at({ left: avatarX[i] - pitch / 2, top: avatarY + size / 2 + 9, width: pitch, justifyContent: 'center' })}>
              <div style={{ display: 'block', lineClamp: 1, maxWidth: pitch - 12, textAlign: 'center', fontSize: 28, fontWeight: 700, color: person.paid ? MUTED : INK }}>{person.name}</div>
            </div>
          ) : null}
        </div>
      ))}
      <div style={at({ left: 0, top: textTop, width: CARD_WIDTH, height: CARD_HEIGHT - textTop - 22, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' })}>
        <div style={{ display: 'block', lineClamp: 1, maxWidth: 1080, textAlign: 'center', fontSize: fitSize(card.top, named ? 1080 : 640, named ? 46 : 56, 38), fontWeight: 700, letterSpacing: -1, lineHeight: 1.2 }}>{card.top}</div>
        <div style={{ display: 'block', lineClamp: 1, maxWidth: 1120, textAlign: 'center', fontSize: headlineSize, fontWeight: 800, letterSpacing: -headlineSize * 0.032, lineHeight: named ? 1.12 : 1.18, color: TONES[card.tone] }}>{card.headline}</div>
        <div style={{ display: 'block', lineClamp: 1, maxWidth: 860, textAlign: 'center', fontSize: fitSize(card.sub, 860, 40, 32), fontWeight: 700, letterSpacing: -0.5, lineHeight: 1.25, color: card.subOwed ? RED : INK }}>{card.sub}</div>
      </div>
      <div style={at({ left: 36, bottom: 28, alignItems: 'center' })}>
        <img src={logo} width={38} height={38} />
        <span style={{ fontSize: 25, fontWeight: 700, marginLeft: 9, color: MUTED }}>FairPay</span>
      </div>
      {card.date ? <div style={at({ right: 38, bottom: 33, fontSize: 25, fontWeight: 700, color: MUTED })}>{card.date}</div> : null}
    </div>
  )
}

/** Draws a card as a JPEG: about a third of the PNG, well under what chat apps accept. */
export async function renderOgCard(card: OgCardModel): Promise<Buffer> {
  const { height, size } = layout(card)
  const [{ fonts, logo }, print, rows, people] = await Promise.all([
    (assets ??= readAssets()),
    card.rows ? null : loadAttachment(card.photoPath, PRINT_WIDTH * 2, (height + 40) * 2),
    Promise.all((card.rows ?? []).map((row) => loadAttachment(row.photoPath, THUMBNAIL * 2, THUMBNAIL * 2))),
    Promise.all(card.people.map((person) => loadAvatar(person.avatarUrl, Math.round(size * 1.5)))),
  ])
  const png = await new ImageResponse(<Card card={card} photos={{ print, rows, people }} logo={logo} />, {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fonts,
  }).arrayBuffer()
  return sharp(Buffer.from(png)).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer()
}

/** At most two letters or digits, so the picture can never carry a message. */
const initials = (value: string | undefined) =>
  [...(value ?? '').normalize('NFC')].filter((char) => /[\p{L}\p{N}]/u.test(char)).slice(0, 2).join('').toUpperCase() || '?'

/** The torn sheet of a debt between two people, for emails. No amount, so it cannot go stale. */
export async function renderPair(a: string | undefined, b: string | undefined): Promise<Buffer> {
  const width = CARD_WIDTH + 40
  const sheetHeight = 300
  const height = sheetHeight + SHEET_OVERHANG
  const names = [initials(a), initials(b)]
  // The same tear for the same two people
  const sheet = sheetSvg({ id: names.join('-'), ink: 'teal', height: sheetHeight, cuts: [600], iconTop: 0, iconScale: 0 })
  const { fonts } = await (assets ??= readAssets())
  const png = await new ImageResponse(
    <div style={{ display: 'flex', position: 'relative', width, height, background: PAPER, fontFamily: 'Google Sans Flex' }}>
      <img
        src={svgUri(sheet.replace(/width="\d+"/, `width="${width}" viewBox="-20 0 ${width} ${height}"`))}
        width={width}
        height={height}
        style={{ position: 'absolute', left: 0, top: 0 }}
      />
      {names.map((name, i) => (
        <div key={i} style={at({ left: (i ? 910 : 290) + 20 - 82, top: 160 - 82, width: 164, height: 164, borderRadius: 82, border: '10px solid #fff', background: '#D8ECE8', color: TEAL, fontSize: 56, fontWeight: 700, alignItems: 'center', justifyContent: 'center' })}>
          {name}
        </div>
      ))}
    </div>,
    { width, height, fonts },
  ).arrayBuffer()
  return sharp(Buffer.from(png)).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer()
}

/** One tab of the reminder sheet: a face and a name, or a tick where it was torn off. */
function Tab({ tab, waitingText, hasPhoto, base, length, index }: { tab: ReminderTab; waitingText: string; hasPhoto: boolean; base: number; length: number; index: number }) {
  const { x, width, up, state } = tab
  if (state === 'paid') return <Tick size={42} style={{ left: x + width / 2 - 21, top: base + (up ? -53 : 11) }} />
  const face = faceSize(tab)
  const waiting = state === 'waiting'
  const label = width - 14
  return (
    <div
      style={at({
        left: x, top: up ? base - length : base, width, height: length, paddingTop: FACE_TOP, flexDirection: 'column', alignItems: 'center',
        ...(waiting ? { transform: `rotate(${up ? TAB_LEAN : -TAB_LEAN}deg)`, transformOrigin: `${width - 3}px ${up ? length : 0}px` } : {}),
      })}
    >
      {hasPhoto ? (
        <div style={{ display: 'flex', width: face, height: face }} />
      ) : (
        <div style={{ display: 'flex', width: face, height: face, borderRadius: face / 2, background: tab.more ? MUTED : INITIAL_COLORS[index % INITIAL_COLORS.length], color: '#fff', fontSize: face * 0.44, fontWeight: 800, alignItems: 'center', justifyContent: 'center' }}>
          {tab.more ? tab.name : [...tab.name][0]?.toUpperCase() ?? '?'}
        </div>
      )}
      {tab.more ? null : (
        <div style={{ display: 'block', lineClamp: 1, maxWidth: label, marginTop: waiting ? 2 : 8, textAlign: 'center', fontSize: fitSize(tab.name, label * 0.88, 38, 24), fontWeight: 700, lineHeight: 1.2 }}>{tab.name}</div>
      )}
      {waiting ? <div style={{ display: 'flex', fontSize: Math.min(25, width / 7.4), fontWeight: 700, lineHeight: 1.15, color: AMBER }}>{waitingText}</div> : null}
    </div>
  )
}

/** The picture in a Slack reminder. Shows names and faces only: a whole channel sees it. */
export async function renderReminder(card: ReminderCard, lang: OgLang): Promise<Buffer> {
  const { sheet, tabs, height } = card
  const length = tabs.some((tab) => tab.up) ? TAB_LENGTH.two : TAB_LENGTH.one
  const [{ fonts, logo }, photos] = await Promise.all([
    (assets ??= readAssets()),
    Promise.all(tabs.map((tab) => (tab.state === 'paid' ? null : loadAvatar(tab.avatarUrl, 168)))),
  ])
  const text: CSSProperties = { left: sheet.x, width: sheet.width, justifyContent: 'center', color: '#fff' }
  const headline = fitSize(card.headline, sheet.width - 70, 92)
  const png = await new ImageResponse(
    <div style={{ display: 'flex', position: 'relative', width: CARD_WIDTH, height, background: PAPER, color: INK, fontFamily: 'Google Sans Flex', overflow: 'hidden' }}>
      <div style={at({ left: 0, top: 0, width: CARD_WIDTH, height, transform: 'rotate(-1.2deg)' })}>
        <img src={svgUri(reminderSheetSvg(card, photos))} width={CARD_WIDTH} height={height} style={{ position: 'absolute', left: 0, top: 0 }} />
        {tabs.map((tab, i) => (
          <Tab key={i} tab={tab} waitingText={lang === 'vi' ? 'chờ xác nhận' : 'to confirm'} hasPhoto={Boolean(photos[i])} base={tab.up ? sheet.y : sheet.y + sheet.height} length={length} index={i} />
        ))}
        <div style={at({ ...text, top: sheet.y + sheet.height / 2 - 28 - headline * 0.62, fontSize: headline, fontWeight: 800, letterSpacing: -headline * 0.03, lineHeight: 1.2 })}>{card.headline}</div>
        <div style={at({ ...text, top: sheet.y + sheet.height / 2 + 28, fontSize: fitSize(card.sub, sheet.width - 90, 38), fontWeight: 700 })}>{card.sub}</div>
      </div>
      <div style={at({ left: 36, bottom: 22, alignItems: 'center' })}>
        <img src={logo} width={34} height={34} />
        <span style={{ fontSize: 25, fontWeight: 700, marginLeft: 9, color: MUTED }}>FairPay</span>
      </div>
      <div style={at({ right: 38, bottom: 24, fontSize: 25, fontWeight: 700, color: MUTED })}>{card.updated}</div>
    </div>,
    { width: CARD_WIDTH, height, fonts },
  ).arrayBuffer()
  return sharp(Buffer.from(png)).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer()
}

type ReadParam = (name: string) => string | undefined
type ReadId = (param: ReadParam) => string | undefined

/** Every kind of card, and which query parameter says what it is about. */
const HANDLERS: Record<OgKind, ReadId> = {
  expense: (param) => param('id') ?? param('expense_id'),
  debt: (param) => param('counterparty_id') ?? param('id'),
  group: (param) => param('id'),
  friend: (param) => param('id'),
  profile: (param) => param('id'),
  invite: (param) => param('code'),
  home: () => undefined,
}

/**
 * Preview pictures for shared links, such as /api/og/expense?id=…&lang=en.
 * Runs on Node, not edge, because attached photos have to be converted first.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).send('Method not allowed')

  const param: ReadParam = (name) => {
    const value = req.query[name]
    return (Array.isArray(value) ? value[0] : value) || undefined
  }
  const kind = param('action') ?? ''
  if (kind === 'pair') {
    const picture = await renderPair(param('a'), param('b'))
    res.setHeader('Content-Type', 'image/jpeg')
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    return res.status(200).send(picture)
  }
  if (kind !== 'reminder' && !Object.keys(HANDLERS).includes(kind)) return res.status(404).send('Not found')

  const lang = parseOgLang(param('lang'))
  const target = {
    kind: kind as OgKind,
    id: HANDLERS[kind as OgKind](param),
    viewerId: param('viewer_id') ?? param('user_id'),
  }
  const draw = async () => {
    if (kind === 'reminder') {
      const people = await loadReminderPeople(param('t'))
      return people ? renderReminder(reminderCard(people, lang), lang) : renderOgCard(homeCard(lang))
    }
    return renderOgCard(await loadOgCard(target, lang))
  }
  const image = await draw().catch((error) => {
    console.error(`[og] ${kind} card failed:`, error)
    return renderOgCard(homeCard(lang))
  })

  res.setHeader('Content-Type', 'image/jpeg')
  // Slack keeps a picture for 30 minutes when told not to store it, and longer when allowed to.
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0')
  res.setHeader('CDN-Cache-Control', 'no-store')
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store')
  return res.status(200).send(image)
}
