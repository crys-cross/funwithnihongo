# Handoff

## Current state: 0.5.0 (2026-12-27)
**Outcome:** works as intended on this computer. Not yet tried on a real phone, and not yet published.

- Four stalls are open: Flashcards, Brushwork (筆屋), Crayon Words (言葉屋) and Lucky Numbers (算盤屋). Each has solo, a two-player race and its own cat. One stall is still closed.
- Lucky Numbers has a normal mode (see digits, type the reading) and a kanji mode (see kanji, type the digits), up to 1,000,000,000,000.
- The shared answer box can now show hiragana for the romaji typed. Flashcards and Crayon Words use the same box and still work.
- Types, lint, 682 tests and the build pass. Both modes were played solo and raced in real browsers, the kanji race on the built site. Phone keyboards were only simulated.
- An outside review (astra) found six problems. All were real and are fixed.
- 0.4.0 is committed. 0.5.0 isn't.

## Next steps
1. Owner: on a phone, check that romaji turns into hiragana smoothly in Lucky Numbers, and that kanji mode opens the number keypad.
2. Owner: try Brushwork with a real finger. If it's too strict or too loose, change `LIMIT` in `shared/ink.ts`.
3. Owner: check that the phone keyboard opens when a Crayon Words round starts.
4. Owner: look through the picture sheets in `temporary screenshots/0.4.0/` and pick any to redraw.
5. Owner: check that the Netlify account is on a credit-based plan, then connect the GitHub repository. `netlify.toml` holds every setting.
6. After the first deploy, open the site on two phones and race each game. If coop won't connect, the server's log in Netlify says which address was refused.
7. Still to try on real phones: a full two-player race, Japanese keyboards, and a small phone (320 to 375px wide).
8. A possible 0.5.1: fix the lost settings change listed first under open issues.
9. A fresh-session design critique, as `CLAUDE.md` suggests for big changes.
10. More games: open the last stall in `src/games/registry.ts`.

## Open issues
- In every game: if player 1 loses connection just as they save new race settings, the change is silently lost and the race carries on with the old ones.
- `npm run dev` and `npm start` can't run at the same time, because both use port 8787 for races.
- Same-Wi-Fi play: Windows was blocking all connections into WSL. `scripts/allow-wifi.ps1` was run on 2026-12-25 and another device on the Wi-Fi has connected since. A full race on a real phone is still to be confirmed. If a device can't connect, check that it's on the same Wi-Fi (not a guest network) and that the router doesn't isolate devices. This PC can't open its own Wi-Fi address, which is normal for WSL in mirrored mode. Host from `localhost` instead: the QR code uses the Wi-Fi address.
- Netlify Server is in Early Access until January 7, 2027, so its behavior may change.
- It runs in US East by default. Set `region = "fra"` under `[server]` in `netlify.toml` if players are nearer Frankfurt.
- A Brushwork race loads about 480 KB of strokes before joining, even for kana only. Solo loads only what it needs, 6 KB for hiragana.
- Reloading during a race clears that player's list of cards to review.
- One browser test of a Brushwork race timed out on the built site while five browsers were running. It passed every time after that, so an overloaded computer is likely but not proven.
- `npm run strokes` takes about 35 seconds.

## Decisions worth knowing
- Lucky Numbers: above 10,000, at most three digits aren't zero, because a full 12-digit number can take 87 letters to type.
- Its abacus is hidden when there's little room, such as with a phone keyboard open.
- Coop is a race: same deck, separate progress, higher score wins. Leaving closes the room for both.
- The plan's `snapshot` and `result` messages became one `room` message.
- Each kanji level holds only its own kanji. There is no official JLPT list.
- Any stroke order counts. Characters written out of order are listed at the end, on that player's device only.
- A word with both forms ticked shows one of them at random. Loanwords appear only in katakana.
- The word lists were checked against JMdict on 2026-12-26. All 429 are in it, and all but 11 are marked as common.
