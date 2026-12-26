import { useEffect, useState } from 'react';
import { useMotion } from '../../ui/useMotion.ts';

const LENGTH = 800;

/** A score that counts up to where it ended. The real number is always there, for its width and for screen readers. */
export function CountUp({ to }: { to: number }) {
  const motion = useMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!motion) return;
    const from = performance.now();
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (performance.now() - from) / LENGTH);
      setShown(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, motion]);
  if (!motion || shown === to) return <>{to}</>;
  return <span className="count-up"><i>{to}</i><b aria-hidden="true">{shown}</b></span>;
}
