import React from 'react';
import { BankSettings as BankSettingsComponent } from '../components/bank-settings';
import { PageContainer } from "@/components/ui/page-container";

export const BankSettingsPage = () => {
  return (
    <PageContainer padding="none" variant="narrow">
      <BankSettingsComponent />
    </PageContainer>
  );
};
