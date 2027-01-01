import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useGetIdentity } from '@refinedev/core';
import { Profile } from '@/modules/profile/types';
import { useTranslation } from 'react-i18next';
import { useDonationSettings } from '@/hooks/settings/use-donation-settings';
import { DonationDialog } from './DonationDialog';
import { SupportBalloon } from './support-balloon';
import { RAIL, RailBubble, setRailOpen, useRail } from '@/components/ui/floating-rail';
import { useIsMobile } from '@/hooks/ui/use-mobile';

import { useHaptics } from "@/hooks/use-haptics";
import { shouldForceDonationWidgetVisible } from '@/lib/donation/dev-preview-settings';
// Admin email that can always see the widget (even when disabled)
const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL || 'admin@fairpay.com';

export function DonationWidget() {
  const { data: identity } = useGetIdentity<Profile>();
  const { i18n } = useTranslation();
  const { data: settings, isLoading } = useDonationSettings();
  const isMobile = useIsMobile();
  const { pathname } = useLocation();
  const { tap } = useHaptics();
  const { open, out } = useRail();
  const isDialogOpen = open === RAIL.support.id;
  const setIsDialogOpen = (next: boolean) => setRailOpen(RAIL.support.id, next);
  const [showRandomTooltip, setShowRandomTooltip] = useState(false);
  const tooltipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipHideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentLang = i18n.language as 'en' | 'vi';
  const isAdmin = identity?.email === ADMIN_EMAIL;

  // Generate random delay for tooltip (10 seconds to 2 minutes)
  const getRandomTooltipDelay = () => {
    const min = 10000; // 10 seconds in ms
    const max = 120000; // 2 minutes in ms
    return Math.floor(Math.random() * (max - min + 1)) + min;
  };

  useEffect(() => {
    const clearTooltipTimers = () => {
      if (tooltipTimeoutRef.current) {
        clearTimeout(tooltipTimeoutRef.current);
        tooltipTimeoutRef.current = null;
      }
      if (tooltipHideTimeoutRef.current) {
        clearTimeout(tooltipHideTimeoutRef.current);
        tooltipHideTimeoutRef.current = null;
      }
    };

    // Set up random tooltip showing
    const scheduleRandomTooltip = () => {
      const delay = getRandomTooltipDelay();

      clearTooltipTimers();

      tooltipTimeoutRef.current = setTimeout(() => {
        setShowRandomTooltip(true);

        // Hide tooltip after 3 seconds
        tooltipHideTimeoutRef.current = setTimeout(() => {
          setShowRandomTooltip(false);
          // Schedule next random tooltip
          scheduleRandomTooltip();
        }, 3000);
      }, delay);
    };

    if (isDialogOpen || isMobile) {
      setShowRandomTooltip(false);
      clearTooltipTimers();
    } else {
      scheduleRandomTooltip();
    }

    return () => {
      clearTooltipTimers();
    };
  }, [isDialogOpen, isMobile]);

  // The panel belongs to the page it was opened on
  useEffect(() => () => setRailOpen(RAIL.support.id, false), [pathname]);

  // Show widget if enabled OR if user is admin
  // Widget is now visible to all users (authenticated and anonymous)
  if (isLoading || !settings) {
    return null;
  }

  const forceDevPreview = shouldForceDonationWidgetVisible();

  // Admin pages are dense; a fixed button there would always cover a row
  if (pathname.startsWith('/admin')) return null;

  // Only show if enabled, admin is viewing, or local preview is forced
  if (!settings.is_enabled && !isAdmin && !forceDevPreview) {
    return null;
  }

  const ctaText = settings.cta_text[currentLang] || settings.cta_text.en;
  const avatarUrl = settings.avatar_image_url;

  return (
    <>
      <RailBubble
        {...RAIL.support}
        label={ctaText}
        hasPanel
        onPress={() => { tap(); setIsDialogOpen(true); }}
        badge={
          showRandomTooltip && out && open === null ? (
            <span aria-hidden className="pointer-events-none absolute right-full top-1/2 mr-2 max-w-[14rem] -translate-y-1/2 truncate rounded-xl bg-foreground px-3 py-1.5 text-xs font-medium text-background shadow-lg animate-in fade-in-0 slide-in-from-right-2">
              {ctaText}
            </span>
          ) : null
        }
      >
        <SupportBalloon photo={avatarUrl} floating />
      </RailBubble>

      <DonationDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} settings={settings} />
    </>
  );
}
