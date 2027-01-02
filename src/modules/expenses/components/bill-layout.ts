export interface BillPerson {
  id: string;
  name: string;
  share: number;
  /** How much of the share is covered. Whoever paid the bill has covered their own. */
  paid: number;
  me?: boolean;
  payer?: boolean;
  /** Reported as paid, the payer has not confirmed yet. */
  waiting?: boolean;
  /** When the last payment came in. */
  paidAt?: string | null;
}

export interface BillPart {
  id: string;
  /** sheet: covered, sewn on. held: waiting for the payer to confirm. hole: still missing. */
  kind: "sheet" | "held" | "hole";
  /** Empty when the part is too narrow to write on. */
  name: string;
  amount: number;
  people: number;
  me: boolean;
  x: number;
  w: number;
}

const CENT = 0.01;
/** A hole and a waiting piece carry a name and a line under it. */
const LABELLED = 108;
/** A paid piece carries a name, or nothing at all. */
const NAMED = 62;
const SLIVER = 20;

export const stillOwes = (person: BillPerson) => Math.max(0, person.share - person.paid);
export const owing = (people: BillPerson[]) => people.filter((person) => stillOwes(person) > CENT);
/** "Lê Thu Hà" goes by "Thu Hà" where the whole name does not fit. */
export const shortName = (name: string) => name.trim().split(/\s+/).slice(-2).join(" ");

/** The longest form of a name that fits, or nothing: half a name helps nobody. */
function fitName(name: string, width: number) {
  const short = shortName(name);
  return [name, short, short.split(" ").at(-1)!].find((form) => form.length * 8 <= width - 24) ?? "";
}

/** Shares `room` by amount, but nobody gets less than `min`. */
function spread(amounts: number[], room: number, min: number) {
  const floor = Math.min(min, room / amounts.length);
  const spare = room - floor * amounts.length;
  const total = amounts.reduce((sum, amount) => sum + amount, 0) || 1;
  return amounts.map((amount) => floor + spare * (amount / total));
}

/** The payer's own piece holds the rest; whoever paid last is next to what is missing. */
const bySewing = (a: BillPerson, b: BillPerson) =>
  Number(!!b.payer) - Number(!!a.payer) || (Date.parse(a.paidAt ?? "") || 0) - (Date.parse(b.paidAt ?? "") || 0);

/** Left to right: the pieces already sewn on, then what is missing. */
export function layoutBill(people: BillPerson[], width: number): BillPart[] {
  if (width <= 0) return [];
  const total = people.reduce((sum, person) => sum + person.share, 0);
  if (total <= 0) return [];
  const part = (person: BillPerson, kind: BillPart["kind"], amount: number, id = person.id): BillPart =>
    ({ id, kind, name: person.name, amount, people: 1, me: !!person.me, x: 0, w: 0 });

  let sheets = [...people].sort(bySewing).filter((person) => person.paid > CENT).map((person) => part(person, "sheet", Math.min(person.paid, person.share)));
  const open = owing(people);
  const held = open.filter((person) => person.waiting).map((person) => part(person, "held", stillOwes(person), `${person.id}:left`));
  let holes = open.filter((person) => !person.waiting).map((person) => part(person, "hole", stillOwes(person), `${person.id}:left`));

  const sheetRoom = sheets.length ? NAMED + Math.min(4, sheets.length - 1) * SLIVER : 0;
  if (holes.length > 1 && (holes.length + held.length) * LABELLED > width - sheetRoom) {
    holes = [{ ...holes[0], id: "others:left", people: holes.length, me: false, amount: holes.reduce((sum, hole) => sum + hole.amount, 0) }];
  }
  const missing = [...held, ...holes];
  const missingAmount = missing.reduce((sum, item) => sum + item.amount, 0);
  const missingWidth = !missing.length ? 0 : !sheets.length ? width : Math.min(width - sheetRoom, Math.max(missing.length * LABELLED, (missingAmount / total) * width));

  // Too many paid pieces to tell apart: the last ones to fit stay, the others are one sheet
  const fits = Math.max(1, Math.floor((width - missingWidth) / SLIVER));
  if (sheets.length > fits) {
    const merged = sheets.slice(0, sheets.length - fits + 1);
    sheets = [{ ...merged[0], name: "", amount: merged.reduce((sum, item) => sum + item.amount, 0) }, ...sheets.slice(merged.length)];
  }
  const sheetWidths = sheets.length ? spread(sheets.map((item) => item.amount), width - missingWidth, sheets.length * NAMED <= width - missingWidth ? NAMED : SLIVER) : [];
  const missingWidths = missing.length ? spread(missing.map((item) => item.amount), missingWidth, LABELLED) : [];
  let x = 0;
  return [...sheets, ...missing].map((item, i) => {
    const w = i < sheets.length ? sheetWidths[i] : missingWidths[i - sheets.length];
    const placed = { ...item, x, w, name: item.me && w > 48 ? item.name : fitName(item.name, w) || (item.kind === "sheet" ? "" : shortName(item.name)) };
    x += w;
    return placed;
  });
}
