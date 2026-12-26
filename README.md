# Fun with Nihongo

A night market of small games for learning Japanese. The first stall is a flashcard game for hiragana, katakana and kanji, played alone or as a two-player race.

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

## Put it online
`netlify.toml` holds the settings. Coop uses Netlify Server, which needs a credit-based Netlify plan. Publishing ends any race in progress.

## Add a game
Replace a closed stall in `src/games/registry.ts` with an open one that points to a component in `src/games/<id>/`.
