import { useEffect, useState } from 'react';

/** Frames per second: a rolling one-second count of animation frames, refreshed twice a second. */
export function useFps(): number {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let raf = 0;
    const frames: number[] = [];
    let lastReport = performance.now();
    const tick = (t: number) => {
      frames.push(t);
      while (frames.length && frames[0] < t - 1000) frames.shift();
      if (t - lastReport > 500) {
        lastReport = t;
        setFps(frames.length);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return fps;
}
