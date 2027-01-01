import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getInitials } from "@/components/user-display";
import { Notification } from "../types";
import { getNotificationMeta } from "./notification-theme";

interface NotificationToastProps {
  notification: Notification;
}

export const NotificationToast = ({ notification }: NotificationToastProps) => {
  const meta = getNotificationMeta(notification.type);
  const Icon = meta.icon;
  const { t } = useTranslation();
  const actorName = notification.actor_name || t("notifications.systemActor", "FairPay");

  return (
    <div className="flex items-start gap-3 w-full">
      {/* Avatar with type badge */}
      <div className="relative flex-shrink-0">
        <Avatar owner={actorName} className="h-10 w-10">
          {notification.actor_avatar ? (
            <AvatarImage
              src={notification.actor_avatar}
              alt={actorName}
            />
          ) : null}
          <AvatarFallback className="text-xs font-medium bg-muted">
            {getInitials(actorName)}
          </AvatarFallback>
        </Avatar>
        <div
          className={cn(
            "absolute -bottom-0.5 -right-0.5 flex items-center justify-center",
            "h-5 w-5 rounded-full border-2 border-popover",
            meta.colors.surface,
            meta.colors.border
          )}
        >
          <Icon className={cn("h-2.5 w-2.5", meta.colors.icon)} />
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground leading-snug line-clamp-2">
          <span className="font-semibold">{actorName}</span>
          {" "}
          <span className="text-muted-foreground">{t(`notifications.messages.${notification.type}`, notification.message)}</span>
        </p>
        <p className="text-xs text-primary font-medium mt-1">{t("notifications.justNow", "Just now")}</p>
      </div>
    </div>
  );
};
