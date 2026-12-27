# Design: Fun with Nihongo

## Brief
- **Client:** a personal project for the owner's family and friends.
- **Audience:** people learning Japanese, mostly on phones, playing alone or with one other person.
- **Main job:** get into a round of a game quickly and want another one.
- **Should feel:** fun, warm, a little electric. Cyber and traditional Japan as one place, not two styles side by side.
- **Should not feel:** like a study app, or like stock cyberpunk (pink and cyan neon on black, rain, glitch text).

## The idea
Yomise (夜店), the night stalls at a Japanese festival. Home is a street after dark, and each game is a stall. The technology is in the craft: noren curtains are woven LED cloth, and lanterns answer to you.

**How it's painted:** like the background of a hand-painted anime film, on a warm evening. Tall clouds hold the last light, lanterns glow against blue tile, and the stone is wet enough to shine. Scenery has visible brush marks and colored edges, never black outlines or flat fills. The cats are simple and cute, with an ink line, glossy eyes and pink cheeks.

**The one memorable thing:** the lantern string. Every correct answer lights a lantern above the card.

## Room to be creative
**Keep these:** the night market idea, the painted look, the palette, the four fonts, and a calm, readable card during a round.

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
| `--paper-warm` | `#f6d8a8` | The warm corner of a card |
| `--sky-high`, `--sky-mid`, `--sky-rose`, `--sky-peach` | `#161b58` to `#ff9f7c` | The evening sky, from the top down. Scenery only. |

`--glass`, `--rim`, `--page` and `--lift` are the shared surfaces: night glass for buttons, its fine paper edge, card paper, and the light behind a card. The colors inside the painted images live with the painter, in `scripts/paint/`.

The `--crayon-*` tokens are for the drawings in Crayon Words, and the fireworks they turn into. Never use them for the interface. Add a color there if a drawing needs it.

## Type
All self-hosted.

| Role | Font | How it's used |
|---|---|---|
| Signs | Dela Gothic One | Stall signs and screen titles. Short words only. |
| LED cloth | DotGothic16 | Woven curtains, and the answer box: what you type lights up |
| Menus and text | Zen Kaku Gothic New | Everything you read or press. Latin only, to keep downloads small. |
| Card characters | Klee One | Its shapes match handwriting, so learners see き and さ as they'd write them |

## Layout
Home is one stall at a time, centered, with neighbors at the edges. Controls sit at the bottom, in thumb reach. Fullscreen stays top right. Icon buttons are circles, other buttons are pills, and cards have slightly rounded corners.

The shrine steps stand between Flashcards and Brushwork, once, as a landmark. On wide screens the player stands a little aside at Flashcards so the steps show. Houses fill the other gaps.

When a phone keyboard leaves little room, the card gets the height and everything else moves beside it: score and last reading left, stall cat right. In a race, the two boards sit side by side.

"Show answer" is a round "?" at the left end of the row above the answer box, opposite the cat and away from where a submit button would be. The answer box has its own row to itself. With little room, the button goes in the margin beside the card, next to the score, or at the left end of the answer row in the shortest races. It never costs the card any height.

## Signature elements
| Element | Rule for using it |
|---|---|
| Lantern string | One lantern per correct answer: the card becomes a spark that flies up and lights it. A full string flares, lets go and floats into the sky, and those lanterns stay through the results. |
| Roof and goods | Each open stall has its own stripe color and its own things on the counter: cards, brush characters, drawings or number kanji. Lucky Numbers' teal is `--current` darkened with `--night-deep`, so it stays quieter than the LED cloth. |
| LED noren | One per open stall, showing that game's characters. Never used as a texture elsewhere. |
| Lantern button | The one main action on a screen: a pill of glowing paper. Everything else is night glass with a fine rim. |
| Paper slip | Settings, invites and credits: ink on paper, like a stall's order slip |
| Hint bubble | A small paper speech bubble that says "Show answer" beside its button after 5 seconds without typing or drawing. It may cover the last reading for a moment, never the card or the score. |
| Stall list | How player 1 picks a rematch: each stall's sign on the order slip, with the current one lit like a lantern. |
| Fireworks | Every right answer earns a burst that's easy to see, never hidden by the card or keyboard. A volley at the finish. The shapes take turns: chrysanthemum, ring and willow, and 完 at the finish. Sparks cover what's behind them, because light added to indigo turns orange pink. In coop, on that player's side in their color. |
| Painted sky | Tall coral and violet clouds, stars, and a soft moon behind the clouds during games. Fireworks light the clouds. Phones get the full view too, but no street lanterns, because they'd hang behind the answer box. |
| Wet stone | The ground mirrors what's really there: roofs, lamps, windows and sky, softly and in streaks. It darkens toward the bottom so the menu stays readable. |
| Stall cats | One keeper per open stall, each a different cat: build, coat, ears, festival mask and what it holds. The mask is worn on the side of the head and shows more or less as the head turns. A cat belongs to its own game, never covers the card or text, and peeks over an edge when there's little room. |
| Writing paper | Brushwork's sheet: the biggest thing on the screen, with a faint practice cross. Ink is thick where the brush is slow and tapers as it lifts. A right answer glows, lifts off the paper and opens as a firework in the player's own handwriting. Tracing guides are faint, with numbered strokes. |
| Crayon pictures | Drawn while you watch, in under a second. Waxy, a little shaky, colored in on a slant. One clear idea each, readable at 3rem. Contrasts, like big and small, use a red arrow to show which is meant. |
| Abacus (算盤) | Lucky Numbers' card is wider than it's tall, with an abacus along its foot. The beads slide to the number on "Show answer" and beside the last answer, never before. The other player's board never shows it. It's hidden when there's little room. |
| Fortune slip (おみくじ) | The end of a round. 大吉, 吉 or 末吉, never a bad one. |
| 準備中 shutter | A game that isn't built yet. Always readable as "not open", with one hint that something is going on: a light and passing feet, hammering, or eyes peeking out. Each closed stall gets its own. |
| Passers-by | People in festival clothes, edged in lantern light. Walkers are seen from the side and stay behind the stalls, except one at a time on phones. A few stand still with their backs to us, looking at the steps. |
| LED curtain walk | How a game opens: the street's own curtain fills the screen, then parts onto the sky. Short, and it never holds up the buttons. |

## Motion
The market is alive before anyone touches it. Lanterns sway, the cloth stirs, embers and clouds drift, people stroll past, and now and then a gust swings everything that hangs. The camera walks between stalls and looks up to the sky for a game.

The biggest moments belong to the player: a right answer, a streak, a full lantern string, the finish. During a round, the energy goes around the card, not on it.

Animation is on by default for everyone, even when the device asks for reduced motion, because that setting hid the fireworks from players who had only turned off Windows effects. A small "Animation: on" switch sits on the entry screen and beside Credits on the street, and the choice is remembered. When it's off, the scene holds still and the camera cuts.

Asking player 2 to stay after a race is the one message that pulses: three slow pulses of light behind the words while "Leave" is held. The words themselves never fade.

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

### Stall cats (0.4.0)
| Stall | Cat | Mask | Holds |
|---|---|---|---|
| Flashcards | Small calico | Fox (狐) | Nothing: it beckons |
| Brushwork | Tall, slim and smoke-grey, with ears, paws and tail dipped in ink | Tengu (天狗), red with a long nose | A big brush |
| Crayon Words | Round golden tabby with folded ears and scribbles on its belly | Hyottoko (ひょっとこ), lips puckered to one side | A fat crayon |

### Lucky Numbers' cat (0.5.0)
| Concept | Look | Outcome |
|---|---|---|
| Zeni (銭, "coin") | Fluffy and cream, one gold eye and one silver-blue, a teal shop apron with an old coin on it, a tanuki (狸) mask with a leaf, and an abacus | **Chosen.** Odd-eyed cats are thought lucky, and shopkeepers put out tanuki statues for good business. |
| Bantō (番頭, "head clerk") | Stout black-and-white tuxedo, mask of the god Ebisu | Lost: funny, but black fur gets lost against the night sky |
| Mame (豆, "bean") | Small, slim Siamese, blue oni mask | Lost: the link to numbers, counting beans at Setsubun, is less obvious |

### The painted market (0.6.0)
Three drafts, from Japanese painting to anime. They're in `temporary screenshots/art-direction-drafts/`.

| Concept | Look | Outcome |
|---|---|---|
| Woodblock print | Deep blue night print by a canal: ink outlines, wood grain, a huge moon | Lost: striking, but flatter and cooler |
| Gold screen | The market from above, between gold-leaf clouds, as on old Kyoto screens | Lost: the most original, but it would have meant a new camera and a new way to walk |
| Anime film | A hand-painted film background: glowing lanterns, tall clouds, wet stone | **Chosen.** The warmest, and it keeps the street players already know. |

## Known issues
- With a phone on its side, Brushwork's cat can touch the edge of the fullscreen button.
- On the smallest phones (320px wide), race cards are small (58px tall) with the keyboard open.
- In a Crayon Words race on a screen 320px wide and about 300px tall or less, the word is cramped or hidden on the player's own card.
