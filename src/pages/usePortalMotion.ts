import { useEffect, useState } from "react";

const preference = "(prefers-reduced-motion: reduce)";

export function usePortalMotion() {
  const [reduced, setReduced] = useState(() => matchMedia(preference).matches);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const media = matchMedia(preference);
    const sync = () => setReduced(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return { reduced, paused, setPaused };
}

export function useRotation(count: number, interval: number, stopped: boolean) {
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    if (stopped) return;
    const timer = window.setInterval(() => setCurrent(index => (index + 1) % count), interval);
    return () => clearInterval(timer);
  }, [count, interval, stopped]);
  return [current, setCurrent] as const;
}
