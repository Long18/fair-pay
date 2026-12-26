"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  useLink,
  useMenu,
  useGo,
  useGetIdentity,
  useActiveAuthProvider,
  useLogout,
  type TreeMenuItem,
} from "@refinedev/core";
import { useIsMobile } from "@/hooks/ui/use-mobile";
import { useScrolled } from "@/hooks/ui/use-scrolled";
import { useNavChromeFloating } from "@/hooks/ui/use-nav-chrome-floating";
import { cn } from "@/lib/utils";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { UserAvatar } from "@/components/refine-ui/layout/user-avatar";
import { ThemeSelector } from "@/components/refine-ui/theme/theme-selector";
import { LanguageToggle } from "@/components/ui/language-toggle";
import { NotificationPanel } from "@/modules/notifications";
import { SearchModal, useSearchShortcut } from "@/components/global-search";
import { Profile } from "@/modules/profile/types";
import { useAdminAccess } from "@/modules/admin/hooks/use-admin-access";
import { useHaptics } from "@/hooks/use-haptics";
import { motion } from "framer-motion";
import {
  firstPaintChromeHeaderInitial,
  firstPaintChromeHeaderTransition,
  useFirstPaintNavigation,
  useMotionRouteLoading,
  useReducedMotion,
  NAV_CHROME_ROUTE_SNAP,
  NAV_CHROME_TRANSITION,
  navChromeVariants,
} from "@/lib/motion";

import {
  FairPayIcon,
  SearchIcon,
  LogOutIcon,
  UserIcon,
  SettingsIcon,
  HeartIcon,
  BanknoteIcon,
  QrCodeIcon,
  CreditCardIcon,
  ListIcon,
  WalletIcon,
  PanelLeftIcon,
  LayoutDashboardIcon,
} from "@/components/ui/icons";

// ============ Main NavBar Component ============

export function NavBar() {
  const isMobile = useIsMobile();
  const scrolled = useScrolled(10);
  const { routeLoading } = useMotionRouteLoading();
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const firstPaint = useFirstPaintNavigation();
  const chromeMode = useNavChromeFloating(scrolled, routeLoading, reducedMotion);
  const chromeTransition = useMemo(() => {
    if (reducedMotion) return { duration: 0 };
    if (routeLoading) return NAV_CHROME_ROUTE_SNAP;
    return NAV_CHROME_TRANSITION;
  }, [reducedMotion, routeLoading]);

  return (
    <motion.nav
      initial={
        firstPaint ? firstPaintChromeHeaderInitial(reducedMotion) : false
      }
      animate={reducedMotion ? "docked" : chromeMode}
      variants={navChromeVariants}
      transition={chromeTransition}
      style={{ top: 0, left: 0, right: 0 }}
      data-fp-route-loading={routeLoading || undefined}
      className={cn(
        // Fixed positioning
        "fixed",
        "z-40",
        // Centering and sizing
        "mx-auto",
        "w-full",
        "max-w-[100vw]",
        "min-w-0",
        "overflow-x-hidden",
        // Height
        "h-14",
        "md:h-16",
        // Layout
        "flex",
        "items-center",
        "justify-between",
        "gap-2",
        "md:gap-4",
        // Padding
        "px-3",
        "md:px-6",
        "py-2",
        "md:py-3",
        "transition-[background-color,box-shadow,border-color,backdrop-filter]",
        "duration-500",
        "ease-out",
        // Safe area for iOS
        "safe-area-inset-top",
        routeLoading &&
          !reducedMotion &&
          "fp-nav-hud-loading",
        chromeMode === "floating"
          ? [
              "bg-background/60",
              "backdrop-blur-xl",
              "shadow-lg",
              "shadow-black/5",
              "dark:shadow-black/20",
              "border",
              "border-border/40",
            ]
          : [
              "bg-background/95",
              "backdrop-blur-sm",
              "shadow-none",
              "border-b",
              "border-border/30",
            ]
      )}
      aria-label={t("header.mainNav", "Main navigation")}
    >
      {/* Left section: Logo + Mobile Hamburger */}
      <div className="flex items-center gap-2">
        {isMobile && <MobileNavMenu />}
        <NavLogo />
      </div>

      {/* Center section: Desktop navigation items */}
      <DesktopNavItems />

      {/* Right section: Actions */}
      <NavActions />
    </motion.nav>
  );
}

// ============ Logo Component ============

function NavLogo() {
  const go = useGo();
  const { tap } = useHaptics();
  const { t } = useTranslation();
  const { routeLoading } = useMotionRouteLoading();
  const reducedMotion = useReducedMotion();

  return (
    <button
      type="button"
      onClick={() => { tap(); go({ to: "/" }); }}
      data-track-id="nav:logo"
      data-track-event="nav_click"
      data-track-type="button"
      data-track-category="navigation"
      className={cn(
        "flex items-center gap-2",
        "hover:opacity-80",
        "transition-all duration-500 ease-out",
        "focus:outline-none",
        "focus-visible:ring-2",
        "focus-visible:ring-primary",
        "focus-visible:ring-offset-2",
        "rounded-lg",
        routeLoading && !reducedMotion && "scale-[0.98] opacity-95",
      )}
      aria-label={t("header.goHome", "Go to home")}
      aria-busy={routeLoading}
    >
      <FairPayIcon className="h-10 w-10" />
      <span className="text-base md:text-lg font-bold">FairPay</span>
    </button>
  );
}

// ============ Desktop Navigation Items ============

function DesktopNavItems() {
  const { menuItems, selectedKey } = useMenu();
  const isMobile = useIsMobile();

  if (isMobile) return null;

  // Filter out hidden items
  const visibleItems = menuItems.filter(
    (item: TreeMenuItem) => !item.meta?.hide
  );

  return (
    <TooltipProvider delayDuration={0}>
      <div className="hidden md:flex items-center gap-1 lg:gap-2">
        {visibleItems.map((item: TreeMenuItem) => (
          <NavItem
            key={item.key || item.name}
            item={item}
            isActive={item.key === selectedKey}
          />
        ))}
      </div>
    </TooltipProvider>
  );
}

// ============ Single Navigation Item ============

type NavItemProps = {
  item: TreeMenuItem;
  isActive: boolean;
  onClick?: () => void;
  showLabel?: boolean;
};

function NavItem({ item, isActive, onClick, showLabel = true }: NavItemProps) {
  const Link = useLink();
  const { t } = useTranslation();
  const { tap } = useHaptics();

  const label = getDisplayName(item, t);
  const icon = item.meta?.icon ?? item.icon;

  const content = (
    <Link
      to={item.route || "/"}
      data-track-id={`nav:${item.key || item.name}`}
      data-track-event="nav_click"
      data-track-type="link"
      data-track-category="navigation"
      {...((item.key === "connections" || item.name === "connections") ? { "data-onboarding-target": "nav-connections" } : {})}
      className={cn(
        "flex items-center gap-2 px-3 py-2 rounded-lg",
        "text-sm font-medium",
        "transition-all duration-200",
        isActive
          ? "bg-primary/10 text-primary"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      )}
      onClick={() => { tap(); onClick?.(); }}
    >
      <ItemIcon icon={icon} isActive={isActive} />
      {showLabel && <span className="hidden lg:inline">{label}</span>}
    </Link>
  );

  // Show tooltip on desktop when label is hidden
  if (!showLabel) {
    return content;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{content}</TooltipTrigger>
      <TooltipContent side="bottom" className="lg:hidden">
        <span className="text-xs font-medium">{label}</span>
      </TooltipContent>
    </Tooltip>
  );
}

// ============ Navigation Actions (Right Side) ============

function NavActions() {
  const [searchOpen, setSearchOpen] = useState(false);
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { tap } = useHaptics();

  const openSearch = useCallback(() => setSearchOpen(true), []);
  useSearchShortcut(openSearch);

  return (
    <div className="flex items-center gap-1">
      {/* Search button */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className={cn("size-9", "rounded-full", "hover:bg-accent")}
            onClick={() => { tap(); setSearchOpen(true); }}
            aria-label={t("header.search")}
          >
            <SearchIcon className="h-4 w-4 md:h-5 md:w-5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <span className="text-xs">{t("header.search")}</span>
        </TooltipContent>
      </Tooltip>

      {/* Theme selector - hidden on very small screens */}
      <div className="hidden sm:block">
        <ThemeSelector className="size-9 rounded-full hover:bg-accent" />
      </div>

      {/* Language toggle - hidden on mobile; match search/bell icon cluster */}
      {!isMobile && (
        <LanguageToggle className="size-9 rounded-full hover:bg-accent" />
      )}

      {/* Notifications */}
      <NotificationPanel />

      {/* User dropdown */}
      <UserDropdown />

      {/* Search modal */}
      <SearchModal open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}

// ============ Mobile Navigation Menu ============

function MobileNavMenu() {
  const [open, setOpen] = useState(false);
  const { menuItems, selectedKey } = useMenu();
  const { t } = useTranslation();

  // Close on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open]);

  // Keep mobile bottom nav in sync (hide while drawer open; avoids scroll-lock misalignment).
  useEffect(() => {
    document.documentElement.classList.toggle("mobile-nav-drawer-open", open);
    return () => {
      document.documentElement.classList.remove("mobile-nav-drawer-open");
    };
  }, [open]);

  // Filter out hidden items
  const visibleItems = menuItems.filter(
    (item: TreeMenuItem) => !item.meta?.hide
  );

  const handleItemClick = useCallback(() => {
    setOpen(false);
  }, []);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "flex md:hidden",
            "h-10 w-10",
            "rounded-lg",
            "hover:bg-accent"
          )}
          aria-label={t("header.openMenu", "Open navigation menu")}
          aria-expanded={open}
        >
          <PanelLeftIcon className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className={cn(
          "w-[280px] sm:w-[320px]",
          "max-w-[calc(100vw-1rem)]",
          "p-0",
          "safe-area-inset-top"
        )}
      >
        <SheetHeader className="p-4 border-b">
          <SheetTitle className="flex items-center gap-3">
            <FairPayIcon className="w-10 h-10" />
            <span className="text-lg font-bold">FairPay</span>
          </SheetTitle>
        </SheetHeader>

        <nav className="flex flex-col p-4 gap-1" aria-label={t("header.mainNav", "Main navigation")}>
          <TooltipProvider delayDuration={0}>
            {visibleItems.map((item: TreeMenuItem) => (
              <MobileNavItem
                key={item.key || item.name}
                item={item}
                isActive={item.key === selectedKey}
                onClick={handleItemClick}
              />
            ))}
          </TooltipProvider>
        </nav>

        {/* Mobile-specific actions at bottom */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t bg-background">
          <div className="flex items-center justify-between gap-2">
            <ThemeSelector className="flex-1 h-10 w-10" />
            <LanguageToggle className="flex-1 h-10 w-10" />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ============ Mobile Navigation Item ============

type MobileNavItemProps = {
  item: TreeMenuItem;
  isActive: boolean;
  onClick: () => void;
};

function MobileNavItem({ item, isActive, onClick }: MobileNavItemProps) {
  const Link = useLink();
  const { t } = useTranslation();
  const { tap } = useHaptics();

  const label = getDisplayName(item, t);
  const icon = item.meta?.icon ?? item.icon;

  return (
    <Link
      to={item.route || "/"}
      className={cn(
        "flex items-center gap-3 px-4 py-3 rounded-lg",
        "text-base font-medium",
        "transition-all duration-200",
        isActive
          ? "bg-primary/10 text-primary"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      )}
      onClick={() => { tap(); onClick(); }}
    >
      <ItemIcon icon={icon} isActive={isActive} />
      <span>{label}</span>
    </Link>
  );
}

// ============ User Dropdown ============

function UserDropdown() {
  const { t } = useTranslation();
  const { data: identity, isLoading } = useGetIdentity<Profile>();
  const { mutate: logout, isPending: isLoggingOut } = useLogout();
  const go = useGo();
  const authProvider = useActiveAuthProvider();
  const isMobile = useIsMobile();
  const { tap, warning } = useHaptics();

  const { isAdmin, isStaff } = useAdminAccess();

  if (!authProvider?.getIdentity) {
    return null;
  }

  if (isLoading) {
    return <Skeleton className="h-9 w-20 rounded-md" />;
  }

  // Show Login button for unauthenticated users
  if (!identity) {
    return (
      <Button
        variant="default"
        size="sm"
        onClick={() => { tap(); go({ to: "/login" }); }}
        data-track-id="nav:login"
        data-track-event="cta_click"
        data-track-type="button"
        data-track-category="auth"
      >
        {t("auth.login")}
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex items-center gap-2",
          "outline-none",
          "hover:opacity-80",
          "transition-opacity",
          "focus-visible:ring-2",
          "focus-visible:ring-primary",
          "focus-visible:ring-offset-2",
          "rounded-full"
        )}
      >
        {!isMobile && (
          <div className="hidden md:flex flex-col items-end">
            <span className="text-sm font-semibold text-foreground">
              {identity.full_name || "User"}
            </span>
            <span className="text-xs font-medium text-foreground/80 tabular-nums">
              {identity.id.slice(0, 8)}
            </span>
          </div>
        )}
        <UserAvatar />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 max-w-[calc(100vw-1rem)]">
        {/* Mobile: Show user info in dropdown */}
        <div className="flex flex-col gap-1 px-2 py-2 md:hidden border-b border-border mb-1">
          <span className="text-sm font-semibold text-foreground">
            {identity.full_name || "User"}
          </span>
          <span className="text-xs font-medium text-foreground/80 tabular-nums">
            ID: {identity.id.slice(0, 8)}
          </span>
        </div>

        <DropdownMenuItem
          onClick={() => { tap(); go({ to: `/profile/${identity.id}` }); }}
          data-track-id="menu:profile"
          data-track-event="nav_click"
          data-track-type="menu-item"
          data-track-category="navigation"
        >
          <UserIcon className="h-4 w-4" />
          <span>{t("nav.profile")}</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => { tap(); go({ to: "/settings" }); }}
          data-track-id="menu:settings"
          data-track-event="nav_click"
          data-track-type="menu-item"
          data-track-category="navigation"
        >
          <SettingsIcon className="h-4 w-4" />
          <span>{t("settings.title")}</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => { tap(); go({ to: "/settings/momo" }); }}
          data-track-id="menu:momo-receive-settings"
          data-track-event="nav_click"
          data-track-type="menu-item"
          data-track-category="navigation"
        >
          <QrCodeIcon className="h-4 w-4" />
          <span>{t("settings.momoReceive.title", "MoMo receive settings")}</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => { tap(); go({ to: "/my-money" }); }}
          data-track-id="menu:my-money"
          data-track-event="nav_click"
          data-track-type="menu-item"
          data-track-category="navigation"
        >
          <WalletIcon className="h-4 w-4" />
          <span>{t("personalLedger.title", "My money")}</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={() => { tap(); go({ to: "/recurring-expenses" }); }}
          data-track-id="menu:recurring-expenses"
          data-track-event="nav_click"
          data-track-type="menu-item"
          data-track-category="navigation"
        >
          <ListIcon className="h-4 w-4" />
          <span>{t("recurring.title", "Recurring")}</span>
        </DropdownMenuItem>

        {isStaff && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => { tap(); go({ to: "/admin" }); }}
              data-track-id="menu:admin-dashboard"
              data-track-event="nav_click"
              data-track-type="menu-item"
              data-track-category="navigation"
            >
              <LayoutDashboardIcon className="h-4 w-4" />
              <span>{t("nav.adminDashboard", "Admin Dashboard")}</span>
            </DropdownMenuItem>
          </>
        )}
        {isAdmin && (
          <>
            <DropdownMenuItem
              onClick={() => { tap(); go({ to: "/settings/donation" }); }}
              data-track-id="menu:donation-settings"
              data-track-event="nav_click"
              data-track-type="menu-item"
              data-track-category="navigation"
            >
              <HeartIcon className="h-4 w-4" />
              <span>{t("settings.donation.title", "Donation Settings")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => { tap(); go({ to: "/settings/bank" }); }}
              data-track-id="menu:bank-settings"
              data-track-event="nav_click"
              data-track-type="menu-item"
              data-track-category="navigation"
            >
              <BanknoteIcon className="h-4 w-4" />
              <span>{t("settings.bank.title", "Bank Settings")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => { tap(); go({ to: "/settings/sepay" }); }}
              data-track-id="menu:sepay-settings"
              data-track-event="nav_click"
              data-track-type="menu-item"
              data-track-category="navigation"
            >
              <CreditCardIcon className="h-4 w-4" />
              <span>{t("settings.sepay.title", "SePay Settings")}</span>
            </DropdownMenuItem>
          </>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={() => { warning(); logout(); }}>
          <LogOutIcon
            className={cn("h-4 w-4", "text-destructive")}
          />
          <span className={cn("text-destructive")}>
            {isLoggingOut ? t("auth.loggingOut") : t("auth.logout")}
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ============ Helper Components ============

type ItemIconProps = {
  icon: React.ReactNode;
  isActive?: boolean;
};

function ItemIcon({ icon, isActive }: ItemIconProps) {
  const iconClassName = cn("w-5 h-5 shrink-0", {
    "text-primary": isActive,
    "text-muted-foreground": !isActive,
  });

  if (!icon) {
    return <ListIcon className={iconClassName} />;
  }

  // If icon is already a React element, clone it with the correct className
  if (React.isValidElement(icon)) {
    const existingClassName =
      (icon as React.ReactElement<{ className?: string }>).props?.className || "";
    return React.cloneElement(
      icon as React.ReactElement<{ className?: string }>,
      {
        className: cn(iconClassName, existingClassName),
      }
    );
  }

  return <>{icon}</>;
}

// ============ Utility Functions ============

function getDisplayName(
  item: TreeMenuItem,
  t: (key: string) => string
): string {
  const label = item.meta?.label ?? item.label ?? item.name;

  if (typeof label === "string" && label.includes(".")) {
    return t(label);
  }

  // Map resource names to translation keys
  const translationMap: Record<string, string> = {
    Dashboard: "dashboard.title",
    Groups: "groups.title",
    Friends: "friends.title",
    Connections: "connections.title",
    Balances: "balances.title",
    Insights: "analytics.spendingInsights",
    Reports: "reports.title",
    Settings: "settings.title",
  };

  return translationMap[label] ? t(translationMap[label]) : label;
}

NavBar.displayName = "NavBar";
