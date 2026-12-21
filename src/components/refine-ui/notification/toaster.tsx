import { useTheme } from "@/components/refine-ui/theme/theme-provider";
import { parseThemeVariant } from "@/lib/theme-palettes";
import { GooeyToaster } from "goey-toast";
import "goey-toast/styles.css";

export function Toaster() {
  const { themeVariant } = useTheme();
  const { mode } = parseThemeVariant(themeVariant);

  // sound off: sonner was silent and the app fires many toasts.
  return <GooeyToaster theme={mode} position="bottom-left" sound={false} />;
}
