const BASIC = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
const VOICED = 'がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ';
const COMBINED = [...'きしちにひみりぎじびぴ'].flatMap((first) => [...'ゃゅょ'].map((second) => first + second));

/** Hiragana and katakana sit in the same order in Unicode, 0x60 apart. */
const toKatakana = (kana: string) => String.fromCharCode(...[...kana].map((c) => c.charCodeAt(0) + 0x60));

export const hiragana = { basic: [...BASIC], all: [...BASIC, ...VOICED, ...COMBINED] };
export const katakana = { basic: hiragana.basic.map(toKatakana), all: hiragana.all.map(toKatakana) };
