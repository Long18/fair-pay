import type { NotificationProvider } from "@refinedev/core";
import { gooeyToast as toast } from "goey-toast";

export function useNotificationProvider(): NotificationProvider {
  return {
    open: ({ key, type, message, description }) => {
      switch (type) {
        case "success":
          toast.success(message, {
            id: key,
            description,
          });
          return;

        case "error":
          toast.error(message, {
            id: key,
            description,
          });
          return;

        default:
          return;
      }
    },
    close: (id) => {
      toast.dismiss(id);
    },
  };
}
