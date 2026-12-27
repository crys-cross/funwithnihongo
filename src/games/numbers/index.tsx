import './numbers.css';
import type { CSSProperties } from 'react';
import { toRomaji } from 'wanakana';
import { continuesNumber, isKanji, isNumber, kanjiGroups, LONGEST, numbers, type NumberSettings, readingOf, showReading, valueOf } from '../../../shared/games/numbers.ts';
import { AnswerBox } from '../../round/AnswerBox.tsx';
import { Game } from '../../round/Game.tsx';
import type { InputProps, Kit } from '../../round/kit.ts';
import type { GameProps } from '../registry.ts';
import { Abacus } from './Abacus.tsx';
import { numberOptions, plain } from './options.tsx';

const checks = { isCorrect: isNumber, continues: continuesNumber };
/** Enough rods for a trillion. Every card has them all, so they don't hint at how long the number is. */
const RODS = 13;
/** From here on, answers can need two lines. */
const LONG = 1000;

const said = (card: string) => readingOf(valueOf(card)).join('');
/** What to type for this card. */
const answer = (card: string) => (isKanji(card) ? plain(valueOf(card)) : said(card));
const shownAs = (card: string) => (isKanji(card) ? card : plain(valueOf(card)));

/** The number as large as it fits. Long kanji go on lines of their own at 億 and 万. */
function Face({ card }: { card: string }) {
  const groups = isKanji(card) ? kanjiGroups(valueOf(card)) : [plain(valueOf(card))];
  const lines = card.length > 5 ? groups : [groups.join('')];
  // How wide the longest line is, in letters. Digits are about half as wide as kanji, and commas less.
  const letters = Math.max(...lines.map((line) => [...line].reduce((sum, char) => sum + (char === ',' ? 0.32 : isKanji(card) ? 1.02 : 0.62), 0)));
  return (
    <b className="number" lang="ja" style={{ '--letters': letters, '--lines': lines.length } as CSSProperties}>
      {lines.map((line) => <span key={line}>{line}</span>)}
    </b>
  );
}

const Reading = ({ card }: { card: string }) => <span className="reading" lang="ja">{readingOf(valueOf(card)).map((piece, i) => <i key={i}>{piece}</i>)}</span>;

function Input(props: InputProps) {
  return (props.card && isKanji(props.card)
    ? <AnswerBox {...props} checks={checks} longest={LONGEST} inputMode="numeric" example="342…" label="The number, in digits" />
    : <AnswerBox {...props} checks={checks} longest={LONGEST} shown={showReading} example="san, さん…" label="The number in Japanese, in romaji or kana" />);
}

const kit: Kit<NumberSettings, ReturnType<typeof numberOptions.toDraft>> = {
  id: 'numbers',
  rules: numbers,
  Face,
  Note: ({ card, answer: open }) => (
    <>
      {open
        ? <span className="card-answer">{isKanji(card) ? answer(card) : <><Reading card={card} /><small>{readingOf(valueOf(card)).map((piece) => toRomaji(piece)).join(' ')}</small></>}</span>
        : <span className="card-script">{isKanji(card) ? 'type the digits' : 'type how it’s said'}</span>}
      <Abacus key={String(open)} value={open ? valueOf(card) : 0} rods={RODS} />
    </>
  ),
  Input,
  Said: ({ card }) => <><Abacus key={card} value={valueOf(card)} rods={Math.max(3, String(valueOf(card)).length)} /> <b className="reading" lang="ja">{isKanji(card) ? kanjiGroups(valueOf(card)).map((group) => <i key={group}>{group}</i>) : shownAs(card)}</b> {isKanji(card) ? <span>{answer(card)}</span> : <Reading card={card} />}</>,
  wordy: (deck) => deck.some((card) => valueOf(card) >= LONG),
  answer,
  Reviewed: ({ card }) => <span className="number-review"><span lang="ja">{shownAs(card)}</span><small lang="ja">{answer(card)}</small></span>,
  options: numberOptions,
};

export default function LuckyNumbers(props: GameProps) {
  return <Game kit={kit as unknown as Kit} {...props} />;
}
