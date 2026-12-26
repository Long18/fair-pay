import { useMemo } from "react";
import { useAdminTranslation } from "../i18n";
import type { Scene, StageId, StepLabel, Track } from "./flow";
import type { JourneySource } from "./use-debt-journey";

const DAY_MS = 86_400_000;
const VIETNAM_OFFSET_MS = 7 * 3_600_000;
const vietnamDay = (at: number) => Math.floor((at + VIETNAM_OFFSET_MS) / DAY_MS);

/** Every sentence of the page, in the admin's language. */
export function useJourneyText(source: JourneySource | undefined) {
  const { tAdmin, locale } = useAdminTranslation();

  return useMemo(() => {
    const t = (key: string, options?: Record<string, unknown>) =>
      tAdmin(`layout.debtJourney.${key}`, options);
    const format = (options: Intl.DateTimeFormatOptions) => {
      const formatter = new Intl.DateTimeFormat(locale, { ...options, timeZone: "Asia/Ho_Chi_Minh" });
      return (value: string | number) => formatter.format(new Date(value));
    };
    const time = format({ hour: "2-digit", minute: "2-digit", hour12: false });
    const shortDate = format({ day: "numeric", month: "numeric" });
    const fullDate = format({ day: "numeric", month: "numeric", year: "numeric" });

    /** People who have not joined yet are known by their email. */
    const name = (id: string) => source?.people.get(id)?.name || id;
    const expenseTitle = (id: string, at: number) =>
      (source?.ledger.expenseAt(id, at) ?? source?.ledger.expenseAt(id, Date.now()))?.title ?? "…";
    const ago = (iso: string) => {
      const days = vietnamDay(Date.now()) - vietnamDay(Date.parse(iso));
      if (days <= 0) return t("today");
      return days === 1 ? t("yesterday") : t("daysAgo", { count: days });
    };
    const when = (iso: string) => {
      const days = vietnamDay(Date.now()) - vietnamDay(Date.parse(iso));
      return `${days > 1 ? shortDate(iso) : ago(iso)}, ${time(iso)}`;
    };
    const duration = (seconds: number) => {
      const total = Math.round(seconds);
      const m = Math.floor(total / 60);
      const s = total % 60;
      if (!m) return t("seconds", { s });
      return s ? t("minutesSeconds", { m, s }) : t("minutes", { m });
    };
    const step = (label: StepLabel, at: number) => t(`steps.${label.key}`, {
      count: label.count,
      name: label.person && name(label.person),
      title: label.expenseId && expenseTitle(label.expenseId, at),
    });
    const sceneTitle = (scene: Scene, at: number): string => {
      const title = scene.view === "expense" ? expenseTitle(scene.id, at)
        : scene.view === "debt" ? t(scene.paid ? "scenes.debtPaid" : "scenes.debt", { name: name(scene.with) })
        : scene.open ? t("scenes.homeOpen", { name: name(scene.open) })
        : t("scenes.home");
      return scene.failed ? t("scenes.failed", { title }) : title;
    };
    const personNote = (track: Track) => {
      if (track.stage !== "away") return track.lastSeen ? ago(track.lastSeen) : "";
      return track.person.reminded_at ? t("reminded", { when: ago(track.person.reminded_at) }) : t("neverReminded");
    };

    return { t, name, ago, when, time, fullDate, duration, step, sceneTitle, personNote, stage: (id: StageId) => t(`stages.${id}`) };
  }, [tAdmin, locale, source]);
}

export type JourneyText = ReturnType<typeof useJourneyText>;
