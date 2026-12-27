const paths = {
  fullscreen: 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6',
  window: 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13',
  muted: 'M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5',
  left: 'M15 4l-8 8 8 8',
  right: 'M9 4l8 8-8 8',
  close: 'M5 5l14 14M19 5L5 19',
  question: 'M8 9a4 4 0 1 1 5.6 3.6c-1 .5-1.6 1.1-1.6 2.4M12 17.4v2.8',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M13 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M5 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}
