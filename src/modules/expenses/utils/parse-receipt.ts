export interface ParsedReceipt {
  amount?: number;
  /** YYYY-MM-DD */
  date?: string;
  merchant?: string;
}

/** Best line first: the final amount beats a subtotal. */
const TOTAL_PATTERNS = [
  /(tong\s*thanh\s*toan|tong\s*cong|thanh\s*toan|phai\s*tra|khach\s*tra|grand\s*total|amount\s*due|total\s*due)/,
  /(thanh\s*tien|tong\s*tien|\btotal\b|\btong\b)/,
];
const NOT_A_TOTAL = /(sub\s*total|tam\s*tinh|giam\s*gia|discount|chiet\s*khau|tien\s*thua|tien\s*thoi|tra\s*lai|change|\bvat\b|thue|so\s*luong|total\s*items)/;
const NOT_A_MERCHANT = /(hoa\s*don|receipt|invoice|phieu|bill|dia\s*chi|address|hotline|dien\s*thoai|\btel\b|mst|www\.|http)/;

const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

/** 1.250.000 / 1,250,000 / 125000 / 45k */
function readAmounts(line: string): number[] {
  const amounts: number[] = [];
  for (const match of line.matchAll(/(\d{1,3}(?:[.,\s]\d{3})+|\d+)(?:[.,]00\b)?\s*(k\b)?/gi)) {
    const value = Number(match[1].replace(/\D/g, "")) * (match[2] ? 1000 : 1);
    // Smaller is a quantity or a row number, larger is a phone or an invoice number
    if (value >= 1000 && value <= 500_000_000 && !/^0\d/.test(match[1])) amounts.push(value);
  }
  return amounts;
}

function readDate(text: string, today: Date): string | undefined {
  const match = text.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2}|\d{2})\b/);
  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const [year, month, day] = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : match
      ? [Number(match[3].length === 2 ? `20${match[3]}` : match[3]), Number(match[2]), Number(match[1])]
      : [0, 0, 0];

  const date = new Date(year, month - 1, day);
  const isReal = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  if (!isReal || date > today) return undefined;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Pull the total, the date and the shop name out of raw receipt text. */
export function parseReceipt(text: string, today: Date = new Date()): ParsedReceipt {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const folded = lines.map(fold);

  let amount: number | undefined;
  for (const pattern of TOTAL_PATTERNS) {
    for (let index = 0; index < lines.length && amount === undefined; index += 1) {
      if (!pattern.test(folded[index]) || NOT_A_TOTAL.test(folded[index])) continue;
      // The number is on the same line, or alone on the next one
      const own = readAmounts(lines[index]);
      const next = lines[index + 1] && /^[\d.,\sdđ₫vnk]+$/i.test(lines[index + 1]) ? readAmounts(lines[index + 1]) : [];
      const found = own.length > 0 ? own : next;
      if (found.length > 0) amount = found[found.length - 1];
    }
    if (amount !== undefined) break;
  }

  const merchantIndex = folded
    .slice(0, 5)
    .findIndex((line) => (line.match(/[a-z]/g)?.length ?? 0) >= 3 && !NOT_A_MERCHANT.test(line) && readAmounts(line).length === 0);

  return {
    amount,
    date: readDate(text, today),
    merchant: merchantIndex >= 0 ? lines[merchantIndex].replace(/[^\p{L}\p{N}\s&'.-]/gu, "").trim().slice(0, 80) || undefined : undefined,
  };
}
