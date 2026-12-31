import type { OgIcon, OgInk } from './og-card-model.js'
import { OG_ICONS } from './og-icons.js'

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

/** Paper colour, then the two colours the pattern lines fade between. */
export const INKS: Record<OgInk, [paper: string, lineA: string, lineB: string]> = {
  orange: ['#B8430F', '#FFC27A', '#FF9A6E'],
  blue: ['#1F4FA3', '#8CC4FF', '#9BA8FF'],
  cyan: ['#0B6A8A', '#7FE0F0', '#8FC0FF'],
  violet: ['#6A2FA0', '#E3A6FF', '#A9A0FF'],
  teal: ['#00716F', '#8FF0D8', '#7FD0F0'],
  green: ['#2C6E2F', '#B4EE9A', '#8FE0B8'],
  amber: ['#865600', '#FFD979', '#FFBE7A'],
  rose: ['#A52A57', '#FFB3CC', '#FFB09A'],
  indigo: ['#3E3D9C', '#B3B8FF', '#9AD0FF'],
  grey: ['#52636B', '#C9D6DA', '#C9D6DA'],
}

export type Point = [x: number, y: number]

export interface OgSheet {
  id: string
  ink: OgInk
  height: number
  /** x of every tear. */
  cuts: number[]
  icon?: OgIcon
  iconTop: number
  iconScale: number
  /** Data URI of the attached photo. */
  photo?: string | null
  /** Softer lines, moved down, for text on top. */
  quiet?: boolean
}

/** Always the same numbers for the same link, so its pattern and tear never change. */
export function randomFrom(seed: string): () => number {
  let h = 2166136261
  for (const char of seed) h = Math.imul(h ^ char.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

export function linePath(points: Point[], close = false): string {
  return `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`
}

/** Woven ribbon: lines that share an envelope and cross where it narrows. */
export function ribbon(random: () => number, y: number, amplitude: number, count: number): string {
  const slow = 2 + Math.floor(random() * 3)
  const fast = slow + 2 + Math.floor(random() * 4)
  const phase = random() * 2 * Math.PI
  let path = ''
  for (let i = 0; i < count; i++) {
    const points: Point[] = []
    for (let x = -10; x <= CARD_WIDTH + 10; x += 10) {
      const u = (x / CARD_WIDTH) * 2 * Math.PI
      const envelope = amplitude * (0.55 + 0.45 * Math.cos((u * slow) / 2 + phase))
      points.push([
        x,
        y + envelope * Math.sin(u * fast + (i / count) * 2 * Math.PI) + amplitude * 0.35 * Math.sin(u * slow + phase),
      ])
    }
    path += linePath(points)
  }
  return path
}

/** Rosette: one petal curve, turned a little at a time in both directions. */
export function rosette(random: () => number, cx: number, cy: number, radius: number, turns: number): string {
  const petals = 7 + Math.floor(random() * 6)
  const depth = 0.13 + random() * 0.1
  const half = Math.ceil(turns / 2)
  const steps = petals * 18
  let path = ''
  for (let i = 0; i < half; i++) {
    for (const side of [1, -1]) {
      const size = radius * (1 - (0.62 * i) / half)
      const phase = ((side * (i + 0.5)) / half) * Math.PI * 0.9
      const points: Point[] = []
      for (let step = 0; step < steps; step++) {
        const angle = (step / steps) * 2 * Math.PI
        const r = size * (1 - depth + depth * Math.cos(petals * angle + phase))
        points.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)])
      }
      path += linePath(points, true)
    }
  }
  return path
}

function pattern({ id, ink, height, quiet }: OgSheet): string {
  const [paper, lineA, lineB] = INKS[ink]
  const random = randomFrom(`${id}p`)
  const strength = quiet ? 0.5 : 1
  const cy = quiet ? 150 : 112
  return [
    `<linearGradient id="ink" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${lineA}"/><stop offset=".5" stop-color="${lineB}"/><stop offset="1" stop-color="${lineA}"/></linearGradient>`,
    `<rect x="-90" y="-60" width="${CARD_WIDTH + 180}" height="${height + 120}" fill="${paper}"/>`,
    '<g fill="none" stroke="url(#ink)" stroke-width="1.4">',
    `<g opacity="${0.5 * strength}"><path d="${ribbon(random, 70, 80, 9)}"/><path d="${ribbon(random, height - 50, 70, 8)}"/></g>`,
    `<g opacity="${0.75 * strength}"><path d="${rosette(random, 600, cy, 235, 14)}"/><path d="${rosette(random, 110, cy + 10, 150, 10)}"/><path d="${rosette(random, 1090, cy + 10, 150, 10)}"/></g>`,
    '</g>',
  ].join('')
}

interface Piece {
  left?: Point[]
  right?: Point[]
  dx: number
  dy: number
  rotate: number
  pivot: number
}

/** Both sides of a tear share one ragged edge, so the pieces visibly belong together. */
function tear({ id, cuts, height }: OgSheet): Piece[] {
  const random = randomFrom(id)
  const edges = cuts.map((x) => {
    const edge: Point[] = []
    const lean = (random() - 0.5) * 36
    let drift = 0
    for (let y = -60; y <= height + 40; y += 11) {
      drift = drift * 0.6 + (random() - 0.5) * 17
      edge.push([x + lean * (y / height - 0.5) + drift, y])
    }
    return edge
  })
  const count = edges.length
  return Array.from({ length: count + 1 }, (_, i) => {
    const pivot = ((cuts[i - 1] ?? 0) + (cuts[i] ?? CARD_WIDTH)) / 2
    const piece = { left: edges[i - 1], right: edges[i], pivot }
    if (count === 0) return { ...piece, dx: 0, dy: 0, rotate: 0 }
    if (count === 1) return { ...piece, dx: (i - 0.5) * 62, dy: 0, rotate: i ? 2 : -2 }
    const hang = i === 0 ? { dy: 0, rotate: 0 } : i % 2 ? { dy: 10, rotate: 1.2 } : { dy: -2, rotate: -1 }
    return { ...piece, dx: (i - count / 2) * 26, ...hang }
  })
}

/** Outline of a piece; `rim` widens it unevenly into the white fibre of torn paper. */
function outline({ left, right }: Piece, height: number, rim: number): string {
  const wobble = (i: number) => (rim ? rim * (1 + 0.35 * Math.sin(i * 1.9)) : 0)
  const bottom = height + rim * 1.2
  const side = (edge: Point[] | undefined, fallbackX: number, direction: 1 | -1): Point[] => {
    const points: Point[] = edge
      ? edge.map(([x, y], i) => [x + direction * wobble(i), y])
      : [[fallbackX, -60], [fallbackX, height + 40]]
    return [...points.filter(([, y]) => y <= bottom), [points[points.length - 1][0], bottom]]
  }
  return linePath([...side(right, CARD_WIDTH + 80, 1), ...side(left, -80, -1).reverse()], true)
}

function cover({ photo, icon, height, iconTop, iconScale }: OgSheet): string {
  if (photo) {
    return `<g transform="rotate(-3 600 100)"><rect x="452" y="-30" width="296" height="${height + 60}" fill="#fff"/><image href="${photo}" x="462" y="4" width="276" height="${height + 40}" preserveAspectRatio="xMidYMin slice"/></g>`
  }
  if (!icon) return ''
  return `<g transform="translate(${CARD_WIDTH / 2 - 12 * iconScale} ${iconTop}) scale(${iconScale})" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${OG_ICONS[icon]}</g>`
}

/** Room under the sheet for its shadow and tilt. */
export const SHEET_OVERHANG = 70

export function sheetSvg(sheet: OgSheet): string {
  const { height } = sheet
  const pieces = tear(sheet)
  const print = pattern(sheet) + cover(sheet)
  const clips = pieces.map((piece, i) => `<clipPath id="piece${i}"><path d="${outline(piece, height, 0)}"/></clipPath>`)
  const drawn = pieces.map((piece, i) => {
    const paper = outline(piece, height, 7)
    return [
      `<g transform="translate(${piece.dx} ${piece.dy}) rotate(${piece.rotate} ${piece.pivot} 0)">`,
      `<path d="${paper}" transform="translate(0 7)" fill="#0A2A28" opacity=".28" filter="url(#blur)"/>`,
      `<path d="${paper}" fill="#fff"/>`,
      `<g clip-path="url(#piece${i})">${print}</g></g>`,
    ].join('')
  })
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${height + SHEET_OVERHANG}">`,
    '<defs><filter id="blur" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="9"/></filter>',
    ...clips,
    '</defs>',
    ...drawn,
    '</svg>',
  ].join('')
}
