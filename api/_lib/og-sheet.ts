import type { OgIcon, OgInk } from './og-card-model.js'
import { OG_ICONS } from './og-icons.js'

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

/** The ground behind the paper: lit from above, and dark enough below for white text. */
export const GROUNDS: Record<OgInk, [top: string, bottom: string]> = {
  orange: ['#FF9C6B', '#B8430F'],
  blue: ['#6FB0FF', '#1F4FA3'],
  cyan: ['#45C6DE', '#0B6A8A'],
  violet: ['#BC8FF7', '#6A2FA0'],
  teal: ['#1FD3B5', '#00716F'],
  green: ['#74CF72', '#2C6E2F'],
  amber: ['#FFC648', '#8F5800'],
  rose: ['#FF93B1', '#A52A57'],
  indigo: ['#9391F7', '#3E3D9C'],
  grey: ['#9FB3B8', '#4A5B62'],
}

export type Point = [x: number, y: number]

/** Always the same numbers for the same link, so its paper never changes. */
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

/** One piece of the receipt, in card coordinates. */
export interface Slip {
  x: number
  y: number
  width: number
  height: number
  /** Torn off: turned a little around its own middle. */
  rotate?: number
  /** Round corners on top; only the first piece has them. */
  top?: boolean
  /** Zigzag edge at the bottom; otherwise it ends where the next piece begins. */
  teeth?: boolean
}

const TOOTH = 26
export const TOOTH_DEPTH = 15

function slipPath({ x, y, width, height, top, teeth }: Slip): string {
  const r = top ? 30 : 5
  const right = x + width
  const bottom = y + height
  const count = Math.max(3, Math.round(width / TOOTH))
  const step = width / count
  const edge = teeth
    ? Array.from({ length: count }, (_, i) => {
        const from = right - i * step
        return `L${(from - step / 2).toFixed(1)} ${bottom + TOOTH_DEPTH}L${(from - step).toFixed(1)} ${bottom}`
      }).join('')
    : `L${x} ${bottom}`
  return `M${x} ${y + r}Q${x} ${y} ${x + r} ${y}H${right - r}Q${right} ${y} ${right} ${y + r}V${bottom}${edge}Z`
}

/** Shared by every picture: the shadow, the paper's shading and the ground. */
export function paperDefs(ink: OgInk): string {
  const [top, bottom] = GROUNDS[ink]
  return [
    `<linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`,
    '<linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#EAF5F2"/></linearGradient>',
    '<filter id="blur" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="11"/></filter>',
  ].join('')
}

/** Flat colour with two soft bubbles, as on the app icon's tile. */
export function groundSvg(height: number): string {
  return [
    `<rect width="${CARD_WIDTH}" height="${height}" fill="url(#ground)"/>`,
    `<circle cx="70" cy="${height - 120}" r="190" fill="#fff" opacity=".09"/><circle cx="1130" cy="110" r="150" fill="#fff" opacity=".12"/>`,
  ].join('')
}

/** Shadows go first, so no piece darkens the one it is still attached to. */
export function slipsSvg(slips: Slip[]): string {
  const drawn = slips.map((slip) => ({
    path: slipPath(slip),
    turn: slip.rotate ? ` transform="rotate(${slip.rotate} ${slip.x + slip.width / 2} ${slip.y + slip.height / 2})"` : '',
  }))
  return [
    ...drawn.map(({ path, turn }) => `<g${turn}><path d="${path}" transform="translate(0 10)" fill="#04211F" opacity=".3" filter="url(#blur)"/></g>`),
    ...drawn.map(({ path, turn }) => `<g${turn}><path d="${path}" fill="url(#paper)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></g>`),
  ].join('')
}

/** Where a piece tears off but is still attached: a dashed line, as in the app. */
const perforation = (y: number, x: number, width: number) =>
  `<path d="M${x + 22} ${y}H${x + width - 22}" stroke="#B9CFCA" stroke-width="4" stroke-dasharray="2 13" stroke-linecap="round"/>`

/** `ink` is the colour behind the paper; null leaves it see-through. */
export function sheetSvg(ink: OgInk | null, slips: Slip[], perforations: Array<Pick<Slip, 'x' | 'y' | 'width'>>): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}"><defs>${paperDefs(ink ?? 'teal')}</defs>`,
    ink ? groundSvg(CARD_HEIGHT) : '',
    slipsSvg(slips),
    ...perforations.map(({ x, y, width }) => perforation(y, x, width)),
    '</svg>',
  ].join('')
}

/** A category picture on a tile shaped and lit like the app icon. */
export function iconTileSvg(icon: OgIcon, ink: OgInk, size: number): string {
  const [top, bottom] = GROUNDS[ink]
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">`,
    `<defs><linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>`,
    '<rect width="48" height="48" rx="15" fill="url(#tile)"/>',
    `<g transform="translate(10 10) scale(1.167)" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${OG_ICONS[icon]}</g></svg>`,
  ].join('')
}
