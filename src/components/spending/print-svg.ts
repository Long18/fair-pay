import type { OgInk } from "../../../api/_lib/og-card-model";
import { linePath, randomFrom, type Point } from "../../../api/_lib/og-sheet";

const WIDTH = 1200;
const HEIGHT = 420;

/** Paper colour, then the two colours the pattern lines fade between. */
const INKS: Record<OgInk, [paper: string, lineA: string, lineB: string]> = {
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

/** Woven ribbon: lines that share an envelope and cross where it narrows. */
function ribbon(random: () => number, y: number, amplitude: number, count: number): string {
  const slow = 2 + Math.floor(random() * 3)
  const fast = slow + 2 + Math.floor(random() * 4)
  const phase = random() * 2 * Math.PI
  let path = ''
  for (let i = 0; i < count; i++) {
    const points: Point[] = []
    for (let x = -10; x <= WIDTH + 10; x += 10) {
      const u = (x / WIDTH) * 2 * Math.PI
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
function rosette(random: () => number, cx: number, cy: number, radius: number, turns: number): string {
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

/** Printed paper in a category's colour: fine lines woven over a plain ground. */
export function printSvg(ink: OgInk): string {
  const [paper, lineA, lineB] = INKS[ink]
  const random = randomFrom(`chi-${ink}p`)
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="490">`,
    '<defs><filter id="blur" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="9"/></filter>',
    `<linearGradient id="ink" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${lineA}"/><stop offset=".5" stop-color="${lineB}"/><stop offset="1" stop-color="${lineA}"/></linearGradient><clipPath id="sheet"><rect width="${WIDTH}" height="${HEIGHT}"/></clipPath></defs>`,
    `<path d="M-90 -60H1290V428.4H-90Z" transform="translate(0 7)" fill="#0A2A28" opacity=".28" filter="url(#blur)"/>`,
    `<path d="M-90 -60H1290V428.4H-90Z" fill="#fff"/><path d="M-90 -60H1290V${HEIGHT}H-90Z" fill="${paper}"/>`,
    '<g clip-path="url(#sheet)" fill="none" stroke="url(#ink)" stroke-width="1.4">',
    `<g opacity=".5"><path d="${ribbon(random, 70, 80, 9)}"/><path d="${ribbon(random, HEIGHT - 50, 70, 8)}"/></g>`,
    `<g opacity=".75"><path d="${rosette(random, 600, 112, 235, 14)}"/><path d="${rosette(random, 110, 122, 150, 10)}"/><path d="${rosette(random, 1090, 122, 150, 10)}"/></g>`,
    '</g></svg>',
  ].join('')
}
