import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BrandScene, type BrandSceneName } from "@/components/brand/brand-scene";

interface AdminEmptyStateProps {
  /** One small picture is all the artwork the admin area gets. */
  scene?: BrandSceneName;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
}

export function AdminEmptyState({ scene = "search", title, description, action, className }: AdminEmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center py-10 gap-3 text-center", className)}>
      <BrandScene name={scene} size="sm" />
      <p className="text-base font-medium">{title}</p>
      {description && (
        <p className="text-sm text-muted-foreground max-w-xs">{description}</p>
      )}
      {action && (
        <Button variant="outline" size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
