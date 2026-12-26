import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { reveal } from '../../../shared/answers.ts';
import { scriptOf } from '../../../shared/deck.ts';
import { cue, type Luck } from '../../scene/cues.ts';
import { setMood, STREET } from '../../sound.ts';
import { fortunes } from './fortune.ts';
import { whenResized } from './layout.ts';
import { restingSpots } from './openSky.ts';
import { Perch, usePerch } from './Perch.tsx';
import { perchOn } from './perch.ts';

type Props = {
  title: string; children: ReactNode; helped: string[]; actions: ReactNode;
  /** Left out when a race stops early. */
  luck?: Luck;
};

/** A paper fortune (おみくじ), like the ones drawn at a shrine. */
function Fortune({ luck, onLanded }: { luck: Luck; onLanded: () => void }) {
  const paper = useRef<HTMLDivElement>(null);
  const landed = useRef(onLanded);
  // Also settles if the animation is cut short, or there isn't one.
  useEffect(() => {
    let here = true;
    const falling = paper.current!.getAnimations().map((animation) => animation.finished);
    void Promise.allSettled(falling).then(() => { if (here) landed.current(); });
    return () => { here = false; };
  }, []);
  const { name, reading, english, line } = fortunes[luck];
  return (
    <div className="fortune">
      <div className="omikuji" ref={paper}>
        <p className="omikuji-name" lang="ja"><small>{reading}</small>{name}</p>
        <p><strong>{english}</strong> {line}</p>
      </div>
    </div>
  );
}

export function Results({ title, children, helped, actions, luck }: Props) {
  const results = useRef<HTMLDivElement>(null);

  // The lanterns from this round spread out around the words.
  useLayoutEffect(() => {
    const round = results.current!.closest('.round')!;
    const spread = () => {
      const view = round.getBoundingClientRect();
      const words = [...results.current!.children].map((el) => el.getBoundingClientRect());
      const around = {
        left: Math.min(...words.map((box) => box.left)) - 24, right: Math.max(...words.map((box) => box.right)) + 24,
        top: Math.min(...words.map((box) => box.top)) - 24, bottom: Math.max(...words.map((box) => box.bottom)) + 24,
      };
      cue({ kind: 'scatter', to: restingSpots(300, 0, view, [around]) });
    };
    spread();
    // Again when a phone keyboard closes, or a new line moves the words.
    return whenResized([round, results.current!], spread);
  }, []);

  // The stall cat waits for the paper to land, then sits on it.
  const [landed, setLanded] = useState(false);
  usePerch(() => {
    const slip = results.current!.querySelector('.fortune');
    if (!slip || !landed) return null;
    const { left, right, top } = slip.getBoundingClientRect();
    const view = results.current!.getBoundingClientRect();
    const others = [...results.current!.children, ...document.querySelectorAll('.corner')].filter((el) => el !== slip).map((el) => el.getBoundingClientRect());
    const seat = perchOn([{ left, right: right - 8, top: view.top, bottom: top }], view, others);
    return seat && { ...seat, luck };
  });

  // The finish tune and the volley come first, then the street's music drifts back.
  useEffect(() => {
    const timer = setTimeout(() => setMood(STREET), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="results" ref={results}>
      <h1>{title}</h1>
      {children}
      {luck && <Fortune luck={luck} onLanded={() => setLanded(true)} />}
      <div className="actions">{actions}</div>
      {helped.length > 0 && (
        <section className="review" aria-labelledby="review-title">
          <h2 id="review-title">Cards you looked up</h2>
          <ul>
            {helped.slice(0, 12).map((char) => {
              const { answers, meaning } = reveal(char);
              return <li key={char}><b lang="ja">{char}</b><span>{answers.map((a) => a.romaji).join(', ')}{meaning && <small>{meaning}</small>}</span></li>;
            })}
          </ul>
          {helped.length > 12 && <p>And {helped.length - 12} more.</p>}
        </section>
      )}
    </div>
  );
}

/** The card just answered, so its meaning can be read without stopping. */
export function LastCard({ char, deck, hint }: {
  char: string | undefined; deck: string[];
  /** The card on screen, once its answer is shown. Used where the card is too small to hold it. */
  hint?: string;
}) {
  const known = char ? reveal(char) : null;
  return (
    // Kanji meanings can be long. Keeping two lines free all round stops the card from changing size.
    <div className={`last-card${deck.some((c) => scriptOf(c) === 'kanji') ? ' is-wordy' : ''}`}>
      {hint && <p className="last-hint" aria-hidden="true">{reveal(hint).answers.map((a) => a.romaji).join(', ')}</p>}
      <p>{known && <><b lang="ja">{char}</b> {known.answers.map((a) => a.romaji).join(', ')}{known.meaning && `: ${known.meaning}`}</>}</p>
      <Perch />
    </div>
  );
}
