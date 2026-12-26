/** A small on/off setting, written out in words. */
export function Toggle({ name, on, onToggle }: { name: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="text-button" role="switch" aria-checked={on} aria-label={name} onClick={onToggle}>
      {name}: {on ? 'on' : 'off'}
    </button>
  );
}
