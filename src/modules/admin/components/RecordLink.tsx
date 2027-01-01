import type { ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import { useAdminAccess } from "../hooks/use-admin-access";
import { RECORD_LINK_CLASS, recordPath, type RecordKind } from "../links";

interface RecordLinkProps {
  kind: RecordKind;
  id: string | null | undefined;
  children: ReactNode;
  className?: string;
}

/** The name of a person, group, expense or payment. It opens that record, and looks the same on every admin page. */
export function RecordLink({ kind, id, children, className }: RecordLinkProps) {
  const to = recordPath(kind, id, useAdminAccess());
  if (!to) return <span className={className}>{children}</span>;
  return (
    <Link
      to={to}
      className={cn(RECORD_LINK_CLASS, className)}
    >
      {children}
    </Link>
  );
}
