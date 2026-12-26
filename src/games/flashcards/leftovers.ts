import { continuesReading, isCorrect } from '../../../shared/answers.ts';

// A short wait for the first extra key, since nobody reads the next card that fast,
// then longer while the keys keep coming.
const FIRST_GAP = 350;
const NEXT_GAP = 700;

/**
 * Keeps the end of one answer from landing on the next card. "ta" clears 食 at once,
 * so the "beru" of someone typing "taberu" is held back here.
 */
export class Leftovers {
  private last: { char: string; typed: string; held: string; until: number } | null = null;

  answered(char: string, typed: string, now: number) {
    this.last = { char, typed, held: '', until: now + FIRST_GAP };
  }

  /** What belongs in the box for `char`, given what was just typed there. */
  filter(char: string, value: string, now: number): string {
    const { last } = this;
    if (!last || !value) return value;
    const typed = last.typed + value;
    if (now < last.until && continuesReading(last.char, typed)) {
      this.last = { ...last, typed, held: last.held + value, until: now + NEXT_GAP };
      return '';
    }
    this.last = null;
    // After ん, the "n" of "na" looks like the end of "nn". If what was held back makes sense
    // on this card, it was meant for it.
    const restored = last.held + value;
    return last.held && (isCorrect(char, restored) || continuesReading(char, restored)) ? restored : value;
  }
}
