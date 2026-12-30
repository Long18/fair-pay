import { WaitingTag } from "@/components/debts/claims/waiting-tag";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "react-i18next";
import { useSimplifiedBalances, useMySimplifiedDebts } from "../hooks/use-simplified-balances";
import { UserBalance } from "../types";
import type { DebtEdge } from "@/lib/simplify-debts";
import { formatCurrency as formatCurrencyUtil } from "@/lib/locale-utils";

import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRightIcon, CheckCircle2Icon } from "@/components/ui/icons";
import { useHaptics } from "@/hooks/use-haptics";
import { ComparisonBanner } from "./comparison-banner";
interface SimplifiedBalanceViewProps {
  balances: UserBalance[];
  currentUserId: string;
  simplifyDebts: boolean;
  /** Real pairwise debts, so "I paid" always points at someone you owe. */
  directDebts?: DebtEdge[];
  onMarkPaid?: (toUserId: string) => void;
  currency?: string;
  isLoading?: boolean;
  /** Hide the 3-up summary row when the parent already shows net balance (e.g. group detail). */
  showSummaryCards?: boolean;
}

export const SimplifiedBalanceView = ({
  balances,
  currentUserId,
  simplifyDebts,
  directDebts,
  onMarkPaid,
  currency = "VND",
  isLoading,
  showSummaryCards = true,
}: SimplifiedBalanceViewProps) => {
  const { t } = useTranslation();
  const { tap } = useHaptics();

  const simplifiedBalances = useSimplifiedBalances({
    balances,
    directDebts,
    simplify: simplifyDebts,
  });

  const { iOwe, owesMe } = useMySimplifiedDebts(simplifiedBalances, currentUserId);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="rounded-lg">
              <CardContent className="p-3 sm:pt-6 sm:p-6">
                <div className="text-center space-y-2">
                  <Skeleton className="h-3 w-16 mx-auto" />
                  <Skeleton className="h-6 w-24 mx-auto" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="pt-6 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 p-4 border rounded-lg">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-20 ml-auto" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  const formatCurrency = (amount: number) => {
    return formatCurrencyUtil(amount, currency);
  };

  const totalIOwe = iOwe.reduce((sum, debt) => sum + debt.amount, 0);
  const totalOwedToMe = owesMe.reduce((sum, debt) => sum + debt.amount, 0);
  const netBalance = totalOwedToMe - totalIOwe;

  return (
    <div className="space-y-4">
      {/* Simplification Comparison Banner */}
      {simplifyDebts && simplifiedBalances.transactionsSaved > 0 && (
        <ComparisonBanner
          originalCount={simplifiedBalances.originalDebts.length}
          simplifiedCount={simplifiedBalances.simplifiedDebts.length}
          originalDebts={simplifiedBalances.originalDebts}
          simplifiedDebts={simplifiedBalances.simplifiedDebts}
          currency={currency === "VND" ? "₫" : currency}
        />
      )}

      {showSummaryCards && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Card className="rounded-lg border-border/60 shadow-none">
            <CardContent className="p-2.5 sm:p-4">
              <div className="text-center">
                <p className="text-[10px] sm:text-xs text-muted-foreground leading-tight">{t("debts.youAreOwed", "You are owed")}</p>
                <p className="text-sm sm:text-lg font-semibold text-green-600 dark:text-green-400 mt-0.5 truncate tabular-nums">
                  {formatCurrency(totalOwedToMe)}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg border-border/60 shadow-none">
            <CardContent className="p-2.5 sm:p-4">
              <div className="text-center">
                <p className="text-[10px] sm:text-xs text-muted-foreground leading-tight">{t("debts.youOwe", "You owe")}</p>
                <p className="text-sm sm:text-lg font-semibold text-red-600 dark:text-red-400 mt-0.5 truncate tabular-nums">
                  {formatCurrency(totalIOwe)}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg border-border/60 shadow-none">
            <CardContent className="p-2.5 sm:p-4">
              <div className="text-center">
                <p className="text-[10px] sm:text-xs text-muted-foreground leading-tight">{t("debts.netBalance", "Net balance")}</p>
                <p
                  className={`text-sm sm:text-lg font-semibold mt-0.5 truncate tabular-nums ${
                    netBalance > 0
                      ? "text-green-600 dark:text-green-400"
                      : netBalance < 0
                      ? "text-red-600 dark:text-red-400"
                      : "text-muted-foreground"
                  }`}
                >
                  {netBalance > 0 ? "+" : ""}
                  {formatCurrency(netBalance)}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Payments I Need to Make */}
      {iOwe.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">{t("debts.youNeedToPay", "You Need to Pay")}</CardTitle>
              {simplifyDebts && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Badge variant="secondary" className="cursor-help">
                        {t("debts.simplified", "Simplified")}
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs">
                        {t("debts.simplifiedTooltip", "These are the optimal payments to settle all your debts. Individual expense details are preserved.")}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {iOwe.map((debt) => (
                <div
                  key={debt.to_user_id}
                  className="flex items-center flex-wrap justify-between gap-3 p-4 border rounded-lg hover:bg-accent/50 transition-colors"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <Avatar>
                      <AvatarImage src={debt.to_user_avatar_url || undefined} alt={debt.to_user_name} />
                      <AvatarFallback>
                        {debt.to_user_name
                          ?.split(" ")
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase() || "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex items-center gap-2 flex-1">
                      <span className="text-sm text-muted-foreground">{t("debts.you", "You")}</span>
                      <ArrowRightIcon className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{debt.to_user_name}</span>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-red-600 dark:text-red-400">
                        {formatCurrency(debt.amount)}
                      </div>
                    </div>
                  </div>
                  <WaitingTag personId={debt.to_user_id} />
                  {onMarkPaid && (
                    <Button
                      onClick={() => { tap(); onMarkPaid(debt.to_user_id); }}
                      variant="default"
                      size="sm"
                      className="ml-auto"
                    >
                      {t("debts.iPaid", "I paid")}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payments I Will Receive */}
      {owesMe.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">{t("debts.youWillReceive", "You Will Receive")}</CardTitle>
              {simplifyDebts && (
                <Badge variant="secondary">{t("debts.simplified", "Simplified")}</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {owesMe.map((debt) => (
                <div
                  key={debt.from_user_id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <Avatar>
                      <AvatarImage src={debt.from_user_avatar_url || undefined} alt={debt.from_user_name} />
                      <AvatarFallback>
                        {debt.from_user_name
                          ?.split(" ")
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase() || "?"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex items-center gap-2 flex-1">
                      <span className="font-medium">{debt.from_user_name}</span>
                      <ArrowRightIcon className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">{t("debts.you", "You")}</span>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-green-600 dark:text-green-400">
                        {formatCurrency(debt.amount)}
                      </div>
                    </div>
                  </div>
                  <Badge variant="secondary" className="ml-4">
                    {t("debts.waiting", "Waiting")}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* All Settled - Clean State */}
      {iOwe.length === 0 && owesMe.length === 0 && (
        <div className="rounded-lg border border-border/60 bg-muted/30 px-4 py-6 text-center">
          <div className="flex flex-col items-center gap-1.5">
            <CheckCircle2Icon className="h-5 w-5 text-semantic-positive" aria-hidden />
            <p className="text-sm font-medium tracking-tight">
              {t('dashboard.debtFreeTitle', "You're debt-free")}
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
              {t('dashboard.everyonePaidShare', 'Everyone has paid their share.')}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
