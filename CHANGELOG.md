# Changelog

Newest first. Each entry is headed `## X.Y.Z (YYYY-MM-DD): Title`

## 0.7.1 (2026-12-27): Races from anywhere

- The race server moves to Render's free plan, and the site stays on Netlify. Races need the server's address in `netlify.toml` before they work on the live site.
- If the server is asleep, the wait says so, and the game keeps trying for up to 3 minutes. Opening the site starts waking it early.
- If the server can't be reached, the message no longer blames only your internet connection.

## 0.7.0 (2026-12-27): Race at the next stall

- "Race again" lists all four games, with the current one lit up. Pick the same one to start at once, or another to check its settings first. Both players move to that stall without a new link.
- After a race, player 2 sees "Don't leave yet! Player 1 can ask for a rematch.", and "Leave" opens after 3 seconds.
- "Show answer" is now a round "?" button on the left, away from where a submit button would be. After 5 seconds without typing or drawing, a bubble says what it does.
- The answer box fills its whole row, and in Brushwork, Undo and Clear share it.
- The invite appears straight away, while the game is still loading.
- If a game doesn't finish loading, you can try again.
- Fixed in races: asking for an answer just after clearing the deck could crash the results.
- Fixed in races: if player 2 cancelled just as their connection dropped, player 1 was left waiting.

## 0.6.0 (2026-12-27): The painted market

- A new look for the whole site, like a hand-painted anime film: painted houses, tall evening clouds, a pagoda, wet stone, and shrine steps between Flashcards and Brushwork.
- People in patterned festival clothes stroll past, or stop to look at the steps.
- All four stall cats have an ink outline, glossy eyes and pink cheeks. They move and react as before.
- Every screen matches: round buttons, glowing paper, softer cards, and a painted moon behind the clouds during games.
- Extra download: about 0.6 MB on phones and 1.2 MB on desktop. It loads while you look around.
- Fixed: long words in Crayon Words ran off the card, and with a phone on its side or its keyboard open, the score covered the card.
- Fixed: "Who's playing?" was cut off with a phone on its side.
- Fixed: after a join link, lanterns lit up from the wrong stall.
- Fixed: the moon could touch the edge on narrow phones.

## 0.5.0 (2026-12-27): Lucky Numbers

- **Lucky Numbers** (算盤屋): a fourth stall, solo or as a race, with the same time settings as the others.
- Normal mode shows a number, and you type it in Japanese. Romaji turns into hiragana as you type.
- Kanji mode shows the number in kanji, and you type the digits. Phones open the number keypad.
- Choose the highest number, from 10 to 1,000,000,000,000, and 10, 20, 50 or your own number of cards. Above 10,000, numbers have at most three digits that aren't zero.
- An abacus on the card slides its beads to the number when you ask for the answer.
- A new stall cat, Zeni: fluffy and cream with one gold eye and one silver-blue, a tanuki mask, a shop apron and an abacus.
- Fixed in races: "Show answer" could show a kanji's reading twice.

## 0.4.0 (2026-12-26): Two new stalls

- **Brushwork** (筆屋): see how a character sounds or what it means, and write it in ink. It has the same settings as the flashcards, solo or as a race.
- Any stroke order counts. Characters written in a different order are listed at the end, and pressing one plays the usual order.
- "Show answer" writes the character stroke by stroke, then leaves it to trace. Your own handwriting becomes the firework.
- **Crayon Words** (言葉屋): 429 words in 8 categories, each with a crayon picture that draws itself. Type the English, solo or as a race.
- Choose whether words appear in hiragana, katakana or kanji, and how many to draw from each category.
- Two new stall cats: a slim grey one with a tengu mask and a brush, and a round golden tabby with a hyottoko mask and a crayon. Each open stall has its own roof color and goods.
- Join links name their game, so player 2 opens the right stall. An incomplete link says so.
- Fixed: with a phone on its side, a stall cat could sit behind the buttons in the corner.
- Fixed: reloading after leaving a race that hadn't finished connecting could join it again.

## 0.3.1 (2026-12-25): Clock and hint on narrow phones

- Fixed: on narrow phones, the clock overlapped the buttons beside it. It now shrinks to fit, including times of ten minutes and more.
- Fixed: on narrow phones, the "Tap to type" hint was cut off.

## 0.3.0 (2026-12-25): The street wakes up

- A stall keeper: a small calico cat with a festival fox mask on the side of its head. It sits on the stall roof, joins every round, and reacts to answers, "Show answer", the last ten seconds and the result. With a phone keyboard open, it sits or peeks just above it.
- Every round ends with a paper fortune: 大吉, 吉 or 末吉, never a bad one. The score counts up.
- People stroll past, shadows cross the windows, and gusts swing the lanterns, curtain and cards.
- Lanterns light one by one on arrival, and players walk through the LED curtain into a game.
- Each closed stall hints at what's behind its shutter: a light and passing feet, hammering, or eyes peeking out.
- Kanji meanings get two lines during a round, and "Play again" comes before the list of cards looked up.
- Fixed: with the keyboard open on a small phone, the card shrank to almost nothing. It now gets most of the height, with the score beside it.
- Fixed: with animation off, the 三, 二, 一 countdown was invisible.
- Fixed: turning animation off could freeze sky lanterns in mid-flight, and each switch used up a little more memory.
- Fixed in races: rejoining or reconnecting replayed the other player's old answers as new ones.
- Fixed in races: fireworks carried on after the other player left.
- Fixed in races: a dropped connection could lock player 2 out, give a point for a card that was looked up, or go unnoticed after changing networks.
- Fixed in races: leaving while offline didn't tell the other player, and opening an old invitation in another tab could lose a running race.
- Fixed: answers a moment after time ran out could still count.
- Fixed: the QR code could show a VPN's address instead of the Wi-Fi's.

## 0.2.0 (2026-12-25): The market comes alive

- Festival music on the street and in rounds. Instruments join as a streak grows, and the last ten seconds speed up. A "Music: on" switch turns it off.
- New fireworks: rising trails, rings, willows, and 完 at the finish. They open where the card doesn't cover them, and light the mist.
- Each answered card flies up as a spark and lights its lantern. A full string floats off into the sky and stays there through the results.
- Phones now see the moon and the street's lanterns during games, and the sky stays above the keyboard.
- The results screen keeps moving, with slow fireworks and the lanterns from the round.
- Fixed: the egg-shaped moon, and the cut-off glow around "Play again".

## 0.1.1 (2026-12-25): Animation on by default

- Fixed: fireworks, sparks and swaying lanterns never appeared on computers with animation effects turned off, as in Windows settings.
- An "Animation: on" switch on the entry screen and the street, remembered on each device.
- Fixed: with animation off, the lantern on the coop connecting screen could flicker quickly.

## 0.1.0 (2026-12-25): Yomise, the night market

- A 3D festival street at night, with one open stall and three marked 準備中 for future games. Fullscreen from the first screen.
- Flashcards for hiragana, katakana and kanji (N5 to N1), with all cards or a chosen number, and a time limit or none.
- Answers in romaji or kana, accepted as you type. "Show answer" for when you're stuck.
- Solo rounds, and a two-player race joined by QR code or link.
- Same-Wi-Fi play from a Windows PC, with a script that opens the firewall to the local network only.
- Generated sound, fireworks, and shaders for the sky, paving, lanterns and LED cloth.

## 0.0.0 (2026-12-23): Folder initiation

- Example
