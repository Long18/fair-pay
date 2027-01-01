import { BrandScene } from "@/components/brand/brand-scene";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  PlusIcon,
  ReceiptIcon,
} from "@/components/ui/icons";
import { useGo } from "@refinedev/core";
import { useHaptics } from "@/hooks/use-haptics";

interface EmptyStateProps {
  className?: string;
  onAction?: () => void;
}

export const EmptyActivities = ({ className, onAction }: EmptyStateProps) => {
  const { t } = useTranslation();
  const go = useGo();
  const { tap } = useHaptics();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("text-center py-12", className)}
    >
      <BrandScene name="sleep" className="mx-auto mb-4" />

      <h3 className="font-semibold text-lg mb-2">
        {t("profile.empty.activities.title", "No Activities Yet")}
      </h3>
      <p className="text-muted-foreground mb-4 max-w-sm mx-auto">
        {t(
          "profile.empty.activities.description",
          "Start tracking expenses with friends to see your activity history here"
        )}
      </p>
      <Button
        onClick={() => { tap(); (onAction ?? (() => go({ to: "/expenses/create" })))(); }}
        className="rounded-lg"
      >
        <PlusIcon size={16} className="mr-2" />
        {t("profile.empty.activities.action", "Add First Expense")}
      </Button>
    </motion.div>
  );
};

export const EmptyBalances = ({ className, onAction }: EmptyStateProps) => {
  const { t } = useTranslation();
  const go = useGo();
  const { tap } = useHaptics();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("text-center py-12", className)}
    >
      <BrandScene name="paid" className="mx-auto mb-4" />

      <h3 className="font-semibold text-lg mb-2">
        {t("profile.empty.balances.title", "All Settled Up!")}
      </h3>
      <p className="text-muted-foreground mb-4 max-w-sm mx-auto">
        {t(
          "profile.empty.balances.description",
          "You're all settled up with everyone. Great job keeping things balanced!"
        )}
      </p>
      <Button
        variant="outline"
        onClick={() => { tap(); (onAction ?? (() => go({ to: "/expenses/create" })))(); }}
        className="rounded-lg"
      >
        <ReceiptIcon size={16} className="mr-2" />
        {t("profile.empty.balances.action", "Add New Expense")}
      </Button>
    </motion.div>
  );
};

export const EmptyFriends = ({ className, onAction }: EmptyStateProps) => {
  const { t } = useTranslation();
  const go = useGo();
  const { tap } = useHaptics();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("text-center py-12", className)}
    >
      <BrandScene name="friends" className="mx-auto mb-4" />

      <h3 className="font-semibold text-lg mb-2">
        {t("profile.empty.friends.title", "No Friends Yet")}
      </h3>
      <p className="text-muted-foreground mb-4 max-w-sm mx-auto">
        {t(
          "profile.empty.friends.description",
          "Add friends to start sharing expenses and keeping track of who owes what"
        )}
      </p>
      <Button
        onClick={() => { tap(); (onAction ?? (() => go({ to: "/friends" })))(); }}
        className="rounded-lg"
      >
        <PlusIcon size={16} className="mr-2" />
        {t("profile.empty.friends.action", "Add Friends")}
      </Button>
    </motion.div>
  );
};

export const EmptyGroups = ({ className, onAction }: EmptyStateProps) => {
  const { t } = useTranslation();
  const go = useGo();
  const { tap } = useHaptics();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("text-center py-12", className)}
    >
      <BrandScene name="friends" className="mx-auto mb-4" />

      <h3 className="font-semibold text-lg mb-2">
        {t("profile.empty.groups.title", "No Groups Yet")}
      </h3>
      <p className="text-muted-foreground mb-4 max-w-sm mx-auto">
        {t(
          "profile.empty.groups.description",
          "Create or join groups to manage shared expenses with multiple people"
        )}
      </p>
      <Button
        onClick={() => { tap(); (onAction ?? (() => go({ to: "/groups/create" })))(); }}
        className="rounded-lg"
      >
        <PlusIcon size={16} className="mr-2" />
        {t("profile.empty.groups.action", "Create Group")}
      </Button>
    </motion.div>
  );
};