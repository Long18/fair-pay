import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { ErrorBoundary } from "@/components/error-boundary";
import { Button } from "@/components/ui/button";
import { HOME_TABLE_PLAY, HOME_TABLE_STAGE, HomeTablePoster } from "@/modules/home-table/HomeTablePoster";

const HomeTable = lazy(() => import("@/modules/home-table/HomeTable"));

type TableMode = "waiting" | "live" | "still" | "off";

function firstMode(): TableMode {
  const device = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (!document.createElement("canvas").getContext("webgl2")) return "off";
  const light =
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    device.connection?.saveData ||
    (device.deviceMemory !== undefined && device.deviceMemory <= 2);
  return light ? "still" : "waiting";
}

export function GuestLandingHero() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<TableMode>(firstMode);
  // The table is a bonus: when it cannot load, the page stays a normal page.
  const turnOff = useCallback(() => setMode("off"), []);

  // three.js waits until the page itself is on screen and quiet.
  useEffect(() => {
    if (mode !== "waiting") return;
    const start = () => setMode("live");
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(start, 300);
      return () => clearTimeout(timer);
    }
    const id = requestIdleCallback(start, { timeout: 1500 });
    return () => cancelIdleCallback(id);
  }, [mode]);

  const still = (
    <>
      <div className={HOME_TABLE_STAGE}>
        <HomeTablePoster />
      </div>
      <div className={HOME_TABLE_PLAY}>
        {mode === "waiting" || mode === "live" ? <div className="hidden min-h-[60px] sm:block" /> : null}
        <p className="min-h-[3em] text-balance text-[15px] lg:text-pretty">
          {t(mode === "off" ? "guest.table.about" : "guest.table.intro")}
        </p>
        {mode === "still" ? (
          <Button variant="outline" className="h-10" onClick={() => setMode("live")}>
            {t("guest.table.open")}
          </Button>
        ) : mode === "off" ? null : (
          <Button variant="outline" className="h-10" disabled>
            {t("guest.table.solve")}
          </Button>
        )}
      </div>
    </>
  );

  return (
    <section className="mx-auto grid w-full max-w-lg grid-cols-1 pb-10 pt-2 lg:max-w-none lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-2 lg:pt-4">
      <div className="space-y-2 text-center lg:pt-[clamp(1.5rem,7vh,4.5rem)] lg:text-left">
        <h1 className="text-balance text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
          {t("guest.hero.title", "Chia tiền công bằng, minh bạch")}
        </h1>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base">
          {t("guest.hero.subtitle", "FairPay giúp bạn theo dõi nợ, nhóm chi phí và thanh toán dễ dàng.")}
        </p>
      </div>

      {mode === "live" ? (
        <ErrorBoundary context="Home table" onError={turnOff} fallback={still}>
          <Suspense fallback={still}>
            <HomeTable onFail={turnOff} />
          </Suspense>
        </ErrorBoundary>
      ) : (
        still
      )}

      <div className="mt-5 flex w-full flex-col gap-3 lg:mt-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
          <Button asChild size="lg" className="min-h-11 w-full sm:w-auto">
            <Link to="/register">{t("guest.hero.ctaSignup", "Đăng ký miễn phí")}</Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="min-h-11 w-full sm:w-auto">
            <Link to="/login">{t("guest.hero.ctaLogin", "Đăng nhập")}</Link>
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground lg:text-left">
          {t("guest.hero.calculatorLead", "Chưa cần tài khoản?")}{" "}
          <Link to="/tools/expense-calculator" className="font-medium text-primary hover:underline">
            {t("guest.hero.calculatorLink", "Thử máy tính chia tiền")}
          </Link>
        </p>
      </div>
    </section>
  );
}
