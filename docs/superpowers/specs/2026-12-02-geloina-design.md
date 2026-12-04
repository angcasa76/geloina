# Geloina — Design

Status: approved by Gel (2026-12-02)

## 1. Intent

Geloina is a free, unlimited, Krillion-style rarity trivia game for Gel and a modest group of friends (more than a handful, never huge). Like Krillion, every prompt has many correct answers and rarer correct answers score more. The tiers are named after Gel's friends, and the "dive" is replaced by a white Audi A5-style car, driven by a cartoon Geloina (mangrove clam), racing across an illustrated Western University campus map in London, Ontario.

It is a fan-made game inspired by Krillion and is not affiliated with it.

## 2. Goals

- Two modes:
  - Daily: the same 7 prompts for everyone each day, one attempt per player per day, with a daily leaderboard.
  - Unlimited: endless back-to-back 7-prompt dives. Shows both the player's own best (on device) and one all-time global record with the holder's nickname.
- 25-second timer per prompt, the same as Krillion.
- Six scoring tiers. Points convert to meters at 1 point = 10 m.

| Tier name | Points | Meters | Campus destination |
|---|---|---|---|
| One in a Gelo | 100 | 1000 m | Taylor Library (Allyn & Betty Taylor) |
| Ryan | 85 | 850 m | Weldon Library |
| Niall | 60 | 600 m | Amit Chakma Engineering Building (ACEB) |
| Meelad | 30 | 300 m | UCC (University Community Centre) |
| Triston (Too Clever) | 15 | 150 m | Middlesex College |
| Alex | 10 | 100 m | Alumni Hall |
| Not accepted / timed out | 0 | 0 m | Car stays parked at the Richmond gates |

The maximum dive is 7 x 100 = 700 points = 7,000 m.

- Prompts are general knowledge: fair, real trivia, not silly or trick questions.
- Rarity is pre-ranked. Every valid answer for every prompt is assigned a tier ahead of time (Gel chose option A). It does not depend on crowd data.
- The Triston (Too Clever) tier holds the famous "obscure" answer: the one people reach for to seem clever, so it is predictable and scores low. Example: for "Name an amphibian", axolotl is Triston-tier.
- Forgiving autocorrect. An answer is accepted when either:
  - (a) it is a known other name for a valid answer (a synonym or alias with the same meaning), or
  - (b) its spelling is close enough to a valid answer to be clearly the same thing.
  It is never accepted when it is ambiguous or when it is actually a different thing.
- Driving animation. After each answer, the car drives along campus roads from the Richmond gates to that tier's building, with a meter counter ticking up, then parks.
- Works well on phones and laptops (responsive, touch and keyboard).

## 3. Non-goals

- No crowd-based or live rarity re-ranking (possible later).
- No user accounts on the public website. Players enter a nickname.
- No real anti-cheat. It's for friends: the one-play-per-day rule is enforced per device.
- No Audi logos, rings or badges. The car is drawn as an unbadged A5-style Sportback.
- No copying of Krillion's visual design, text or assets. Only the game format is borrowed.

## 4. Anti-goals (failure even if it "works")

- Dumb, trick or ambiguous questions.
- Rejecting answers that are clearly correct (a typo or an alternate name), or accepting a wrong answer because it is spelled close to a right one (for example, "Austria" must not match "Australia").
- Animations that make the game feel slow, or that drag on phones.
- Answers that a later prompt leaks or spoils.

## 5. Approaches considered

- A. Claude-hosted page only. Zero setup, but the leaderboard works only for people signed into Claude and invited. Rejected as the main version, because friends may not have Claude accounts.
- B. Static website (GitHub Pages) plus a free Firebase Firestore leaderboard. Anyone with the link plays and posts a score with a nickname. Gel does about 15 minutes of setup.
- C. Both (chosen by Gel). Build B as the real game, and also publish a Claude-hosted copy (with the artifact database as its leaderboard) so Gel can play-test right away.

Implications for the build: one codebase, with the leaderboard behind a small adapter that has two backends (Firestore and the artifact db). No backend is needed for scoring, because the answer bank ships with the page.

## 6. How it works

### 6.1 Game flow

1. Home screen: the Geloina logo with the clam in the car, buttons for Daily and Unlimited, and links to How to Play, today's leaderboard and your best score.
2. Each of the 7 prompts:
   - The prompt text and a 25-second countdown are shown, along with a text box. The answer is submitted with Enter or a button.
   - When the timer hits 0, whatever has been typed so far is submitted. An empty box scores 0.
   - Reveal: the tier card (friend name, points, meters). If autocorrect changed the answer, it shows "Accepted as ___". No other answers are shown yet (no spoilers mid-dive).
   - The car drives from the gates to the tier's building. The running total distance updates.
   - The car resets to the gates for the next prompt.
3. End-of-dive screen:
   - Total points and meters.
   - A 7-row summary showing each prompt, your answer and its tier.
   - Answer sheets, like Krillion: tap any prompt to browse every accepted answer for it, grouped by tier (One in a Gelo down to Alex), with your answer highlighted and a search box to filter.
   - A copyable plain-text share (one tier line per prompt plus the total). No emojis anywhere in the game.
   - In Daily, it then posts the score to the leaderboard under a nickname, which is remembered on the device. In Unlimited, it updates the high score and offers "Next dive".

### 6.2 Daily mode

- The 7 prompts are picked deterministically from the date in America/Toronto time, so everyone gets the same set. The day resets at midnight Toronto time.
- One attempt per device per day. An in-progress daily resumes if the tab is closed.
- The leaderboard shows today's scores, sorted by points with ties broken by total answer time. It shows the top 50, with your own row highlighted.

### 6.3 Unlimited mode

- Random 7-prompt dives. A player does not see a prompt again until they have seen the whole bank (tracked per device).
- Both the personal best (localStorage) and the global all-time record (with nickname, from the leaderboard backend) are shown on the home and end screens. A new global record is only accepted if it beats the stored one.

### 6.4 Prompt bank

- The launch target is about 150 prompts, but the bank must grow to many hundreds and then thousands across a wide range of genres. So the data is split into one file per genre and loaded via an index, a validator script checks every file (unique ids, every tier used, no duplicate or overlapping aliases between answers, reject lists), and adding a genre or a batch of prompts is just dropping in a new file.
- Initial genres (each grows over time): geography, science, nature and animals, food and drink, history, sport, film and TV, music, art and literature, language and words, technology, space, the human body, mythology and religion, cars and transport, business and brands, games and toys, everyday life. Each has a large answer list (roughly 40 to 150 answers), and every answer has a tier and its aliases.
- Data shape per prompt:
  - id, prompt text, category
  - answers: a list of { name, aliases[], tier }
- Tier assignment rule of thumb:
  - Alex: the first things most people say.
  - Meelad: common.
  - Triston: the famous "clever" pick.
  - Niall: uncommon.
  - Ryan: rare but known.
  - One in a Gelo: deep cuts.
- There are no Western-specific questions.

### 6.5 Answer matching (runs in the browser)

1. Normalize the input: lowercase, trim, strip accents and punctuation, collapse spaces, and drop a leading "the", "a" or "an".
2. Exact match against every answer's name and aliases (also normalized). Simple singular and plural forms are also tried. Aliases cover the "same meaning, different name" cases, for example "aubergine" for eggplant, "orca" for killer whale and "Holland" for Netherlands.
3. Fuzzy match on spelling only if there is no exact match, using Damerau-Levenshtein distance:
   - 4 characters or fewer: an exact match is required.
   - 5 to 8 characters: at most 1 edit.
   - 9 or more characters: at most 2 edits.
   - It is accepted only if exactly one answer is the closest, with no tie, and the input is not itself a known wrong answer. A per-prompt "reject" list holds tempting near-misses, such as Austria and Australia.
4. If the answer is still unmatched, it scores 0 ("Not on the list").
5. The game shows "Accepted as ___" whenever it corrected something, so the player always knows what counted.

### 6.6 Visuals

- Map: an illustrated, game-style SVG of the core Western campus. It is approximate, not survey-accurate: green space, the Thames River edge, main roads (Lambton Dr, Perth Dr and University Dr), and the seven landmarks drawn as simple recognizable building icons with labels. Road paths are defined so the car follows the roads.
- Car: an SVG side and three-quarter cartoon of a white A5-style Sportback with black optics (grille, window trim and mirrors), black rims and no badges. The wheels spin while driving.
- Driver: a cartoon Geloina mangrove clam, with a rounded, slightly triangular olive-brown shell and a friendly face, peeking out of the driver's window.
- Animation: about 1.2 to 2.5 seconds, scaled to the distance, with a tap-to-skip option. A small celebration plays for One in a Gelo.
- Look: Western purple accents on a clean, bright game UI. It is readable on phones, from a 360 px width upward.

### 6.7 Tech

- A plain static site with no build step: index.html, styles, JavaScript modules, and data/prompts.json (or a JS file) for the bank.
- Leaderboard adapter with this interface:
  - submitDailyScore(date, nickname, points, timeMs)
  - getDailyBoard(date)
  - getGlobalBest() and submitUnlimitedBest(nickname, points)
- Backends:
  - Firestore, for the GitHub Pages site. Security rules allow only creating score documents that pass validation (points 0 to 700, nickname 1 to 16 characters, a date string). No updates or deletes.
  - Artifact db, for the Claude-hosted copy.
  - If neither is available, the game is still fully playable and the leaderboard is hidden.
- Local state lives in localStorage (wrapped in try/catch): nickname, the in-progress daily, the daily-played flag, the seen-prompt history and the personal best.
- Deliverables:
  - The repo.
  - A deploy guide with step-by-step setup for GitHub Pages and Firebase.
  - The Claude-hosted test copy.

## 7. Calls made by Claude (Gel can override)

- When the timer hits 0, whatever has been typed so far is submitted.
- The car resets to the gates for every prompt, and the total distance is a running counter.
- The daily resets at midnight Toronto time, and leaderboard ties are broken by speed.
- Launch with about 150 prompts; grow to far more across many genres.
- There is no sound at launch.
