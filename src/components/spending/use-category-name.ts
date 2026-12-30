import { useCallback } from "react";
import { useTranslation } from "react-i18next";

/** Categories people made themselves have no translation and show as typed. */
export function useCategoryName() {
  const { t } = useTranslation();
  return useCallback((category: string) => t(`personalLedger.categories.${category}`, category), [t]);
}
