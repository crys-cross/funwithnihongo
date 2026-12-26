import { continuesReading, reveal } from '../../../shared/answers.ts';
import { scriptOf, type Settings } from '../../../shared/deck.ts';
import { flashcards } from '../../../shared/games/flashcards.ts';
import { AnswerBox } from '../../round/AnswerBox.tsx';
import { Game } from '../../round/Game.tsx';
import type { Kit } from '../../round/kit.ts';
import { scriptOptions } from '../../round/scriptOptions.tsx';
import type { GameProps } from '../registry.ts';

const checks = { isCorrect: flashcards.isCorrect, continues: continuesReading };
const romaji = (card: string) => reveal(card).answers.map((a) => a.romaji).join(', ');

const kit: Kit<Settings, ReturnType<typeof scriptOptions.toDraft>> = {
  id: 'flashcards',
  rules: flashcards,
  Face: ({ card }) => <b lang="ja" data-length={card.length}>{card}</b>,
  Note: ({ card, answer }) => (answer ? <span className="card-answer">{romaji(card)}</span> : <span className="card-script">{scriptOf(card)}</span>),
  Input: (props) => <AnswerBox {...props} checks={checks} example="ka, か…" label="Your answer, in romaji or kana" />,
  Said({ card }) {
    const { meaning } = reveal(card);
    return <><b lang="ja">{card}</b> {romaji(card)}{meaning && `: ${meaning}`}</>;
  },
  wordy: (deck) => deck.some((card) => scriptOf(card) === 'kanji'),
  answer: romaji,
  Reviewed({ card }) {
    const { meaning } = reveal(card);
    return <><b lang="ja">{card}</b><span>{romaji(card)}{meaning && <small>{meaning}</small>}</span></>;
  },
  options: scriptOptions,
};

export default function Flashcards(props: GameProps) {
  return <Game kit={kit as unknown as Kit} {...props} />;
}
