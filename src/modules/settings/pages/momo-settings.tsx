import React from 'react';
import { MomoSettings as MomoSettingsComponent } from '../components/momo-settings';
import { PageContainer } from "@/components/ui/page-container";

export const MomoSettingsPage = () => {
  return (
    <PageContainer padding="none" variant="narrow">
      <MomoSettingsComponent />
    </PageContainer>
  );
};
