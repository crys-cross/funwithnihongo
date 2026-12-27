import { type AnimationEvent, type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { cue } from '../scene/cues.ts';
import { play } from '../sound.ts';
import type { InputProps } from './kit.ts';
import { type Checks, Leftovers } from './leftovers.ts';

type Props = InputProps & {
  checks: Checks; example: string; label: string;
  /** What to show in place of the letters typed, like hiragana for romaji. */
  shown?: (typed: string) => string;
  /** Which keyboard a phone opens. */
  inputMode?: 'text' | 'numeric';
  /** The most characters it takes. */
  longest?: number;
};
/** Where the cursor is. Anywhere but the end, the player needs to see the real letters. */
type Caret = 'end' | 'all' | 'inside';

const caretIn = ({ selectionStart: from, selectionEnd: to, value }: HTMLInputElement): Caret =>
  (from === to && to === value.length ? 'end' : value && from === 0 && to === value.length ? 'all' : 'inside');

/** Accepts an answer as soon as it matches. Enter checks it by hand. */
export function AnswerBox({ card, ready, onCorrect, onHelp, helped, checks, example, label, shown, inputMode, longest = 40 }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  const [focused, setFocused] = useState(false);
  const [caret, setCaret] = useState<Caret>('end');
  const [composing, setComposing] = useState(false);
  /** An answer accepted while the keyboard was still composing it. It may be sent again when that ends. */
  const accepted = useRef<string | null>(null);
  const [leftovers] = useState(() => new Leftovers(checks));

  useEffect(() => { input.current?.focus(); }, [ready]);

  const check = (typed: string, unfinished = false) => {
    const again = accepted.current;
    accepted.current = null;
    // Only once, and never a single key: that could be the start of the next answer.
    if (typed && typed === again && (typed.length > 1 || !unfinished)) {
      input.current!.value = '';
      return setText('');
    }
    if (!card || !ready) return setText('');
    const value = leftovers.filter(card, typed, performance.now());
    if (!checks.isCorrect(card, value)) return setText(value);
    leftovers.answered(card, value, performance.now());
    setText('');
    setWrong(false);
    if (unfinished) accepted.current = typed;
    onCorrect(value);
  };

  const change = (event: FormEvent<HTMLInputElement>) => {
    const { value } = event.currentTarget;
    // Japanese keyboards compose: wait until kana is confirmed. Android also "composes" plain
    // letters, which can be checked straight away.
    const { isComposing } = event.nativeEvent as InputEvent;
    setCaret(caretIn(event.currentTarget));
    if (isComposing && !/^[a-z0-9,' -]*$/i.test(value)) return setText(value);
    check(value, isComposing);
  };

  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    // 229 is an Enter that only confirms a Japanese composition.
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!ready || !card || !text.trim()) return;
    if (checks.isCorrect(card, text)) return check(text);
    setWrong(true);
    play('wrong');
    cue({ kind: 'moment', what: 'wrong' });
    input.current?.select();
  };

  // The real letters stay in the box, because changing them while a phone keyboard is composing can garble them.
  const cover = shown && caret !== 'inside' && !(composing && /[^ -~]/.test(text)) ? shown(text) : text;
  const covered = cover !== text;

  return (
    <div className={`answer${wrong ? ' is-wrong' : ''}`} onAnimationEnd={(e: AnimationEvent) => { if (e.animationName === 'shake') setWrong(false); }}>
      <div className={`answer-box${covered ? ' is-covered' : ''}`}>
        <input
          ref={input}
          value={text}
          onChange={change}
          onSelect={(e) => setCaret(caretIn(e.currentTarget))}
          onCompositionStart={() => { setComposing(true); accepted.current = null; }}
          onCompositionEnd={(e) => { setComposing(false); check(e.currentTarget.value); }}
          onKeyDown={keys}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={focused ? example : 'Tap to type'}
          aria-label={label}
          enterKeyHint="done"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={longest}
          inputMode={inputMode}
        />
        {covered && <span className={`answer-cover${caret === 'all' ? ' is-picked' : ''}`} lang="ja" aria-hidden="true"><span>{cover}{focused && caret === 'end' && <i />}</span></span>}
      </div>
      <button
        type="button" className="plain-button" disabled={!ready || helped}
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => { onHelp(); input.current?.focus(); }}
      >
        Show answer
      </button>
      <p className="visually-hidden" role="status">{wrong ? 'Not quite. Try again.' : ''}</p>
    </div>
  );
}
