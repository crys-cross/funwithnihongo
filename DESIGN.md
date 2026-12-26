# Design: Fun with Nihongo

## Brief
- **Client:** a personal project for the owner's family and friends.
- **Audience:** people learning Japanese, mostly on phones, playing alone or with one other person.
- **Main job:** get into a round of a game quickly and want another one.
- **Should feel:** fun, warm, a little electric. Cyber and traditional Japan as one place, not two styles side by side.
- **Should not feel:** like a study app, or like stock cyberpunk (pink and cyan neon on black, rain, glitch text).

## The idea
Yomise (夜店), the night stalls at a Japanese festival. Home is a street after dark, and each game is a stall. The technology is in the craft: noren curtains are woven LED cloth, and lanterns answer to you.

**The one memorable thing:** the lantern string. Every correct answer lights a lantern above the card.

## Room to be creative
**Keep these:** the night market idea, the palette, the four fonts, and a calm, readable card during a round.

**Everything else is a starting point.** New effects, characters, scenes and sounds are welcome when they make the market feel more alive. The rules below say how an element works today, not how far it can go. If one stands in the way of a better idea, suggest the idea and change the rule.

## Color
Tokens live in: `src/tokens.css`. The 3D scene reads the same tokens.

| Token | Value | Use |
|---|---|---|
| `--night` | `#1d2050` | The sky and page. A visible indigo, never near-black. |
| `--night-deep` | `#12143a` | Ground, panels, text on light surfaces |
| `--dusk` | `#4a3f86` | Horizon, borders, inactive parts |
| `--lamp` | `#ffb545` | Lantern light, main buttons |
| `--paper` | `#fff1d6` | Cards, lantern paper, main text |
| `--persimmon` | `#ff7247` | Player 1, stall roofs, the bar on top of slips |
| `--current` | `#5fe0e6` | LED cloth, focus rings, player 2. The only cold color. |

## Type
All self-hosted.

| Role | Font | How it's used |
|---|---|---|
| Signs | Dela Gothic One | Stall signs and screen titles. Short words only. |
| LED cloth | DotGothic16 | Woven curtains, and the answer box: what you type lights up |
| Menus and text | Zen Kaku Gothic New | Everything you read or press. Latin only, to keep downloads small. |
| Card characters | Klee One | Its shapes match handwriting, so learners see き and さ as they'd write them |

## Layout
Home is one stall at a time, centered, with neighbors at the edges. Controls sit at the bottom, in thumb reach. Fullscreen stays top right. Panels are paper or indigo cloth with square-cut corners.

When a phone keyboard leaves little room, the card gets the height and everything else moves beside it: score and last reading left, stall cat right. In a race, the two boards sit side by side.

## Signature elements
| Element | Rule for using it |
|---|---|
| Lantern string | One lantern per correct answer: the card becomes a spark that flies up and lights it. A full string flares, lets go and floats into the sky, and those lanterns stay through the results. |
| LED noren | One per open stall, showing that game's characters. Never used as a texture elsewhere. |
| Lantern button | The one main action on a screen. Everything else is a plain outlined button. |
| Paper slip | Settings, invites and credits: ink on paper, like a stall's order slip |
| Fireworks | Every right answer earns a burst that's easy to see, never hidden by the card or keyboard. A volley at the finish. The shapes take turns: chrysanthemum, ring and willow, and 完 at the finish. Sparks cover what's behind them, because light added to indigo turns orange pink. In coop, on that player's side in their color. |
| Mist bands and dotted moon | The sky behind a game. Painted-scroll mist, and a moon made of small lights. Phones get the full view too. |
| Stall cat | The keeper: a small calico with a festival fox mask (狐面) worn on the side of its head, one ear through a hole in the mask. The mask shows more or less as the head turns. It belongs to every game, never covers the card or text, and peeks over the answer box when a phone keyboard takes its room. |
| Fortune slip (おみくじ) | The end of a round. 大吉, 吉 or 末吉, never a bad one. |
| 準備中 shutter | A game that isn't built yet. Always readable as "not open", with one hint that something is going on: a light and passing feet, hammering, or eyes peeking out. Each closed stall gets its own. |
| Passers-by | Dark figures in festival clothes, edged in lantern light. They stay behind the stalls, except one at a time on phones. |
| LED curtain walk | How a game opens: the street's own curtain fills the screen, then parts onto the sky. Short, and it never holds up the buttons. |

## Motion
The market is alive before anyone touches it. Lanterns sway, the cloth stirs, embers and mist drift, people stroll past, and now and then a gust swings everything that hangs. The camera walks between stalls and looks up to the sky for a game.

The biggest moments belong to the player: a right answer, a streak, a full lantern string, the finish. During a round, the energy goes around the card, not on it.

Animation is on by default for everyone, even when the device asks for reduced motion, because that setting hid the fireworks from players who had only turned off Windows effects. A small "Animation: on" switch sits on the entry screen and beside Credits on the street, and the choice is remembered. When it's off, the scene holds still and the camera cuts.

## Sound
Festival music and effects, all generated in the browser: taiko, hand bell, plucked strings and a bamboo flute, in one scale so they always fit together.

- **Street:** the full tune, softly. It fades and moves to one side as you walk away from the open stall. Insects underneath.
- **Rounds:** drums first, then the bell, strings and flute join as the streak grows. "Show answer" drops it back to drums. The last ten seconds speed up.
- **Silence:** around the countdown and the finish tune, so they stand out.
- **Effects:** wooden clacks for buttons, and plucks that climb the scale with each right answer.

"Music: on" sits beside "Animation: on". The mute button, always top right, silences everything.

## Voice
Plain and friendly, like a stall keeper. "Pick a stall", not "Select a module".

## Directions explored
| Concept | Look | Outcome |
|---|---|---|
| A. Yomise | Festival street of stalls after dark | **Chosen.** The most fun, gives 3D a purpose, and a new game is just a new stall. |
| B. Maki-e | Black lacquer table, gold inlay as circuits | Lost: elegant, but calmer and less of a place to explore |
| C. Emaki | Bright paper scroll of woodblock scenes | Lost: the least cyber, and the most illustration work |

### Stall keeper (0.3.0)
| Concept | Look | Outcome |
|---|---|---|
| Stall cat with a fox mask | Calico on the stall roof, beckoning like a lucky cat | **Chosen.** The owner combined the cat with the fox keeper's mask, which keeps it from being a stock lucky cat. |
| Living lantern | A paper lantern with a face and a paper tongue | Lost: fits the lantern theme, but less cute, and has no paws or ears to show feeling |
| Fox-mask keeper | A person in a festival coat and mask | Lost: too big for rounds on a phone, and the hardest to animate. Its mask lives on with the cat. |

## Known issues
- On the smallest phones (320px wide), race cards are small (58px tall) with the keyboard open.
