import { Icon } from '../ui/Icon.tsx';

type Props = { disabled: boolean; hinting: boolean; onHelp: () => void };

/** Away from where a submit button would be, so nobody presses it by habit. After a while without input, a bubble says what it does. */
export function ShowAnswer({ disabled, hinting, onHelp }: Props) {
  return (
    <button
      type="button" className={`show-answer${hinting ? ' is-hinting' : ''}`} aria-label="Show answer" disabled={disabled}
      // Keeps a phone's keyboard open.
      onPointerDown={(e) => e.preventDefault()}
      onClick={(e) => { onHelp(); e.currentTarget.closest('.round')?.querySelector<HTMLInputElement>('.answer input')?.focus(); }}
    >
      <span className="show-answer-dot"><Icon name="question" /></span>
      <span className="show-answer-bubble">Show answer</span>
    </button>
  );
}
