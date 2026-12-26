import { reveal } from '../../../shared/answers.ts';
import { type Script, scriptOf } from '../../../shared/deck.ts';

/** Kana that sound like another one also show how they're typed, so there's only one right answer. */
const TYPED: Record<string, string> = { ぢ: 'di', ヂ: 'di', づ: 'du', ヅ: 'du', を: 'wo', ヲ: 'wo' };

/** What the player sees instead of the character. */
export function promptOf(card: string): { title: string; readings: string; script: Script } {
  const { answers, meaning } = reveal(card);
  const script = scriptOf(card);
  if (meaning) return { title: meaning, readings: answers.map((a) => a.kana).join('、'), script };
  const { romaji } = answers[0]!;
  const typed = TYPED[card];
  return { title: typed && typed !== romaji ? `${romaji} (${typed})` : romaji, readings: '', script };
}
