import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { TermsOfService } from "@/components/dashboard/legal/TermsOfService";
import { buildBreadcrumbSchema, injectJsonLd } from "@/lib/seo";
import { PageContainer } from "@/components/ui/page-container";

export function TermsPage() {
  const { t } = useTranslation();

  useEffect(() => {
    document.title = t("terms.seoTitle", "Terms of Service - FairPay");
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute(
        "content",
        t("terms.seoDescription", "FairPay terms of service."),
      );
    }

    return injectJsonLd([
      {
        id: "breadcrumb-terms-schema",
        data: buildBreadcrumbSchema(
          t("terms.title", "Terms of Service"),
          "/terms",
        ),
      },
    ]);
  }, [t]);

  return (
    <PageContainer padding="none" variant="narrow">
      <h1 className="sr-only">{t("terms.title", "Terms of Service")}</h1>
      <TermsOfService />
    </PageContainer>
  );
}

export default TermsPage;
