// Builds shared/kanji.json: the characters, readings and meanings for each JLPT level.
// Source: KANJIDIC and Jonathan Waller's JLPT lists, via davidluzgouveia/kanji-data.
// The source file also has WaniKani fields (wk_*). They're never copied.
import { writeFileSync } from 'node:fs';

const SOURCE = 'https://raw.githubusercontent.com/davidluzgouveia/kanji-data/master/kanji.json';

type Entry = { jlpt_new: number | null; meanings: string[]; readings_on: string[]; readings_kun: string[] };

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`Could not download the kanji list: ${response.status}`);
const source = (await response.json()) as Record<string, Entry>;

const levels: Record<string, Record<string, [on: string, kun: string, meaning: string]>> = { 5: {}, 4: {}, 3: {}, 2: {}, 1: {} };
for (const [char, entry] of Object.entries(source)) {
  if (!entry.jlpt_new) continue;
  // KANJIDIC lists radical names among the meanings, such as "River Radical (no. 47)".
  const plain = entry.meanings.filter((meaning) => !/radical/i.test(meaning));
  levels[entry.jlpt_new]![char] = [
    entry.readings_on.join(' '),
    entry.readings_kun.join(' '),
    (plain.length ? plain : entry.meanings).slice(0, 3).join(', '),
  ];
}

writeFileSync(new URL('../shared/kanji.json', import.meta.url), `${JSON.stringify(levels)}\n`);
for (const level of [5, 4, 3, 2, 1]) console.log(`N${level}: ${Object.keys(levels[level]!).length}`);
