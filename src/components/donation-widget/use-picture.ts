import { useEffect, useState } from "react";

/** The address once it has loaded; null while it has not, or when it cannot. */
export function usePicture(src: string | null): string | null {
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    if (!src) return;
    let current = true;
    const img = new Image();
    img.onload = () => { if (current) setLoaded(src); };
    img.src = src;
    return () => { current = false; };
  }, [src]);
  return src && loaded === src ? src : null;
}
