import { BrandScene } from "@/components/brand/brand-scene";
import { useOne, useGo, useGetIdentity } from "@refinedev/core";
import { useParams } from "react-router";
import { PaidStamp, Paper, PeekingReceipt, Perforation } from "@/components/brand/paper";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/ui/page-container";
import { PageContent } from "@/components/ui/page-content";
import { PageHeader } from "@/components/ui/page-header";
import { PaymentWithProfiles } from "../types";
import { Profile } from "@/modules/profile/types";
import { Badge } from "@/components/ui/badge";
import { UserDisplay } from "@/components/user-display";
import { formatCurrency, formatDate } from "@/lib/locale-utils";
import { useTranslation } from "react-i18next";

import { useHaptics } from '@/hooks/use-haptics';
import { ArrowLeftIcon } from "@/components/ui/icons";
interface PaymentExtended extends PaymentWithProfiles {
  groups?: { id: string; name: string };
  friendships?: { id: string };
}

export const PaymentShow = () => {
  const { id } = useParams<{ id: string }>();
  const go = useGo();
  const { t } = useTranslation();
  const { data: identity } = useGetIdentity<Profile>();
  const { tap } = useHaptics();

  const { query: paymentQuery } = useOne<PaymentExtended>({
    resource: "payments",
    id: id!,
    meta: {
      select: "*, from_profile:profiles!from_user(id, full_name, avatar_url), to_profile:profiles!to_user(id, full_name, avatar_url), groups!group_id(id, name), friendships!friendship_id(id)",
    },
  });

  const payment = paymentQuery.data?.data;
  const isLoading = paymentQuery.isLoading;

  if (isLoading) {
    return (
      <PageContainer padding="none" variant="narrow">
        <PageContent>
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-muted rounded w-1/3"></div>
            <div className="h-64 bg-muted rounded"></div>
          </div>
        </PageContent>
      </PageContainer>
    );
  }

  if (!payment) {
    return (
      <PageContainer padding="none" variant="narrow">
        <PageContent>
          <Card>
            <CardContent className="pt-6">
              <BrandScene name="lost" className="mx-auto mb-3" />
              <p className="text-center text-muted-foreground">{t("payments.notFound", "Payment not found")}</p>
            </CardContent>
          </Card>
        </PageContent>
      </PageContainer>
    );
  }

  const fromProfile = payment.from_profile;
  const toProfile = payment.to_profile;
  const group = payment.groups;

  return (
    <PageContainer padding="none" variant="narrow">
      <PageContent>
      <div className="flex items-start gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="mt-0.5 h-11 w-11 shrink-0"
          onClick={() => { tap(); go({ to: "/" }); }}
          aria-label={t("common.back", { defaultValue: "Back" })}
        >
          <ArrowLeftIcon className="h-5 w-5" />
        </Button>
        <PageHeader
          className="flex-1"
          title={t("payments.paymentDetails", "Payment details")}
          description={formatDate(payment.created_at)}
        />
      </div>

      {/* One receipt: the money, who handed it to whom, then the small print */}
      <Paper className="mt-16 md:mt-10 pb-5 pt-6 md:pb-6 md:pt-8">
        <PeekingReceipt mood="happy" className="md:w-[9.5rem]" />
        <p className="text-sm text-muted-foreground">{t("payments.amount", "Amount")}</p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 break-words text-[clamp(1.75rem,9vw,2.75rem)] font-extrabold leading-tight tabular-nums">
            {formatCurrency(payment.amount, payment.currency || "VND")}
          </p>
          <PaidStamp label={t("expenses.paid", "Paid")} />
        </div>

        <Perforation className="my-6" />

        <div className="grid gap-6 sm:grid-cols-2">
          {([
            [t("payments.from", "From"), fromProfile, payment.from_user],
            [t("payments.to", "To"), toProfile, payment.to_user],
          ] as const).map(([label, person, userId]) => (
            <div key={label} className="min-w-0 space-y-2">
              <p className="text-sm text-muted-foreground">{label}</p>
              {person ? (
                <UserDisplay
                  user={{ id: person.id, full_name: person.full_name, avatar_url: person.avatar_url ?? null }}
                  size="md"
                  excludeGroupIds={group?.id ? [group.id] : undefined}
                  badges={
                    identity?.id === userId ? (
                      <Badge variant="secondary" className="text-xs">{t("common.you", "You")}</Badge>
                    ) : undefined
                  }
                />
              ) : (
                <p className="font-medium">{t("profile.unknown", "Unknown")}</p>
              )}
            </div>
          ))}
        </div>

        <Perforation className="my-6" />

        <dl className="grid gap-4 sm:grid-cols-2">
          {group ? (
            <div>
              <dt className="text-sm text-muted-foreground">{t("common.group", "Group")}</dt>
              <dd className="mt-1 break-words font-medium">{group.name}</dd>
            </div>
          ) : null}
          <div>
            <dt className="text-sm text-muted-foreground">{t("payments.date", "Date")}</dt>
            <dd className="mt-1 font-medium">{formatDate(payment.payment_date)}</dd>
          </div>
          {payment.note ? (
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted-foreground">{t("payments.note", "Note")}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-muted p-3 text-sm">{payment.note}</dd>
            </div>
          ) : null}
        </dl>
      </Paper>
      </PageContent>
    </PageContainer>
  );
};
