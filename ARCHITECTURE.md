# Architecture

## Stack
- Client: Vite, TypeScript, React, and three.js through React Three Fiber.
- Coop server: one Node process using `ws`. No database, no accounts.
- Hosting: the site is static files on Netlify (`netlify.toml`), and the coop server runs on Render's free plan (`render.yaml`). Both deploy from `main`.

## Layout
| Path | What it is |
|---|---|
| `src/` | The client |
| `src/games/registry.ts` | The one list of games. It drives the stalls, including placeholders, and loads each game's code when it's needed. |
| `src/games/<id>/` | One folder per game: its card, its input and its settings |
| `src/round/` | What every game shares: solo, race, board, clock, results and room client. `kit.ts` lists what a game supplies. |
| `shared/` | Decks, scoring and message types, used by client and server |
| `shared/games/<id>.ts` | One game's rules: settings check, deck and answer check |
| `shared/strokes/`, `shared/words/` | Stroke data for handwriting, and the word lists |
| `server/` | Coop rooms and the server. `start.ts` runs it by itself on Render. |
| `scripts/paint/`, `scripts/chrome.ts` | The painter, and how it runs Chrome |
| `scripts/` | `serve.ts` runs the site and coop on this computer; `kanji.ts` builds the kanji list; `strokes.ts` builds the stroke data; `wifiAddress.ts` picks the address phones should use; `allow-wifi.ps1` lets phones on the local network reach WSL |
| `src/scene/` | The 3D street. Games talk to it only through `cues.ts`. |
| `src/scene/paint/` | The painted scenery, for desktop and phones. Made by `npm run paint`, never by hand. |
| `src/instruments.ts` | Drums, bell, strings and flute, generated in the browser. No audio files. |
| `src/sound.ts` | Sound effects, the mute and music settings, and `setMood`, which tells the music where the player is |
| `src/music.ts` | Festival music, played live from written patterns |

## Rendering
One 3D canvas sits behind everything. Menus, card characters and the answer box are HTML over it, so they stay sharp and accessible. If WebGL fails, the menus and games still work. The sky, cloth, lanterns, embers and fireworks are shaders.

Scenery is painted ahead of time. `npm run paint` renders it with our own code in Chrome and saves it as WebP layers, which are checked in, so Netlify never runs it. Anything that moves is drawn live on top. Phones load smaller layers. If a layer fails to load, plain colors show and the games still work.

`src/scene/paintSpec.ts` says what each layer holds, its size and where it stands. The painter and the site both read it. `painted.ts` is the material they share. Signs, roof colors and goods are drawn live over one shared stall picture, so a new game needs no repainting.

`paintQueue.ts` loads one layer at a time, nearest first, and only the clouds during a game. A layer that fails or takes over 30 seconds is skipped, and tried again when the player is next back on the street. After the browser takes back graphics memory, everything loads again. Tests hold the images to 3 MB on desktop and 1.5 MB on phones.

The street isn't drawn while a game is open. `framing.ts` says where the camera stands on each shape of screen.

`src/scene/sky.ts` maps between page pixels and the sky, so a game can say where on the page something should happen. `src/round/openSky.ts` uses the real position of the card and text to pick places they don't cover. The canvas shrinks to the space above a phone keyboard.

Each open stall has its own keeper. They share one skeleton and set of reactions, and differ in body, coat, mask and what they hold.

`cat.ts` holds their looks, and `keepers.ts` how much room each one needs on the page.

Keepers belong to the scene, not to a game. Games report what happened through `cues.ts`, and the keeper chooses its reaction. A game also says where the keeper may sit, as a place on the page.

Two things in `cues.ts` last, and everything else is a one-time message: the keeper's seat, which each screen claims and gives up itself, and the last ten seconds, which are switched on and off.

`wind.ts` is one gust for the whole street, shared by everything that hangs. `Curtain.tsx` and the camera run on one clock, `passage`.

Transitions never block input. Buttons and typing work while the camera moves.

Parts of the scene that come and go, such as fireworks and embers, free their GPU memory with `useDispose.ts`. React Three Fiber only frees what it made itself.

A round's layout follows the height of `.round`, which is a CSS size container, not the height of the screen. That's how it knows a phone keyboard is open.

Firework light on the clouds builds up and fades slowly, and stays dim, so quick answers can't make the screen flash.

Animation is a player setting in `src/ui/useMotion.ts`, on by default and saved on the device. It doesn't follow `prefers-reduced-motion`. When it's off, the scene draws only when something changes, and `base.css` stills the menus through `data-motion` on the page. The keeper changes pose without moving, and passers-by stand still.

## Music
- `setMood` takes one of three moods: `street` (with the distance from the nearest open stall), `round` (with the streak, and whether it's the last ten seconds) and `rest`. `App.tsx` sets it on the street, and a game sets it while it's open.
- Drums always play in a round. The bell, strings and flute join at streaks of 3, 6 and 10.
- Notes are planned a quarter of a second ahead on the audio clock, so a slow frame doesn't break the rhythm.
- The last-seconds tick only sounds when music is off. Otherwise it would clash with the faster drums.

## Data
- Kana lists are written by hand: 46 basic, 25 dakuten and handakuten, 33 combinations.
- `shared/kanji.json` is generated by `npm run kanji` from KANJIDIC and Jonathan Waller's JLPT lists, through `davidluzgouveia/kanji-data`. WaniKani fields are never used. The sources are credited on the site.
- Stroke data is generated by `npm run strokes` from KanjiVG (CC BY-SA 3.0, credited on the site). The data files keep that licence. Each character is stored with its closest look-alikes.
- Word lists are written by hand. Their pictures are vector drawings in code, loaded per category. `src/games/words/crayon.ts` explains how to write one.
- There is no official JLPT kanji list. Each level holds only its own kanji: N5 79, N4 166, N3 367, N2 367, N1 1,232.

## Rounds
- The deck is shuffled once, without repeats. The timer covers the whole round.
- A round ends when time runs out or a player clears the deck.
- "Show answer" marks the card as helped. The player still has to type it, and it scores nothing.
- Every game uses the same "Show answer" button, in `src/round/`. Each game's input tells it when the player types or draws.
- Solo loads only the data its settings need, and the clock starts once it's there.
- Handwriting is judged by shape, in `shared/ink.ts`. The right order is tried first, then any order, and a closer look-alike means it's wrong. Kanji need the right number of strokes. Some kana, like き and さ, have a second accepted way. Any stroke order counts, and characters written out of order are listed in the results. That list stays on the player's device.
- Number cards are the text shown: digits in normal mode, kanji in kanji mode. `shared/games/numbers.ts` makes the kanji and accepted readings by rule, so there is no number list. Sizes are spread evenly up to the chosen limit.
- A game can convert what's typed before it's checked. Lucky Numbers turns romaji into hiragana this way. The answer box keeps the letters really typed and draws the hiragana over them, because changing the text can garble typing on Android.
- All games share one rule for the fortune at the end of a round, in `src/round/fortune.ts`. The scene only reacts to it.

## Coop
- A two-player race. Both get the same deck in the same order and advance independently. The higher score wins, and equal scores are a draw.
- A room stores its game's id and uses that game's rules. It knows nothing else about the game.
- The host can change the game between rounds. `restart` carries the round, the game's id and settings, and the server swaps the room's rules. Both players keep their seats and connections.
- After a change, each client loads the new game's data before it says `ready`. Every round starts once both players are connected and ready, including the first.
- A seat token finds its room whatever game the link names, and the server replies with the current one. A new player's link must still name the right game. If both seats are taken, the answer is "full" whatever the link says, so a returning player keeps trying for their seat.
- A race loads all of its game's data before it's ready, so a round never waits for a download. It connects straight away, and the lobby waits for the loading.
- A drawing travels as an ordinary answer: simplified strokes as text, with a length limit per game. The server judges it.
- The server owns the room, deck, clock and scores. The client advances straight away, and the server's result is final.
- Every action carries its round and card index. Repeats are ignored, and a mismatch gets a fresh snapshot.
- Client sends `create`, `join`, `resume`, `answer`, `help`, `restart`, `ready`, `leave`, `ping`. Server sends `welcome`, `room` (the full state), `progress`, `taken`, `end`, `pong`. Types are in `shared/protocol.ts`.
- Room states: lobby, playing, results. A round starts when both players are connected and ready, with a 3-second countdown before its start time.
- `src/round/roomClient.ts` is the client side: it reconnects, shows answers early, and resends what the server missed. After connecting, it waits for the room before sending anything, then sends at most 8 actions a second. If the server is silent for 8 seconds after a ping, it reconnects.
- Seat tokens are private. A dropped player resumes with theirs, and the round doesn't pause. A round without a time limit ends if a player stays away for a minute.
- Answers already on their way when the round ends get a half-second allowance. Nothing can extend it.
- Rooms live in memory: lobby 10 minutes, results 5 minutes, and 10 minutes without activity in play. Expired rooms close their sockets, because an open socket keeps the server from sleeping.
- Leaving closes the room for both players. A player who is offline when they leave keeps trying to say so for about 30 seconds.
- A guest picks their own seat token when joining, so trying again after a dropped connection finds the same seat.
- Only pages from the server's own address, or from a host in `SITE_HOSTS` (`render.yaml`), can connect. Messages are limited to 4 KB and 20 a second, and there can be 180 connections and 90 rooms.
- A deploy or restart ends open rooms. The client says so and offers a new one. Render only redeploys when the server, shared code or packages change.
- `VITE_RACE_SERVER` in `netlify.toml` tells the live site where the server is. Local builds don't set it, so they use the computer serving the page. `src/round/raceServer.ts` handles both.
- Render's free server sleeps after 15 idle minutes and takes about a minute to wake. The site wakes it when it opens and when a stall opens. A first connection keeps trying for 3 minutes, and says the server is waking after 4 seconds. Reconnecting gives up after 1 minute.
- There must only ever be one server process, because rooms live in its memory.
- The server never sends a player's typed text, drawings or readings to the other player.
- Join links are `/?join=CODE&game=ID`, so player 2 opens the right stall and no rewrite rules are needed. On `localhost`, the link uses the computer's Wi-Fi address, which `scripts/serve.ts` provides at `/wifi-address`. The live site never asks for it.

## Commands
| Command | What it does |
|---|---|
| `npm run dev` | Client and coop server, reachable on the local Wi-Fi. Prints the address. |
| `npm run check` | Types and lint |
| `npm test` | Unit and room tests |
| `npm run build` | Production client in `dist/` |
| `npm start` | Serves `dist/` and coop from this computer, for same-Wi-Fi play without the internet. Stop `npm run dev` first: both use the same race port. |
| `npm run server` | Only the coop server, as Render runs it |
| `npm run kanji` | Regenerates `shared/kanji.json` |
| `npm run strokes` | Regenerates `shared/strokes/` |
| `npm run paint` | Repaints the scenery in `src/scene/paint/`. Needs Chrome. `-- --only=houses` repaints one image. |
