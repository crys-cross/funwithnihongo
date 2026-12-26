# Handoff

## Current state: 0.3.1 (2026-12-25)
**Outcome:** works as intended on this computer and on the owner's phone. Not yet published.

- The street, the flashcard game (solo and coop), sound and effects are built.
- 0.1.1 turned animation on by default, with a switch to turn it off. The owner's Windows setting had been hiding the fireworks.
- 0.2.0 added festival music, new fireworks, the lantern string moment and the full sky on phones. The owner approved the music from a sample.
- 0.3.0 added the stall cat, fortunes, people and wind on the street, the walk through the curtain, and closed stalls with something going on inside. It also gave small phones their own round layout.
- Two reviews of 0.3.0 found 17 bugs, about half of them older than this version. All were confirmed and fixed. The fixes to the race connection and server have tests that fail without them. The rest were checked in a browser.
- The owner tried 0.3.0 on a real phone: fast, no heat, the keyboard works, the cat moves with it, and the sound is good.
- 0.3.1 made the clock and the "Tap to type" hint fit on narrow phones.
- Types, lint, 159 tests and the build pass. Solo rounds and two-player races were played in real browsers at phone and desktop sizes.
- The coop server was packaged and run with Netlify's own tools on Node 24, and a race started on it.
- An outside review (astra) found nine bugs. All were confirmed and fixed. Those in the rooms, the room client and answer typing have tests.
- Nothing is committed. The owner will commit and push to GitHub, which will be connected to Netlify.

## Next steps
1. Owner: check that the Netlify account is on a credit-based plan, then connect the GitHub repository. `netlify.toml` holds every setting.
2. After the first deploy, open the site on two phones and play one race. If coop won't connect, the server's log in Netlify says which address was refused.
3. Still to try on real phones: a full two-player race, Japanese keyboards, and a small phone (320 to 375px wide), which was only tested in a simulation.
4. A fresh-session design critique, as `CLAUDE.md` suggests for big changes.
5. More games: replace a closed stall in `src/games/registry.ts`.

## Open issues
- Same-Wi-Fi play: Windows was blocking all connections into WSL. `scripts/allow-wifi.ps1` was run on 2026-12-25 and another device on the Wi-Fi has connected since. A full race on a real phone is still to be confirmed. If a device can't connect, check that it's on the same Wi-Fi (not a guest network) and that the router doesn't isolate devices. This PC can't open its own Wi-Fi address, which is normal for WSL in mirrored mode. Host from `localhost` instead: the QR code uses the Wi-Fi address.
- Netlify Server is in Early Access until January 7, 2027, so its behavior may change.
- It runs in US East by default. Set `region = "fra"` under `[server]` in `netlify.toml` if players are nearer Frankfurt.

## Decisions worth knowing
- Coop is a race: same deck, separate progress, higher score wins. Leaving closes the room for both.
- The plan's `snapshot` and `result` messages became one `room` message.
- Each kanji level holds only its own kanji. There is no official JLPT list.
