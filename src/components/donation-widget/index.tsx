import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useGetIdentity } from '@refinedev/core';
import { Profile } from '@/modules/profile/types';
import { useTranslation } from 'react-i18next';
import { useDonationSettings } from '@/hooks/settings/use-donation-settings';
import { DonationDialog } from './DonationDialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { getBottomOffsetClasses, getSideOffsetClasses } from '@/lib/floating-tokens';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/ui/use-mobile';

import { HeartIcon } from "@/components/ui/icons";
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
  const [isDialogOpen, setIsDialogOpen] = useState(false);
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
      <TooltipProvider delayDuration={300}>
        <div
          className={cn(
            "fixed z-40 transition-opacity duration-200",
            // Desktop: above the assistant and scroll-to-top buttons when signed in. Guests
            // have no quick actions on the right, and the left side covers the sign-up button.
            getBottomOffsetClasses(isMobile || !identity ? 0 : 2),
            getSideOffsetClasses(isMobile || identity ? "left" : "right"),
            isDialogOpen && "pointer-events-none opacity-0"
          )}
          aria-hidden={isDialogOpen}
        >
          <Tooltip open={showRandomTooltip} onOpenChange={setShowRandomTooltip}>
            <TooltipTrigger asChild>
              <button type="button"
                onClick={() => { tap(); setIsDialogOpen(true); }}
                className={cn(
                  'size-12 rounded-full overflow-hidden',
                  'border border-border bg-background shadow-lg',
                  'transition-all duration-300 ease-out hover:scale-105 active:scale-95 hover:shadow-xl',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  'cursor-pointer'
                )}
                aria-label={ctaText}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Donate"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex items-center justify-center h-full w-full bg-primary text-primary-foreground">
                    <HeartIcon className="h-6 w-6 fill-current" />
                  </div>
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side={isMobile ? "top" : "right"} className="font-medium shadow-lg">
              {ctaText}
            </TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>

      <DonationDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        settings={settings}
      />
    </>
  );
}
