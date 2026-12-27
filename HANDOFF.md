# Handoff

## Current state: 0.7.1 (2026-12-27)
**Outcome:** the site and the race server are ready to publish separately, on Netlify and Render. Not published yet, and not tested on Render. The owner pushes to `main`.

- The Netlify build failed because Netlify Server needs a credit-based plan. The server moved to `server/`, so Netlify no longer finds one.
- Tested on this computer with the site and server on different addresses: a race asked for while the server was off opened by itself once it started, and two browsers raced.
- `VITE_RACE_SERVER` in `netlify.toml` is still empty. Until it's set, races on the live site say the server isn't answering.

From 0.7.0:
- After a race, player 1 can pick any of the four games, and both players move to that stall in the same room. Player 2 is asked to stay, and can't leave for 3 seconds.
- "Show answer" is a round "?" on the left in every game. A bubble says what it does after 5 seconds without input.
- Four stalls are open: Flashcards, Brushwork (筆屋), Crayon Words (言葉屋) and Lucky Numbers (算盤屋). Each has solo, a two-player race and its own cat. One stall is still closed.
- Types, lint, 793 tests and the build pass. Pairs of browsers raced all four games, with a blocked download, reloads, old links, and leaving in the middle of a switch.
- An outside review (astra) found four bugs. All were reproduced and fixed.
- Captures are in `temporary screenshots/0.7.0/`.

**Speed:** not measured again for 0.7.0, which didn't change the scenery. Milliseconds per frame on this computer, which draws without a graphics card. They only compare versions. The owner accepted about 200.

| | 0.5.0 | 0.6.0 |
|---|---|---|
| Phone: street / walking / round | 117 / 133 / 117 | 183 / 183 / 83 |
| Desktop: street / walking / round | 150 / 167 / 117 | 200 / 250 / 133 |

## Next steps
1. Owner: push `main`, then in Render choose New > Blueprint and pick this repository.
2. Owner: on two phones, finish a race and pick a different game. Check that the "?" button is easy to reach and never pressed by accident.
3. Owner: on a phone, check that romaji turns into hiragana smoothly in Lucky Numbers, and that kanji mode opens the number keypad.
4. Owner: try Brushwork with a real finger. If it's too strict or too loose, change `LIMIT` in `shared/ink.ts`.
5. Owner: check that the phone keyboard opens when a Crayon Words round starts.
6. Owner: look through the picture sheets in `temporary screenshots/0.4.0/` and pick any to redraw.
7. Put the address Render gives in `VITE_RACE_SERVER` in `netlify.toml`, and push again.
8. Then open the live site on two phones and race each game. Time the first race after 15 idle minutes. If coop won't connect, the server's log in Render says which address was refused.
9. Still to try on real phones: a full two-player race, Japanese keyboards, and a small phone (320 to 375px wide).
10. A possible 0.7.2: fix the lost race settings change under open issues.
11. A fresh-session design critique, as `CLAUDE.md` suggests for big changes.
12. More games: open the last stall in `src/games/registry.ts`.

## Open issues
- If one player's device can't load the new game after a switch, both wait until it loads, someone leaves, or the room closes after 10 minutes.
- "Pick a stall" turns off its buttons and says so while player 1 is reconnecting. That message hasn't been seen in a real browser yet.
- In a Crayon Words race on a screen 320px wide and about 300px tall or less, the word on your own card is cramped or hidden.
- Opening a game for the first time pauses for about 0.6 seconds on this computer (0.4 in 0.5.0). Preparing the curtain early didn't help.
- Older effects, such as the fireworks, call `smoothstep` with its limits reversed. It works on every device tried, but graphics cards aren't required to support it.
- In every game: if player 1 loses connection just as they save new race settings, the change is silently lost and the race carries on with the old ones.
- `npm run dev` and `npm start` can't run at the same time, because both use port 8787 for races.
- Same-Wi-Fi play: Windows was blocking all connections into WSL. `scripts/allow-wifi.ps1` was run on 2026-12-25 and another device on the Wi-Fi has connected since. A full race on a real phone is still to be confirmed. If a device can't connect, check that it's on the same Wi-Fi (not a guest network) and that the router doesn't isolate devices. This PC can't open its own Wi-Fi address, which is normal for WSL in mirrored mode. Host from `localhost` instead: the QR code uses the Wi-Fi address.
- The Render server is in Virginia. Render can't move it: a new region means a new service.
- Render can restart a free server at any time, which ends races in progress.
- Netlify's preview deploys can't race, because only the live address is in `SITE_HOSTS`.
- A Brushwork race loads about 480 KB of strokes before it can start, even for kana only. Solo loads only what it needs, 6 KB for hiragana.
- Reloading during a race clears that player's list of cards to review.
- One browser test of a Brushwork race timed out on the built site while five browsers were running. It passed every time after that, so an overloaded computer is likely but not proven.
- `npm run strokes` takes about 35 seconds.

## Decisions worth knowing
- Games can only be switched from the results. "Change settings" always stays on the current game.
- A race keeps one connection through a switch. Handing the seat to a new connection was rejected: "Leave" couldn't reach the room for a moment, and it needed a seat takeover.
- Every round waits for both devices to say `ready`, including the first, so there's one rule instead of several.
- Lucky Numbers: above 10,000, at most three digits aren't zero, because a full 12-digit number can take 87 letters to type.
- Its abacus is hidden when there's little room, such as with a phone keyboard open.
- Coop is a race: same deck, separate progress, higher score wins. Leaving closes the room for both.
- The plan's `snapshot` and `result` messages became one `room` message.
- Each kanji level holds only its own kanji. There is no official JLPT list.
- Any stroke order counts. Characters written out of order are listed at the end, on that player's device only.
- A word with both forms ticked shows one of them at random. Loanwords appear only in katakana.
- The word lists were checked against JMdict on 2026-12-26. All 429 are in it, and all but 11 are marked as common.
