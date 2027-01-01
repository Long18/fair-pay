import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useGetIdentity } from '@refinedev/core';
import { Profile } from '@/modules/profile/types';
import { useTranslation } from 'react-i18next';
import { useDonationSettings } from '@/hooks/settings/use-donation-settings';
import { DonationDialog } from './DonationDialog';
import { SupportBalloon } from './support-balloon';
import { useBalloonActs } from './use-balloon-acts';
import { usePicture } from './use-picture';
import { RAIL, RailBubble, setRailOpen, useRail } from '@/components/ui/floating-rail';

import { useHaptics } from "@/hooks/use-haptics";
import { shouldForceDonationWidgetVisible } from '@/lib/donation/dev-preview-settings';
// Admin email that can always see the widget (even when disabled)
const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL || 'admin@fairpay.com';

export function DonationWidget() {
  const { data: identity } = useGetIdentity<Profile>();
  const { i18n } = useTranslation();
  const { data: settings, isLoading } = useDonationSettings();
  const { pathname } = useLocation();
  const { tap } = useHaptics();
  const { open } = useRail();
  const isDialogOpen = open === RAIL.support.id;
  const setIsDialogOpen = (next: boolean) => setRailOpen(RAIL.support.id, next);
  const currentLang = i18n.language as 'en' | 'vi';
  const isAdmin = identity?.email === ADMIN_EMAIL;

  const avatarUrl = settings?.avatar_image_url ?? null;
  const picture = usePicture(avatarUrl);
  const shown = Boolean(settings) && !pathname.startsWith('/admin') && (settings?.is_enabled || isAdmin || shouldForceDonationWidgetVisible());
  const { away, arriving, nudge, press } = useBalloonActs({ enabled: shown, photo: picture, lang: currentLang === 'vi' ? 'vi' : 'en' });

  // The panel belongs to the page it was opened on
  useEffect(() => () => setRailOpen(RAIL.support.id, false), [pathname]);

  // Show widget if enabled OR if user is admin
  // Widget is now visible to all users (authenticated and anonymous)
  if (isLoading || !settings) {
    return null;
  }

  // Admin pages are dense: a fixed button there would always cover a row. Elsewhere it shows when it is
  // switched on, to the admin, or in the local preview.
  if (!shown) return null;

  const ctaText = settings.cta_text[currentLang] || settings.cta_text.en;

  return (
    <>
      <RailBubble
        {...RAIL.support}
        label={ctaText}
        hasPanel
        away={away}
        onPress={() => { tap(); void press(); }}
      >
        <span key={nudge} className="block size-full motion-safe:data-[nudge=true]:animate-[balloon-nudge_900ms_ease-in-out]" data-nudge={nudge > 0}>
          <SupportBalloon photo={avatarUrl} floating />
        </span>
      </RailBubble>

      <DonationDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} settings={settings} arriving={arriving} />
    </>
  );
}
