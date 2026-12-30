export interface ClaimItem {
  split_id: string;
  expense_id: string;
  description: string;
  expense_date: string;
  amount: number;
}

export type ClaimStatus = "waiting" | "confirmed" | "short" | "rejected" | "withdrawn" | "cancelled";

/** "I paid you", said by the debtor. The debt only shrinks once the creditor confirms it. */
export interface PaymentClaim {
  id: string;
  from_id: string;
  from_name: string;
  from_avatar: string | null;
  to_id: string;
  to_name: string;
  to_avatar: string | null;
  amount: number;
  currency: string;
  /** What the creditor owed back, squared off together with this payment. */
  offset_amount: number;
  note: string | null;
  created_at: string;
  status: ClaimStatus;
  received: number | null;
  answered_at: string | null;
  reminded_at: string | null;
  items: ClaimItem[];
}

export interface ClaimableItem extends ClaimItem {
  currency: string;
}
