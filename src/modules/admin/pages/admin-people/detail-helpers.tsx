export function DetailItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="min-w-0 truncate text-sm font-medium">{value}</div>
    </div>
  );
}
