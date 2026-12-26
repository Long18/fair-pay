import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { AmountInput } from "@/modules/expenses/components/amount-input";
import { EXPENSE_CATEGORIES } from "@/modules/expenses/types";
import { dateUtils } from "@/lib/date-utils";
import { cn } from "@/lib/utils";
import { INCOME_CATEGORIES, type EntryKind, type PersonalEntry, type PersonalEntryInput } from "../types";

interface EntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Leave out to add a new entry */
  entry?: PersonalEntry;
  isSaving: boolean;
  onSave: (entry: PersonalEntryInput) => void;
  onDelete?: () => void;
}

export function EntryDialog({ open, onOpenChange, entry, isSaving, onSave, onDelete }: EntryDialogProps) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? "expense");
  const [amount, setAmount] = useState<number | undefined>(entry?.amount);
  const [category, setCategory] = useState(entry?.category ?? "Other");
  const [note, setNote] = useState(entry?.note ?? "");
  const [entryDate, setEntryDate] = useState(entry?.entry_date ?? dateUtils.formatForInput(new Date()));

  const categories: readonly string[] = kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const currency = entry?.currency ?? "VND";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!amount || amount <= 0) return;
    onSave({ kind, amount, currency, category, note: note.trim() || null, entry_date: entryDate });
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialog.Header
        title={entry ? t("personalLedger.editEntry", "Edit entry") : t("personalLedger.addEntry", "Add entry")}
        description={t("personalLedger.private", "Only you can see this.")}
      />
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("personalLedger.kind", "Type")}>
          {(["expense", "income"] as const).map((option) => (
            <Button
              key={option}
              type="button"
              variant={kind === option ? "default" : "outline"}
              className="min-h-11"
              aria-pressed={kind === option}
              onClick={() => {
                setKind(option);
                setCategory("Other");
              }}
            >
              {t(`personalLedger.${option}`, option === "income" ? "Money in" : "Money out")}
            </Button>
          ))}
        </div>

        <div className="space-y-2">
          <Label>{t("expenses.amount", "Amount")}</Label>
          <AmountInput
            value={amount}
            onChange={setAmount}
            currency={currency}
            placeholder="0"
            className="h-12 text-xl font-semibold tabular-nums"
          />
        </div>

        <div className="space-y-2">
          <Label>{t("expenses.category", "Category")}</Label>
          <div className="flex flex-wrap gap-2">
            {categories.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={category === option}
                onClick={() => setCategory(option)}
                className={cn(
                  "min-h-9 rounded-full border px-3 text-sm transition-colors",
                  category === option ? "border-primary bg-primary/10 font-medium text-primary" : "border-border hover:bg-accent",
                )}
              >
                {t(`personalLedger.categories.${option}`, option)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="entry-note">{t("personalLedger.note", "Note")}</Label>
            <Input id="entry-note" value={note} maxLength={500} className="h-11" onChange={(event) => setNote(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="entry-date">{t("expenses.date", "Date")}</Label>
            <Input
              id="entry-date"
              type="date"
              required
              value={entryDate}
              max={dateUtils.formatForInput(new Date())}
              className="h-11"
              onChange={(event) => setEntryDate(event.target.value)}
            />
          </div>
        </div>

        <div className="flex gap-2">
          {onDelete && (
            <Button type="button" variant="outline" className="min-h-11 text-destructive" disabled={isSaving} onClick={onDelete}>
              {t("common.delete", "Delete")}
            </Button>
          )}
          <Button type="submit" className="min-h-11 flex-1" disabled={isSaving || !amount || amount <= 0}>
            {t("common.save", "Save")}
          </Button>
        </div>
      </form>
    </ResponsiveDialog>
  );
}
