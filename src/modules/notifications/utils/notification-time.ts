import { formatDistanceToNow } from "date-fns";
import { enUS, vi } from "date-fns/locale";

export function formatNotificationTime(createdAt: string, language: string): string {
  return formatDistanceToNow(new Date(createdAt), {
    addSuffix: true,
    locale: language.startsWith("vi") ? vi : enUS,
  });
}
