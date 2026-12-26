# Handoff

## Current state: 0.4.0 (2026-12-26)
**Outcome:** works as intended on this computer. Not yet tried on a real phone, and not yet published.

- Three stalls are open: Flashcards, Brushwork (筆屋) and Crayon Words (言葉屋). Each has solo, a two-player race and its own cat. One stall is still closed.
- The shared parts of a round moved from `src/games/flashcards/` to `src/round/`. Rooms and join links now carry the game's id.
- Types, lint, 265 tests and the build pass. Every game was played solo and raced in real browsers, and both new games were raced on the built site before the review fixes. All writing was simulated.
- An outside review (astra) found nine problems. Eight were real and fixed. The ninth was an outdated line in `ARCHITECTURE.md`.
- 0.3.0 and 0.3.1 worked on the owner's phone: fast, no heat, and the keyboard and sound are good.
- 0.4.0 isn't committed.

## Next steps
1. Owner: try Brushwork with a real finger. If it's too strict or too loose, change `LIMIT` in `shared/ink.ts`.
2. Owner: check that the phone keyboard opens when a Crayon Words round starts.
3. Owner: look through the picture sheets in `temporary screenshots/0.4.0/` and pick any to redraw.
4. Owner: check that the Netlify account is on a credit-based plan, then connect the GitHub repository. `netlify.toml` holds every setting.
5. After the first deploy, open the site on two phones and race each game. If coop won't connect, the server's log in Netlify says which address was refused.
6. Still to try on real phones: a full two-player race, Japanese keyboards, and a small phone (320 to 375px wide).
7. A fresh-session design critique, as `CLAUDE.md` suggests for big changes.
8. More games: open the last stall in `src/games/registry.ts`.

## Open issues
- Same-Wi-Fi play: Windows was blocking all connections into WSL. `scripts/allow-wifi.ps1` was run on 2026-12-25 and another device on the Wi-Fi has connected since. A full race on a real phone is still to be confirmed. If a device can't connect, check that it's on the same Wi-Fi (not a guest network) and that the router doesn't isolate devices. This PC can't open its own Wi-Fi address, which is normal for WSL in mirrored mode. Host from `localhost` instead: the QR code uses the Wi-Fi address.
- Netlify Server is in Early Access until January 7, 2027, so its behavior may change.
- It runs in US East by default. Set `region = "fra"` under `[server]` in `netlify.toml` if players are nearer Frankfurt.
- A Brushwork race loads about 480 KB of strokes before joining, even for kana only. Solo loads only what it needs, 6 KB for hiragana.
- Reloading during a race clears that player's list of cards to review.
- One browser test of a Brushwork race timed out on the built site while five browsers were running. It passed every time after that, so an overloaded computer is likely but not proven.
- `npm run strokes` takes about 35 seconds.

## Decisions worth knowing
- Coop is a race: same deck, separate progress, higher score wins. Leaving closes the room for both.
- The plan's `snapshot` and `result` messages became one `room` message.
- Each kanji level holds only its own kanji. There is no official JLPT list.
- Any stroke order counts. Characters written out of order are listed at the end, on that player's device only.
- A word with both forms ticked shows one of them at random. Loanwords appear only in katakana.
- The word lists were checked against JMdict on 2026-12-26. All 429 are in it, and all but 11 are marked as common.
