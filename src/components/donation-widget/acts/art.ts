/** Line drawings for the balloon's acts. Constant markup only: nothing typed by a person ever goes in here. */
export type Lang = "vi" | "en";

const path = (d: string, fill: string, stroke = "", width = 0) =>
  `<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"` : ""}/>`;
const label = (x: number, y: number, size: number, fill: string, text: string) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${fill}">${text}</text>`;

/** Things on the end of the string. They hang from 0,0 and are about 40 units wide. */
export const HANGING = {
  ring: (l: Lang) =>
    `<circle cy="10" r="10" fill="none" stroke="#F0A51B" stroke-width="5"/>${path("M-5 3a9 9 0 0 1 8-2", "none", "#FFE9A6", 2.5)}<g transform="translate(-13 -29)">${path("M24 27h72q4 0 4 4v20l-6.7 5-6.7-5-6.7 5-6.7-5-6.7 5-6.7-5-6.7 5-6.7-5-6.7 5-6.7-5-6.7 5-6.6-5V31q0-4 4-4Z", "#FFF8E7", "#E3C98D", 1)}${label(60, 44, 13, "#7A3019", l === "vi" ? "Đừng kéo" : "Don’t pull")}</g>`,
  gift: () =>
    `<rect x="-17" y="8" width="34" height="28" rx="5" fill="#1AA596"/><rect x="-20" y="4" width="40" height="11" rx="4" fill="#2BC4AE"/><rect x="-4" y="4" width="8" height="32" fill="#FFD45C"/>${path("M0 4C-16-10-20 6 0 4C16-10 20 6 0 4Z", "none", "#FFD45C", 4)}`,
  letter: () =>
    `<rect x="-22" y="2" width="44" height="30" rx="5" fill="#FFF8E7" stroke="#E3C98D"/>${path("M-20 5L0 20L20 5", "none", "#E3C98D", 2.5)}<circle cy="19" r="6" fill="#E5481D"/>`,
  key: () => `<circle cy="9" r="8" fill="none" stroke="#F0A51B" stroke-width="5"/>${path("M0 18V39M0 30H8M0 38H10", "none", "#F0A51B", 5)}`,
  cup: () =>
    `${path("M-13 6H13L10 36Q9 39 6 39H-6Q-9 39-10 36Z", "#fff", "#D9C2A8", 1.5)}<rect x="-16" y="1" width="32" height="7" rx="3.5" fill="#7A3019"/><rect x="-12.5" y="15" width="25" height="12" fill="#C98B5B"/>`,
  bell: () => `${path("M0 2C13 2 13 16 16 27H-16C-13 16-13 2 0 2Z", "#FFD45C", "#E09A10", 1.5)}<circle cy="30" r="5" fill="#B85F00"/>`,
  sign: (l: Lang) =>
    `${path("M0 0L-20 12M0 0L20 12", "none", "#B92F0E", 2)}<rect x="-30" y="12" width="60" height="24" rx="5" fill="#0E6E66"/>${label(0, 29, 13, "#fff", l === "vi" ? "Mở cửa" : "Open")}`,
  coin: () =>
    `<g class="balloon-flip"><circle cy="16" r="16" fill="#F8B023"/><circle cy="16" r="12" fill="none" stroke="#FFE88C" stroke-width="2.5"/>${label(0, 22, 16, "#8A4B00", "₫")}</g>`,
  button: (l: Lang) =>
    `<rect x="-31" y="20" width="62" height="17" rx="5" fill="#33413F"/>${path("M-13 20V12Q-13 4 0 4T13 12V20Z", "#E5281D")}${path("M-7 10Q-4 7 1 7", "none", "#FF9A8A", 2.5)}${label(0, 32, 11, "#fff", l === "vi" ? "Đừng bấm" : "Don’t press")}`,
  plane: () =>
    `${path("M-26 14L26 0L6 30L-2 19Z", "#fff", "#BFD3D0", 1.5)}${path("M26 0L-2 19L-4 30L4 22", "#DCE9E7", "#BFD3D0", 1.5)}`,
  lamp: () =>
    `${path("M-4 0H4V7H-4Z", "#8AA09D")}<circle cy="20" r="14" fill="#FFE88C"/><circle cy="20" r="20" fill="#FFE88C" opacity=".35"/>${path("M-5 20L-2 15L2 24L5 18", "none", "#C07400", 2)}`,
  dot: () => `<circle cy="9" r="3" fill="#B92F0E"/>`,
  map: () =>
    `<rect x="-24" y="2" width="48" height="32" rx="3" fill="#F6E3B8" stroke="#D1AE6B"/>${path("M-16 26Q-10 10 0 18T12 12", "none", "#8A5A1C", 2)}${path("M10 7L17 14M17 7L10 14", "none", "#E5281D", 3)}`,
};

/** Things it puts on, in the balloon's 320 box. They keep off the picture (centre 160,132, radius 80) where they can. */
export const WORN = {
  party: `<g transform="rotate(-14 160 24)">${path("M160-62L198 32Q160 44 122 32Z", "#3CCBA4")}${path("M147-28L172-32M136 4L186-6", "none", "#FFD45C", 9)}<circle cx="160" cy="-62" r="13" fill="#FF7A52"/></g>`,
  tophat: `<g transform="rotate(10 160 24)"><path d="M122-50H198L192 26H128Z" fill="#24302F"/><rect x="126" y="2" width="68" height="16" fill="#E5481D"/><rect x="98" y="20" width="124" height="15" rx="7" fill="#24302F"/></g>`,
  scarf: `${path("M92 222Q160 262 228 222L236 246Q160 290 84 246Z", "#3D7BE0")}${path("M196 250L230 318L196 312Z", "#2763C4")}${path("M112 236L108 252M146 246L144 264M182 245L186 263", "none", "#fff", 7)}`,
  glasses: `<g class="balloon-drop">${path("M84 92H152L146 130Q142 144 118 144T90 126ZM168 92H236L230 126Q226 144 202 144T174 130Z", "#16201F")}${path("M150 100Q160 92 170 100M84 96L56 104M236 96L264 104", "none", "#16201F", 8)}${path("M98 104L112 104M182 104L196 104", "none", "#fff", 5)}</g>`,
  detective: `${path("M84 44Q90-34 160-34T236 44Q160 20 84 44Z", "#A8743C")}${path("M70 48Q160 14 250 48Q160 62 70 48Z", "#8A5A2B")}${path("M118 20Q160 8 202 20", "none", "#5E3A17", 12)}`,
  cape: `${path("M100 214C50 236 10 290-34 262C0 320 120 330 176 246Z", "#E5281D")}${path("M100 214C70 244 40 270 6 276", "none", "#B3150D", 5)}`,
  phones: `${path("M62 132C50-10 270-10 258 132", "none", "#24302F", 15)}<rect x="36" y="104" width="34" height="66" rx="16" fill="#9C6CE8"/><rect x="250" y="104" width="34" height="66" rx="16" fill="#9C6CE8"/>`,
  crown: `${path("M108 30L98-36L132-6L160-46L188-6L222-36L212 30Q160 14 108 30Z", "#F8B023", "#DB8B08", 4)}<circle cx="160" cy="2" r="9" fill="#E5281D"/>`,
  chef: path("M116 28V-4C78-6 84-58 126-50C140-80 182-80 196-50C238-58 242-6 204-4V28Q160 16 116 28Z", "#fff", "#C9D8D5", 4),
  plaster: `<g transform="rotate(28 228 64)"><rect x="196" y="50" width="64" height="26" rx="13" fill="#F2C79B" stroke="#CF9A66" stroke-width="2"/><rect x="216" y="53" width="24" height="20" fill="#FBE3CB"/></g>`,
};

const svg = (w: number, h: number, width: number, body: string) => `<svg viewBox="0 0 ${w} ${h}" width="${width}">${body}</svg>`;

/** Small things that fly off and fade. */
export const FLYING = {
  note: svg(24, 24, 24, `${path("M9 19V5L20 3V16", "none", "currentColor", 2.5)}<ellipse cx="6" cy="19" rx="4" ry="3" fill="currentColor"/><ellipse cx="17" cy="16" rx="4" ry="3" fill="currentColor"/>`),
  heart: svg(24, 24, 22, path("M12 21C4 15 2 11 2 8A5 5 0 0 1 12 6A5 5 0 0 1 22 8C22 11 20 15 12 21Z", "#E5481D")),
  drop: svg(12, 18, 8, path("M6 1Q12 9 11 12A5 5 0 0 1 1 12Q0 9 6 1Z", "#3D8EE8")),
  cloud: svg(90, 46, 84, path("M20 42A16 16 0 0 1 20 12A22 22 0 0 1 60 10A17 17 0 0 1 72 42Z", "#A9BDC9", "#8FA5B3", 2)),
  soap: svg(30, 30, 26, `<circle cx="15" cy="15" r="13" fill="#C4E3FF" fill-opacity=".45" stroke="#7DBBFF" stroke-width="1.5"/>${path("M8 12Q9 7 14 6", "none", "#fff", 2.5)}`),
  star: svg(24, 24, 20, path("M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z", "#F8B023")),
  puff: svg(30, 30, 28, `<circle cx="15" cy="15" r="13" fill="#A9BDB9" opacity=".7"/>`),
  mini: svg(40, 60, 30, `<path d="M20 46Q24 52 19 59" fill="none" stroke="#B92F0E" stroke-width="2"/><ellipse cx="20" cy="23" rx="18" ry="22" fill="#F4602F"/><ellipse cx="13" cy="13" rx="5" ry="7" fill="#FFC9B3"/>`),
  zzz: `<b class="text-xl">z</b>`,
};

/** The receipt it comes down under, in a 320 box. */
export const PARACHUTE = `${path("M98 158L64 40M222 158L256 40M160 130L160 46", "none", "#55706D", 4)}${path("M40 44Q160-84 280 44l-20-10-20 12-20-12-20 12-20-12-20 12-20-12-20 12-20-12-20 12-20-12-20 10Z", "#fff", "#BFE3DB", 5)}<rect x="118" y="2" width="58" height="9" rx="4.5" fill="#BFE3DB"/><rect x="186" y="2" width="22" height="9" rx="4.5" fill="#FF7A52"/>`;

export type Point = readonly [x: number, y: number];
/** How many links the string has. */
export const LINKS = 14;
const links = (point: (i: number) => Point) => Array.from({ length: LINKS }, (_, i) => point(i));

/** What the string can draw, from the knot. */
export const DRAWN = {
  ask: [[0, 0], [6, 10], [15, 17], [20, 11], [21, 2], [28, -4], [37, -2], [40, 7], [37, 15], [31, 20], [28, 26], [28, 30], [28, 33], [28, 35]] as Point[],
  heart: links((i) => {
    const a = (i / (LINKS - 1)) * Math.PI * 2;
    return [20.4 * Math.sin(a) ** 3, (5 + 5 * Math.cos(2 * a) + 2 * Math.cos(3 * a) + Math.cos(4 * a) - 13 * Math.cos(a)) * 1.15 + 6];
  }),
  up: [[0, 0], [5, 12], [14, 21], [26, 24], [37, 20], [43, 10], [44, 0], [44, -12], [44, -22], [36, -13], [44, -22], [52, -13], [44, -22], [44, -20]] as Point[],
  smile: links((i) => (i === 0 ? [0, 0] : [-26 + (52 * i) / (LINKS - 1), 12 + Math.sin((i / (LINKS - 1)) * Math.PI) * 16])),
  coil: (t: number) => links((i) => [i ? (i % 2 ? 7 : -7) : 0, i * (2.3 + 1.1 * Math.sin(t * 6))]),
};

