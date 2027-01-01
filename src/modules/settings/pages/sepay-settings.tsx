import React from 'react';
import { SepaySettings } from '../components/sepay-settings';
import { PageContainer } from "@/components/ui/page-container";

export const SepaySettingsPage = () => {
  return (
    <PageContainer padding="none" variant="narrow">
      <SepaySettings />
    </PageContainer>
  );
};
