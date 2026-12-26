import { useEffect } from 'react';

/** Keeps --visible-height and --visible-top in step with the space left above a phone keyboard. */
export function useVisibleArea() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement.style;
    const update = () => {
      root.setProperty('--visible-height', `${viewport.height}px`);
      root.setProperty('--visible-top', `${viewport.offsetTop}px`);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      root.removeProperty('--visible-height');
      root.removeProperty('--visible-top');
    };
  }, []);
}
