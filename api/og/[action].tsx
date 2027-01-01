import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { ImageResponse } from '@vercel/og'
import type { CSSProperties } from 'react'
import sharp from 'sharp'

import { homeCard, type OgCardModel, type OgPerson, type OgRow } from '../_lib/og-card-model.js'
import { loadOgCard, loadReminderPeople, type OgKind } from '../_lib/og-data.js'
import { parseOgLang, type OgLang } from '../_lib/og-format.js'
import { loadAttachment, loadAvatar } from '../_lib/og-photos.js'
import { faceSize, FACE_TOP, reminderCard, reminderSheetSvg, TAB_LEAN, TAB_LENGTH, type ReminderCard, type ReminderTab } from '../_lib/og-reminder.js'
import { CARD_HEIGHT, CARD_WIDTH, groundSvg, iconTileSvg, paperDefs, randomFrom, sheetSvg, slipsSvg, TOOTH_DEPTH, type Slip } from '../_lib/og-sheet.js'

// The drawing lives in this file, not in _lib: Vercel leaves a .tsx module out of
// the function when it is imported from another one.

const INK = '#17302E'
const MUTED = '#506461'
const RED = '#C2352B'
const TEAL = '#00716F'
const AMBER = '#A35200'
const TONES = { owed: RED, settled: TEAL, neutral: INK }
/** People without a photo: soft paper colours, as in the app. */
const FACES = [['#D6E9FF', '#1F4FA3'], ['#FFE3D3', '#A83C0C'], ['#EBDDFF', '#6A2FA0'], ['#CFF3E8', '#00615F'], ['#FFDDE6', '#A52A57']]

/** The receipt: what it says on top, a strip to tear off below. */
const PAPER = { x: 80, width: 1040, top: 130, split: 376, bottom: 556 }
const STRIP = PAPER.bottom - PAPER.split
const THUMBNAIL = 46
const PRINT = { width: 190, height: 226 }

const ASSETS = path.join(process.cwd(), 'api/_lib/og-assets')

const png = (data: Buffer) => `data:image/png;base64,${data.toString('base64')}`

async function readAssets() {
  // Written out one by one so the deploy step can see which files to ship.
  const [bold, heavy, logo, open, happy, worry, hands, trio, paid] = await Promise.all([
    readFile(path.join(ASSETS, 'google-sans-flex-700.ttf')),
    readFile(path.join(ASSETS, 'google-sans-flex-800.ttf')),
    readFile(path.join(ASSETS, 'logo.png')),
    readFile(path.join(ASSETS, 'peek-open.png')),
    readFile(path.join(ASSETS, 'peek-happy.png')),
    readFile(path.join(ASSETS, 'peek-worry.png')),
    readFile(path.join(ASSETS, 'hands.png')),
    readFile(path.join(ASSETS, 'trio.png')),
    readFile(path.join(ASSETS, 'paid.png')),
  ])
  const font = { name: 'Google Sans Flex', style: 'normal' as const }
  return {
    fonts: [
      { ...font, data: bold, weight: 700 as const },
      { ...font, data: heavy, weight: 800 as const },
    ],
    logo: png(logo),
    art: { open: png(open), happy: png(happy), worry: png(worry), hands: png(hands), trio: png(trio), paid: png(paid) },
  }
}

type Art = Awaited<ReturnType<typeof readAssets>>['art']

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

function Avatar({ person, photo, logo, size, index, style }: {
  person: OgPerson
  photo: string | null
  logo: string
  size: number
  index: number
  style?: CSSProperties
}) {
  const box = size + 12
  const frame: CSSProperties = person.you
    ? { border: `5px dashed ${TEAL}`, background: '#F1FAF7' }
    : { background: '#fff', boxShadow: '0 5px 16px rgba(4,33,31,.24)' }
  const [soft, strong] = person.more ? ['#DFE9E7', MUTED] : FACES[index % FACES.length]
  const initial = person.more ? person.name : [...person.name][0]?.toUpperCase() ?? '?'
  return (
    <div style={{ display: 'flex', position: 'relative', flexShrink: 0, width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center', ...frame, ...style }}>
      {person.you ? (
        <div style={{ display: 'flex', fontSize: size * 0.24, fontWeight: 700, color: TEAL }}>{person.name}</div>
      ) : person.logo ? (
        <img src={logo} width={size * 0.7} height={size * 0.7} />
      ) : photo ? (
        <img src={photo} width={size} height={size} style={{ borderRadius: size / 2 }} />
      ) : (
        <div style={{ display: 'flex', width: size, height: size, borderRadius: size / 2, background: soft, color: strong, fontSize: size * (initial.length > 2 ? 0.36 : 0.46), fontWeight: 800, alignItems: 'center', justifyContent: 'center' }}>
          {initial}
        </div>
      )}
      {person.paid && !person.more ? <Tick size={size * 0.38} style={{ right: -6, bottom: -4 }} /> : null}
    </div>
  )
}

/** One line that is cut with "…" instead of running over. */
function Line({ text, width, max, min, style }: { text: string; width: number; max: number; min: number; style?: CSSProperties }) {
  return (
    <div style={{ display: 'block', lineClamp: 1, maxWidth: width, textAlign: 'center', fontSize: fitSize(text, width, max, min), fontWeight: 700, letterSpacing: -0.6, lineHeight: 1.2, ...style }}>{text}</div>
  )
}

const tile = (icon: NonNullable<OgCardModel['icon']>, ink: OgCardModel['ink'], size: number) => (
  <img src={svgUri(iconTileSvg(icon, ink, size))} width={size} height={size} style={{ flexShrink: 0 }} />
)

/** What was bought and what it costs, as printed on a receipt. */
function PrintedRow({ row, photo, ink }: { row: OgRow; photo: string | null; ink: OgCardModel['ink'] }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', width: 860, height: 52 }}>
      {photo ? (
        <img src={photo} width={THUMBNAIL} height={THUMBNAIL} style={{ borderRadius: 12 }} />
      ) : row.icon ? tile(row.icon, ink, THUMBNAIL) : <div style={{ display: 'flex', width: THUMBNAIL }} />}
      <Line text={row.label} width={540} max={35} min={29} style={{ textAlign: 'left', marginLeft: 16 }} />
      <div style={{ display: 'flex', flexGrow: 1, margin: '12px 16px 0', borderBottom: '4px dashed #D5E3E0' }} />
      <div style={{ display: 'flex', fontSize: 35, fontWeight: 800, letterSpacing: -0.5 }}>{row.amount}</div>
    </div>
  )
}

/** The attached photo, like a print laid on the receipt. */
function Print({ src, style }: { src: string; style: CSSProperties }) {
  return (
    <div style={at({ width: PRINT.width + 16, height: PRINT.height + 16, padding: 8, borderRadius: 18, background: '#fff', boxShadow: '0 8px 22px rgba(4,33,31,.34)', ...style })}>
      <img src={src} width={PRINT.width} height={PRINT.height} style={{ borderRadius: 11 }} />
    </div>
  )
}

/** The receipt looking over the edge of the sheet. Its face says how things stand. */
function Peek({ card, art }: { card: OgCardModel; art: Art }) {
  if (card.crowd) return <img src={art.trio} width={400} height={133} style={{ position: 'absolute', left: 400, top: PAPER.top - 131 }} />
  const width = 190
  const height = Math.round((width * 236) / 360)
  const left = (CARD_WIDTH - width) / 2
  const mood = card.icon === 'broken' ? 'worry' : card.tone === 'settled' ? 'happy' : 'open'
  return <img src={art[mood]} width={width} height={height} style={{ position: 'absolute', left, top: PAPER.top - height + 4 }} />
}

const Hands = ({ art }: { art: Art }) => (
  <img src={art.hands} width={250} height={56} style={{ position: 'absolute', left: (CARD_WIDTH - 250) / 2, top: PAPER.top - 20 }} />
)

/** How the receipt is cut: whole once paid, with a loose strip for whatever is still owed. */
function cutSheet(card: OgCardModel) {
  const { x, width, top, split, bottom } = PAPER
  const random = randomFrom(card.id)
  const lean = () => (random() < 0.5 ? -1 : 1) * (0.9 + random() * 0.7)
  const whole: Slip = { x, y: top, width, height: bottom - top, top: true, teeth: true }
  const body: Slip = { x, y: top, width, height: split - top, top: true }
  if (card.strips) {
    const tab = width / card.people.length
    const paid = card.people.filter((person) => person.paid).length
    const kept = { x, y: split, width: tab * paid }
    const loose = card.people.slice(paid).map((_, i): Slip => ({
      x: kept.x + kept.width + i * tab + 6, y: split + 13, width: tab - 12, height: STRIP - 10, rotate: lean() * Math.min(1, 300 / tab), teeth: true,
    }))
    if (loose.length === 0) return { tab, slips: [whole], perforations: [kept] }
    return {
      tab,
      slips: [body, ...(paid ? [{ ...kept, height: STRIP, teeth: true }] : []), ...loose],
      perforations: paid ? [kept] : [],
    }
  }
  if (card.tone === 'owed') {
    return { tab: 0, slips: [body, { x, y: split + 13, width, height: STRIP - 8, rotate: lean() * 0.5, teeth: true }], perforations: [] }
  }
  return { tab: 0, slips: [whole], perforations: [{ x, y: split, width }] }
}

/** Two faces with the words between them, or one face, or none. */
function Body({ card, photos, logo }: { card: OgCardModel; photos: Photos; logo: string }) {
  const { people, strips, tone } = card
  const pair = !strips && people.length === 2
  const solo = !strips && people.length === 1
  const print = Boolean(strips && photos.print)
  const width = pair ? 600 : solo ? 690 : print ? 620 : 940
  const size = pair ? 148 : 170
  const words = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width }}>
      <Line text={card.top} width={width} max={46} min={34} style={{ color: tone === 'neutral' && !strips ? MUTED : INK }} />
      <div style={{ display: 'block', lineClamp: 1, maxWidth: width, textAlign: 'center', fontSize: fitSize(card.headline, width, strips ? 98 : 112, 44), fontWeight: 800, letterSpacing: -3, lineHeight: 1.14, color: TONES[tone] }}>{card.headline}</div>
      {strips ? <Line text={card.sub} width={width} max={36} min={27} style={{ color: card.subOwed ? RED : TEAL }} /> : card.rows ? <Line text={card.sub} width={width} max={32} min={26} style={{ color: MUTED }} /> : null}
    </div>
  )
  const face = (i: number) => <Avatar person={people[i]} photo={photos.people[i]} logo={logo} size={size} index={i} />
  return (
    <div style={at({ left: PAPER.x + (print ? 250 : 40), top: PAPER.top + (strips ? 24 : 30), width: print ? 620 : PAPER.width - 80, height: PAPER.split - PAPER.top - (strips ? 42 : 34), alignItems: 'center', justifyContent: pair ? 'space-between' : 'center' })}>
      {pair || solo ? face(0) : null}
      {solo ? <div style={{ display: 'flex', width: 30 }} /> : null}
      {words}
      {pair ? face(1) : null}
    </div>
  )
}

/** The lower part: who owes what, which expenses, or what it was for. */
function Strip({ card, photos, logo, art, tab }: { card: OgCardModel; photos: Photos; logo: string; art: Art; tab: number }) {
  const { people, strips, rows, icon, ink } = card
  if (strips) {
    return (
      <div style={{ display: 'flex' }}>
        {people.map((person, i) => (
      <div key={i} style={at({ left: PAPER.x + i * tab, top: PAPER.split + (person.paid ? 18 : 24), width: tab, flexDirection: 'column', alignItems: 'center' })}>
        <Avatar person={person} photo={photos.people[i]} logo={logo} size={78} index={i} />
        {person.more ? null : <Line text={person.name} width={tab - 26} max={29} min={22} style={{ marginTop: 5, color: person.paid ? MUTED : INK }} />}
        {person.owes ? <Line text={person.owes} width={tab - 18} max={Math.min(29, fitSize(person.owes, tab - 40, 29))} min={12} style={{ fontWeight: 800, color: RED, marginTop: person.more ? 5 : -3 }} /> : null}
      </div>
        ))}
      </div>
    )
  }
  const area: CSSProperties = { left: PAPER.x, top: PAPER.split + 10, width: PAPER.width, height: STRIP, alignItems: 'center', justifyContent: 'center' }
  if (rows) {
    return (
      <div style={at({ ...area, flexDirection: 'column' })}>
        {rows.map((row, i) => <PrintedRow key={i} row={row} photo={photos.rows[i]} ink={ink} />)}
      </div>
    )
  }
  const picture = icon === 'broken' ? null : card.tone === 'settled' && people.length === 2 && !people.some((person) => person.you)
    ? <img src={art.paid} width={138} height={138} />
    : icon && !photos.print ? tile(icon, ink, 112) : null
  const left = photos.print ? PRINT.width + 50 : 0
  return (
    <div style={at({ ...area, paddingLeft: left })}>
      {picture}
      <Line text={card.sub} width={picture ? 760 : left ? 700 : 940} max={54} min={36} style={{ marginLeft: picture ? 26 : 0, letterSpacing: -1 }} />
    </div>
  )
}

function Card({ card, photos, logo, art }: { card: OgCardModel; photos: Photos; logo: string; art: Art }) {
  const { slips, perforations, tab } = cutSheet(card)
  const footer: CSSProperties = { top: PAPER.bottom + TOOTH_DEPTH + 10, height: 40, alignItems: 'center', color: '#fff', fontSize: 26, fontWeight: 700 }
  return (
    <div style={{ display: 'flex', position: 'relative', width: CARD_WIDTH, height: CARD_HEIGHT, overflow: 'hidden', fontFamily: 'Google Sans Flex', color: INK }}>
      <img src={svgUri(sheetSvg(card.ink, [], []))} width={CARD_WIDTH} height={CARD_HEIGHT} style={{ position: 'absolute', left: 0, top: 0 }} />
      <Peek card={card} art={art} />
      <img src={svgUri(sheetSvg(null, slips, perforations))} width={CARD_WIDTH} height={CARD_HEIGHT} style={{ position: 'absolute', left: 0, top: 0 }} />
      {card.crowd ? null : <Hands art={art} />}
      <Body card={card} photos={photos} logo={logo} />
      <Strip card={card} photos={photos} logo={logo} art={art} tab={tab} />
      {photos.print ? (
        <Print src={photos.print} style={card.strips ? { left: 104, top: 112, transform: 'rotate(-4deg)' } : { left: 130, top: 340, transform: 'rotate(-4deg) scale(.8)' }} />
      ) : null}
      <div style={at({ ...footer, left: PAPER.x })}>
        <img src={logo} width={38} height={38} />
        <span style={{ marginLeft: 10 }}>FairPay</span>
      </div>
      {card.date ? <div style={at({ ...footer, right: CARD_WIDTH - PAPER.x - PAPER.width })}>{card.date}</div> : null}
    </div>
  )
}

const toJpeg = (picture: ArrayBuffer) => sharp(Buffer.from(picture)).jpeg({ quality: 88, chromaSubsampling: '4:4:4' }).toBuffer()

/** Draws a card as a JPEG: about a third of the PNG, well under what chat apps accept. */
export async function renderOgCard(card: OgCardModel): Promise<Buffer> {
  const [{ fonts, logo, art }, print, rows, people] = await Promise.all([
    (assets ??= readAssets()),
    card.rows ? null : loadAttachment(card.photoPath, PRINT.width * 2, PRINT.height * 2),
    Promise.all((card.rows ?? []).map((row) => loadAttachment(row.photoPath, THUMBNAIL * 2, THUMBNAIL * 2))),
    Promise.all(card.people.map((person) => loadAvatar(person.avatarUrl, 256))),
  ])
  return toJpeg(
    await new ImageResponse(<Card card={card} photos={{ print, rows, people }} logo={logo} art={art} />, { width: CARD_WIDTH, height: CARD_HEIGHT, fonts }).arrayBuffer(),
  )
}

/** At most two letters or digits, so the picture can never carry a message. */
const initials = (value: string | undefined) =>
  [...(value ?? '').normalize('NFC')].filter((char) => /[\p{L}\p{N}]/u.test(char)).slice(0, 2).join('').toUpperCase() || '?'

/** Two people and the receipt between them, for emails. No amount, so it cannot go stale. */
export async function renderPair(a: string | undefined, b: string | undefined): Promise<Buffer> {
  const [width, height] = [1240, 370]
  const names = [initials(a), initials(b)]
  const { fonts, art } = await (assets ??= readAssets())
  const slip: Slip = { x: 90, y: 150, width: width - 180, height: 150, top: true, teeth: true }
  const sheet = (content: string) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>${paperDefs('teal')}</defs>${content}</svg>`)
  return toJpeg(
    await new ImageResponse(
      <div style={{ display: 'flex', position: 'relative', width, height, fontFamily: 'Google Sans Flex' }}>
        <img src={sheet(`<g transform="scale(1.04 1)">${groundSvg(height)}</g>`)} width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} />
        <img src={art.open} width={230} height={151} style={{ position: 'absolute', left: (width - 230) / 2, top: 4 }} />
        <img src={sheet(slipsSvg([slip]))} width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} />
        <img src={art.hands} width={300} height={67} style={{ position: 'absolute', left: (width - 300) / 2, top: 126 }} />
        {names.map((name, i) => (
          <div key={i} style={at({ left: i ? 880 : 200, top: 102, width: 164, height: 164, borderRadius: 82, border: '8px solid #fff', background: FACES[i ? 1 : 3][0], color: FACES[i ? 1 : 3][1], boxShadow: '0 5px 16px rgba(4,33,31,.24)', fontSize: 58, fontWeight: 800, alignItems: 'center', justifyContent: 'center' })}>
            {name}
          </div>
        ))}
        <div style={at({ left: 400, top: 226, width: 440, borderTop: '6px dashed #C9DAD6' })} />
      </div>,
      { width, height, fonts },
    ).arrayBuffer(),
  )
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
        <div style={{ display: 'flex', width: face, height: face, borderRadius: face / 2, background: tab.more ? '#DFE9E7' : FACES[index % FACES.length][0], color: tab.more ? MUTED : FACES[index % FACES.length][1], fontSize: face * 0.44, fontWeight: 800, alignItems: 'center', justifyContent: 'center' }}>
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
  const [{ fonts, logo, art }, photos] = await Promise.all([
    (assets ??= readAssets()),
    Promise.all(tabs.map((tab) => (tab.state === 'paid' ? null : loadAvatar(tab.avatarUrl, 168)))),
  ])
  const text: CSSProperties = { left: sheet.x, width: sheet.width, justifyContent: 'center' }
  const headline = fitSize(card.headline, sheet.width - 70, 92)
  const settled = tabs.every((tab) => tab.state === 'paid')
  const oneRow = tabs.every((tab) => !tab.up)
  const picture = await new ImageResponse(
    <div style={{ display: 'flex', position: 'relative', width: CARD_WIDTH, height, color: INK, fontFamily: 'Google Sans Flex', overflow: 'hidden' }}>
      <img src={svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${height}"><defs>${paperDefs('teal')}</defs>${groundSvg(height)}</svg>`)} width={CARD_WIDTH} height={height} style={{ position: 'absolute', left: 0, top: 0 }} />
      <div style={at({ left: 0, top: 0, width: CARD_WIDTH, height, transform: 'rotate(-1.2deg)' })}>
        <img src={svgUri(reminderSheetSvg(card, photos))} width={CARD_WIDTH} height={height} style={{ position: 'absolute', left: 0, top: 0 }} />
        {oneRow ? <img src={art[settled ? 'happy' : 'open']} width={166} height={109} style={{ position: 'absolute', left: 517, top: sheet.y - 108 }} /> : null}
        {tabs.map((tab, i) => (
          <Tab key={i} tab={tab} waitingText={lang === 'vi' ? 'chờ xác nhận' : 'to confirm'} hasPhoto={Boolean(photos[i])} base={tab.up ? sheet.y : sheet.y + sheet.height} length={length} index={i} />
        ))}
        <div style={at({ ...text, top: sheet.y + sheet.height / 2 - 28 - headline * 0.62, fontSize: headline, fontWeight: 800, letterSpacing: -headline * 0.03, lineHeight: 1.2, color: settled ? TEAL : INK })}>{card.headline}</div>
        <div style={at({ ...text, top: sheet.y + sheet.height / 2 + 28, fontSize: fitSize(card.sub, sheet.width - 90, 38), fontWeight: 700, color: MUTED })}>{card.sub}</div>
      </div>
      <div style={at({ left: 36, bottom: 22, alignItems: 'center' })}>
        <img src={logo} width={34} height={34} />
        <span style={{ fontSize: 25, fontWeight: 700, marginLeft: 9, color: '#fff' }}>FairPay</span>
      </div>
      <div style={at({ right: 38, bottom: 24, fontSize: 25, fontWeight: 700, color: '#fff' })}>{card.updated}</div>
    </div>,
    { width: CARD_WIDTH, height, fonts },
  ).arrayBuffer()
  return toJpeg(picture)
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
  const draw = async () => {
    if (kind === 'reminder') {
      const people = await loadReminderPeople(param('t'))
      return people ? renderReminder(reminderCard(people, lang), lang) : renderOgCard(homeCard(lang))
    }
    const id = HANDLERS[kind as OgKind](param)
    return renderOgCard(await loadOgCard({ kind: kind as OgKind, id, viewerId: param('viewer_id') ?? param('user_id') }, lang))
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
