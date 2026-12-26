const KEY = "fairpay-home-table";
export const MAX_DUCKLINGS = 7;

function readDays(): number[] {
  try {
    const days = JSON.parse(localStorage.getItem(KEY) ?? "{}").days;
    return Array.isArray(days) ? days : [];
  } catch {
    return [];
  }
}

export const countDucklings = () => Math.min(MAX_DUCKLINGS, readDays().length);

/** One duckling per day solved. Kept on this device only. */
export function rememberSolvedDay(day: number) {
  const days = readDays();
  if (days.includes(day)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ days: [...days, day] }));
  } catch {
    // Private windows may refuse storage: the ducklings then last until the page closes.
  }
}
