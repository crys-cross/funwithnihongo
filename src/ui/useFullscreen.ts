import { useEffect, useState } from 'react';

const supported = typeof document !== 'undefined' && document.fullscreenEnabled === true;

export function useFullscreen() {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const update = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  // A browser may refuse. The site works the same either way, so carry on in the window.
  const enter = () => document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  const leave = () => document.exitFullscreen().catch(() => {});
  return { supported, active, enter, toggle: () => (active ? leave() : enter()) };
}
