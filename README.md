# Fun with Nihongo

A night market of small games for learning Japanese. Every game can be played alone or as a two-player race:

- **Flashcards:** read hiragana, katakana or kanji, and type how it sounds.
- **Brushwork:** see how it sounds, and write the character by hand.
- **Lucky Numbers:** see a number and type it in Japanese, or see it in kanji and type the digits. Up to a trillion.
- **Crayon Words:** read a word, with a crayon picture as a clue, and type the English.

## Run it
Needs Node 22.18 or newer.

```bash
npm install
npm run dev      # http://localhost:5173, plus a Network address for phones on the same Wi-Fi
```

To race someone from this computer, open `localhost` and start a coop room. The QR code uses this computer's Wi-Fi address, so a phone on the same Wi-Fi can join.

On Windows with WSL, phones are blocked until you allow them once. In PowerShell as administrator, run `scripts/allow-wifi.ps1`. It opens only the game's ports (5173 and 4173), and only to devices on your network. Add `-Remove` to undo it. It also needs `networkingMode=mirrored` under `[wsl2]` in `.wslconfig`.

## Check it
```bash
npm run check && npm test && npm run build
npm start        # the built site, at http://localhost:4173
```

## Repaint the scenery
The painted street is checked in, so you only need this after changing `scripts/paint/`. It needs Chrome.

```bash
npm run paint                      # everything, about a minute
npm run paint -- --only=houses     # one image
```

## Put it online
The site goes on Netlify and the race server on Render, both on free plans and both from `main`.

1. In Render, choose **New > Blueprint** and pick this repository. `render.yaml` holds the settings.
2. Put the address Render gives you in `VITE_RACE_SERVER` in `netlify.toml`, and push.
3. If the site's address changes, update `SITE_HOSTS` in `render.yaml`. Other sites are refused.

The race server sleeps when nobody is racing, so the first race can take about a minute to start. Publishing a server change ends any race in progress.

## Add a game
1. Write its rules in `shared/games/<id>.ts`, and add them to `server/games.ts`.
2. Build its card, input and settings in `src/games/<id>/`. `src/round/kit.ts` lists what a game supplies.
3. Give it a cat in `src/scene/cat.ts` and `src/scene/keepers.ts`.
4. Replace a closed stall in `src/games/registry.ts` with an open one.

## Licences
The files in `shared/strokes/` come from [KanjiVG](https://kanjivg.tagaini.net) and are under CC BY-SA 3.0. `npm run strokes` rebuilds them.
