import { useLocation, Outlet } from "react-router";
import { motion } from "framer-motion";
import {
  DISTANCE,
  DURATION_S,
  EASING,
  isFirstPaintNavigation,
  useReducedMotion,
} from "@/lib/motion";

/**
 * Page transition around react-router's <Outlet />: the new page shows at once and fades in.
 * `quick` is the admin version, shorter and without movement.
 */
export function AnimatedOutlet({ quick = false }: { quick?: boolean }) {
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();
  // On a cold load the layout shell plays its own entrance.
  const skipEnter = isFirstPaintNavigation() || reducedMotion;

  return (
    <motion.div
      key={pathname}
      initial={skipEnter ? false : { opacity: 0, y: quick ? 0 : DISTANCE.rise }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: quick ? DURATION_S.micro : DURATION_S.normal,
        ease: EASING.out,
      }}
      style={{ width: "100%" }}
    >
      <Outlet />
    </motion.div>
  );
}
