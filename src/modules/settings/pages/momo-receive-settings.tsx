import React from 'react';
import { MomoReceiveSettings } from '../components/momo-receive-settings';
import { PageContainer } from "@/components/ui/page-container";

export const MomoReceiveSettingsPage = () => {
  return (
    <PageContainer padding="none" variant="narrow">
      <MomoReceiveSettings />
    </PageContainer>
  );
};
