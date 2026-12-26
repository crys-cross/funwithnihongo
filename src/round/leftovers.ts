/** Whether an answer is right, and whether it could still become a longer right one. */
export type Checks = { isCorrect: (card: string, typed: string) => boolean; continues: (card: string, typed: string) => boolean };

// A short wait for the first extra key, since nobody reads the next card that fast,
// then longer while the keys keep coming.
const FIRST_GAP = 350;
const NEXT_GAP = 700;

/**
 * Keeps the end of one answer from landing on the next card. "ta" clears 食 at once,
 * so the "beru" of someone typing "taberu" is held back here.
 */
export class Leftovers {
  private checks: Checks;
  private last: { char: string; typed: string; held: string; until: number } | null = null;

  constructor(checks: Checks) { this.checks = checks; }

  answered(char: string, typed: string, now: number) {
    this.last = { char, typed, held: '', until: now + FIRST_GAP };
  }

  /** What belongs in the box for `char`, given what was just typed there. */
  filter(char: string, value: string, now: number): string {
    const { last, checks: { isCorrect, continues } } = this;
    if (!last || !value) return value;
    const typed = last.typed + value;
    if (now < last.until && continues(last.char, typed)) {
      this.last = { ...last, typed, held: last.held + value, until: now + NEXT_GAP };
      return '';
    }
    this.last = null;
    // What was just typed makes sense by itself, so it's a fresh start.
    if (continues(char, value)) return value;
    // After ん, the "n" of "na" looks like the end of "nn". If what was held back makes sense
    // on this card, it was meant for it.
    const restored = last.held + value;
    return last.held && (isCorrect(char, restored) || continues(char, restored)) ? restored : value;
  }
}
