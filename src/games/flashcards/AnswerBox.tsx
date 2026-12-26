import { type AnimationEvent, type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { isCorrect } from '../../../shared/answers.ts';
import { cue } from '../../scene/cues.ts';
import { play } from '../../sound.ts';
import { Leftovers } from './leftovers.ts';

type Props = { char: string | undefined; ready: boolean; onCorrect: (text: string) => void; onHelp: () => void; helped: boolean };

/** Accepts an answer as soon as it matches. Enter checks it by hand. */
export function AnswerBox({ char, ready, onCorrect, onHelp, helped }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leftovers] = useState(() => new Leftovers());

  useEffect(() => { input.current?.focus(); }, [ready]);

  const check = (typed: string) => {
    if (!char || !ready) return setText('');
    const value = leftovers.filter(char, typed, performance.now());
    if (!isCorrect(char, value)) return setText(value);
    leftovers.answered(char, value, performance.now());
    setText('');
    setWrong(false);
    onCorrect(value);
  };

  const change = (event: FormEvent<HTMLInputElement>) => {
    const { value } = event.currentTarget;
    // Japanese keyboards compose: wait until kana is confirmed. Android also "composes" plain
    // letters, which can be checked straight away.
    if ((event.nativeEvent as InputEvent).isComposing && !/^[a-z' -]*$/i.test(value)) return setText(value);
    check(value);
  };

  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    // 229 is an Enter that only confirms a Japanese composition.
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!ready || !char || !text.trim()) return;
    if (isCorrect(char, text)) return check(text);
    setWrong(true);
    play('wrong');
    cue({ kind: 'moment', what: 'wrong' });
    input.current?.select();
  };

  return (
    <div className={`answer${wrong ? ' is-wrong' : ''}`} onAnimationEnd={(e: AnimationEvent) => { if (e.animationName === 'shake') setWrong(false); }}>
      <input
        ref={input}
        value={text}
        onChange={change}
        onCompositionEnd={(e) => check(e.currentTarget.value)}
        onKeyDown={keys}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={focused ? 'ka, か…' : 'Tap to type'}
        aria-label="Your answer, in romaji or kana"
        enterKeyHint="done"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={40}
      />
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
