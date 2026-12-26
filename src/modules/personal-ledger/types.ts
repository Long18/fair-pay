export type EntryKind = "income" | "expense";

export interface PersonalEntry {
  id: string;
  kind: EntryKind;
  amount: number;
  currency: string;
  category: string;
  note: string | null;
  /** YYYY-MM-DD */
  entry_date: string;
}

export type PersonalEntryInput = Omit<PersonalEntry, "id">;

/** The user's own share of a shared expense. */
export interface SharedShare {
  id: string;
  description: string;
  category: string | null;
  amount: number;
  currency: string;
  entry_date: string;
}

export const INCOME_CATEGORIES = ["Salary", "Bonus", "Gift", "Business", "Other"] as const;
