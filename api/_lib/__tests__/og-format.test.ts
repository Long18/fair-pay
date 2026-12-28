import { describe, expect, it } from 'vitest'

import { formatOgAmount, formatOgDate, parseOgLang, sanitizeOgText, shortName } from '../og-format'

describe('og-format', () => {
  it('reads links without a language as Vietnamese', () => {
    expect([null, '', 'vi', 'fr', 'en', 'en-US'].map(parseOgLang)).toEqual(['vi', 'vi', 'vi', 'vi', 'en', 'en'])
  })

  it('writes đồng and other currencies like the app', () => {
    expect(formatOgAmount(1024500000)).toBe('1.024.500.000đ')
    expect(formatOgAmount(-60000)).toBe('−60.000đ')
    expect(formatOgAmount(1200, 'usd')).toBe('1.200 USD')
  })

  it('formats dates per language and keeps the calendar day', () => {
    expect(formatOgDate('2026-01-05', 'vi')).toBe('05/01/2026')
    expect(formatOgDate('2026-01-05', 'en')).toBe('Jan 5, 2026')
    expect(formatOgDate('soon', 'en')).toBe('soon')
  })

  it('picks the name people use', () => {
    expect(shortName('Trần Thu Lan')).toBe('Lan')
    expect(shortName('Nguyen Van An')).toBe('An')
    expect(shortName('Christopher Montgomery')).toBe('Christopher')
    expect(shortName('Mai')).toBe('Mai')
  })

  it('joins split Vietnamese accents and drops line breaks', () => {
    expect(sanitizeOgText(' Tie\u0302\u0300n\n₫ ')).toBe('Tiền đ')
  })
})
