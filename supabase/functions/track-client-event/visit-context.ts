export interface VisitInput {
  experience_consent?: boolean
  viewport?: string
  timezone?: string
  hints?: {
    brands?: { brand: string; version: string }[]
    platform?: string
    platformVersion?: string
    model?: string
  }
}

function text(value: unknown, max = 100): string | null {
  return typeof value === 'string' ? value.trim().slice(0, max) || null : null
}

// Accept only literal, globally routable addresses. Reject IPv4-mapped IPv6,
// documentation, benchmarking, multicast, local and reserved ranges.
export function isPublicIp(ip: string): boolean {
  if (ip.includes(':')) {
    if (!/^[23][a-f\d]{3}:[a-f\d:]+$/i.test(ip)) return false
    try {
      const [first, second] = new URL(`https://[${ip}]/`).hostname.slice(1, -1).split(':')
      const block = parseInt(second || '0', 16)
      return first !== '2002' && !(first === '2001' && (block < 0x200 || block === 0xdb8)) &&
        !(first === '3fff' && block < 0x1000)
    } catch {
      return false
    }
  }
  const parts = ip.split('.')
  if (parts.length !== 4 || parts.some(part => !/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255)) return false
  const [a, b, c] = parts.map(Number)
  return !([0, 10, 127].includes(a) || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113))
}

const browsers: [RegExp, string][] = [
  [/bot|crawler|spider/i, 'Bot'], [/edg(e|a|ios)?\//i, 'Edge'], [/opr\/|opera/i, 'Opera'],
  [/samsungbrowser/i, 'Samsung Internet'], [/coc_coc|coccoc/i, 'Cốc Cốc'], [/zalo/i, 'Zalo'],
  [/firefox|fxios/i, 'Firefox'], [/chrome|crios/i, 'Chrome'], [/safari/i, 'Safari'],
]
const platforms: [RegExp, string][] = [
  [/iphone|ipad|ipod/i, 'iOS'], [/android/i, 'Android'], [/windows/i, 'Windows'],
  [/macintosh|mac os x/i, 'macOS'], [/cros/i, 'ChromeOS'], [/linux/i, 'Linux'],
]

function device(headers: Headers, input: VisitInput) {
  const ua = headers.get('user-agent') ?? ''
  const headerBrands = Array.from((headers.get('sec-ch-ua') ?? '').matchAll(/"([^"]+)";v="([\d.]+)"/g),
    ([, brand, version]) => ({ brand, version }))
  const hint = (name: string) => text(headers.get(`sec-ch-ua-${name}`)?.replace(/"/g, ''))
  const hints = input.hints
  const brands = Array.isArray(hints?.brands) && hints.brands.length ? hints.brands : headerBrands
  const valid = brands.filter(item => text(item?.brand) && !/^not\b/i.test(item.brand))
  const browser = valid.find(item => !/^chromium$/i.test(item.brand)) ?? valid[0]
  const platform = text(hints?.platform) ?? hint('platform')
  return {
    browser: browser
      ? [text(browser.brand, 48), text(browser.version, 12)?.split('.')[0]].filter(Boolean).join(' ')
      : browsers.find(([pattern]) => pattern.test(ua))?.[1] ?? null,
    os: platform ? [platform, text(hints?.platformVersion, 24) ?? hint('platform-version')].filter(Boolean).join(' ')
      : platforms.find(([pattern]) => pattern.test(ua))?.[1] ?? null,
    device_model: text(hints?.model) ?? hint('model'),
    viewport: typeof input.viewport === 'string' && /^\d{1,5}x\d{1,5}$/.test(input.viewport) ? input.viewport : null,
    timezone: text(input.timezone, 64),
  }
}

async function place(ip: string | undefined, experience: boolean, lookup: typeof fetch) {
  if (!ip || !isPublicIp(ip)) return {}
  try {
    const response = await lookup(`https://ipapi.co/${ip}/json/`, {
      signal: AbortSignal.timeout(1500), redirect: 'error',
    })
    if (!response.ok) return {}
    const row = await response.json()
    if (row?.error || !text(row?.country_name)) return {}
    return {
      country: text(row.country_name),
      ...(experience ? { city: text(row.city), network_org: text(row.org) } : {}),
    }
  } catch {
    // Never log the URL or error, which can contain the address.
    return {}
  }
}

export async function visitContext(
  headers: Headers, ip: string | undefined, input: VisitInput, events: { event_name: string; properties?: Record<string, unknown> | null }[],
  lookup: typeof fetch = fetch,
) {
  const start = events.find(event => event.event_name === 'session_started')
  if (!start) return {}
  const experience = input.experience_consent === true && start.properties?.privacy_tier !== 'pseudonymous'
  return { ...device(headers, input), ...await place(ip, experience, lookup) }
}
