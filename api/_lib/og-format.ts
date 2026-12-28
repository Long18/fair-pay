export type OgLang = 'vi' | 'en'

/** Links made before the language was part of the link are read as Vietnamese. */
export function parseOgLang(value: string | null | undefined): OgLang {
  return value?.trim().toLowerCase().startsWith('en') ? 'en' : 'vi'
}

/** Same digits as the app in both languages: 470.000đ, 12 USD. */
export function formatOgAmount(amount: number, currency = 'VND'): string {
  const code = (currency || 'VND').toUpperCase()
  const rounded = Math.round(amount)
  const digits = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${rounded < 0 ? '−' : ''}${digits}${code === 'VND' ? 'đ' : ` ${code}`}`
}

/** Dates are calendar days, so they are read in UTC and never shift by a day. */
export function formatOgDate(dateStr: string, lang: OgLang = 'vi'): string {
  const date = new Date(dateStr)
  if (!dateStr || Number.isNaN(date.getTime())) return dateStr
  return new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-US', {
    day: lang === 'vi' ? '2-digit' : 'numeric',
    month: lang === 'vi' ? '2-digit' : 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

/** The card font has no ₫ sign, and line breaks would split a one-line title. */
export function sanitizeOgText(input: string): string {
  return input.normalize('NFC').replace(/₫/g, 'đ').replace(/\s+/g, ' ').trim()
}

const VIETNAMESE_LETTER = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i
const VIETNAMESE_SURNAMES = new Set([
  'nguyen', 'tran', 'le', 'pham', 'huynh', 'hoang', 'phan', 'vu', 'vo', 'dang', 'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'dinh', 'truong', 'trinh', 'lam', 'luong', 'mai', 'cao', 'chau', 'ta', 'thai', 'luu', 'doan',
])

/** The name people call each other by: "Trần Thu Lan" is Lan, "Alex Smith" is Alex. */
export function shortName(fullName: string): string {
  const words = sanitizeOgText(fullName).split(' ')
  if (words.length < 2) return words[0]
  const surnameFirst = VIETNAMESE_SURNAMES.has(words[0].toLowerCase())
  return surnameFirst || VIETNAMESE_LETTER.test(fullName) ? words[words.length - 1] : words[0]
}
