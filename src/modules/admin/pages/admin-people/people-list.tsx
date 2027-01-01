import type { ReactNode } from "react";
import { AdminTableScroll } from "../../components/AdminTableScroll";

interface PeopleListProps<T> {
  items: T[];
  /** Chrome reserved above/below the list, see AdminTableScroll */
  offset: string;
  getKey: (item: T) => string;
  leading: (item: T) => ReactNode;
  title: (item: T) => ReactNode;
  detail: (item: T) => ReactNode;
  /** Short facts on the right: a date, a status */
  aside?: (item: T) => ReactNode;
  actions: (item: T) => ReactNode;
  onOpen?: (item: T) => void;
}

/** Phone twin of PeopleTable: one short row per record, scrolling inside the screen. */
export function PeopleList<T>({
  items,
  offset,
  getKey,
  leading,
  title,
  detail,
  aside,
  actions,
  onOpen,
}: PeopleListProps<T>) {
  return (
    <AdminTableScroll offset={offset} className="md:hidden">
      <ul className="divide-y">
        {items.map((item) => {
          const body = (
            <>
              <span className="shrink-0">{leading(item)}</span>
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">{title(item)}</span>
                <span className="block truncate text-xs text-muted-foreground">{detail(item)}</span>
              </span>
              {aside ? (
                <span className="flex shrink-0 flex-col items-end gap-0.5 text-xs text-muted-foreground tabular-nums">
                  {aside(item)}
                </span>
              ) : null}
            </>
          );
          return (
            <li key={getKey(item)} className="flex items-center pr-1">
              {onOpen ? (
                <button
                  type="button"
                  onClick={() => onOpen(item)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-3 text-left active:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  {body}
                </button>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-3">{body}</div>
              )}
              {actions(item)}
            </li>
          );
        })}
      </ul>
    </AdminTableScroll>
  );
}
