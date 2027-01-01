import { useTranslation } from 'react-i18next';
import { BrandScene } from "@/components/brand/brand-scene";
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PlusIcon } from '@/components/ui/icons';
import { useGo } from '@refinedev/core';
import { useHaptics } from '@/hooks/use-haptics';

interface EmptyGroupsStateProps {
  hasGroups: boolean; // true if search returned no results
}

export function EmptyGroupsState({ hasGroups }: EmptyGroupsStateProps) {
  const go = useGo();
  const { tap } = useHaptics();
  const { t } = useTranslation();

  if (hasGroups) {
    // Search/filter returned no results
    return (
      <Card className="border-2 border-dashed">
        <CardContent className="py-16 text-center">
          <div className="space-y-4">
            <BrandScene name="search" className="mx-auto" />
            <div>
              <p className="font-semibold text-lg">{t("groups.empty.noMatch", "No groups found")}</p>
              <p className="text-muted-foreground mt-1">
                {t("groups.empty.noMatchHint", "Try adjusting your search or filter criteria")}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // No groups at all
  return (
    <Card className="border-2 border-dashed">
      <CardContent className="py-20 text-center">
        <div className="space-y-6 max-w-md mx-auto">
          <BrandScene name="friends" size="lg" className="mx-auto" />
          <div>
            <h3 className="font-bold text-2xl mb-2">{t("groups.empty.title", "Create Your First Group")}</h3>
            <p className="text-muted-foreground">
              {t("groups.empty.body", "Groups help you split expenses with friends, roommates, or travel companions. Start by creating a group and adding members.")}
            </p>
          </div>
          <div className="space-y-3">
            <Button
              size="lg"
              onClick={() => { tap(); go({ to: '/groups/create' }); }}
              className="w-full sm:w-auto"
            >
              <PlusIcon className="h-5 w-5 mr-2" />
              {t("groups.empty.cta", "Create Your First Group")}
            </Button>
            <p className="text-xs text-muted-foreground">
              {t("groups.empty.tip", "Tip: add friends first to create groups faster")}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
