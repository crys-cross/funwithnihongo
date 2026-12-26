import './words.css';
import type { CSSProperties } from 'react';
import { wordRules, type WordSettings } from '../../../shared/games/words.ts';
import { continuesMeaning, isMeaning, readCard } from '../../../shared/words/words.ts';
import { AnswerBox } from '../../round/AnswerBox.tsx';
import { Game } from '../../round/Game.tsx';
import type { Kit } from '../../round/kit.ts';
import type { GameProps } from '../registry.ts';
import { Drawing } from './Drawing.tsx';
import { names, wordOptions } from './options.tsx';
import { colorsOf, loadPictures, picturesReady } from './pictures.ts';

// They're small, so fetch them while the player picks settings. A phone only opens its keyboard if the round appears within the tap.
void loadPictures(null).catch(() => {});

const checks = { isCorrect: isMeaning, continues: continuesMeaning };
const english = (card: string) => readCard(card)?.word.english[0] ?? '';
const crayon = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--crayon-${name}`).trim();

/** The other way the word is written, if there is one. */
function otherForm(card: string) {
  const read = readCard(card);
  return read && Object.values(read.word.forms).find((form) => form !== read.text);
}

const kit: Kit<WordSettings, ReturnType<typeof wordOptions.toDraft>> = {
  id: 'words',
  rules: wordRules,
  prepare: loadPictures,
  prepared: picturesReady,
  Face({ card }) {
    const text = readCard(card)?.text ?? '';
    return <div className="word" style={{ '--letters': Math.max(3, text.length) } as CSSProperties}><Drawing card={card} live /><b lang="ja">{text}</b></div>;
  },
  Note({ card, answer }) {
    const category = readCard(card)?.word.category;
    return answer ? <span className="card-answer">{english(card)}</span> : <span className="card-script">{category && names[category].toLowerCase()}</span>;
  },
  Input: (props) => <AnswerBox {...props} checks={checks} example="apple…" label="Your answer, in English" />,
  Said({ card }) {
    const other = otherForm(card);
    return <><b lang="ja">{readCard(card)?.text}</b> {other && <span lang="ja">{other} </span>}{english(card)}</>;
  },
  wordy: () => false,
  answer: english,
  Reviewed({ card }) {
    const other = otherForm(card);
    return <><Drawing card={card} /><span><span lang="ja">{readCard(card)?.text}{other && ` ${other}`}</span><small>{english(card)}</small></span></>;
  },
  colors(card) {
    const [main, heart = main] = colorsOf(card).map(crayon);
    return main && heart ? [main, heart] : undefined;
  },
  options: wordOptions,
};

export default function CrayonWords(props: GameProps) {
  return <Game kit={kit as unknown as Kit} {...props} />;
}
