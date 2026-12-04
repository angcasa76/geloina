# Putting Geloina online

This gets Geloina onto a free public website (GitHub Pages) with a free leaderboard (Firebase Firestore). It takes about 15 minutes. You need a GitHub account and a Google account.

The game also works without step B. It just won't have a leaderboard or the all-time record.

---

## A. Put the site on GitHub Pages

1. Go to https://github.com/new.
2. For **Repository name**, type `geloina`.
3. Leave it **Public**. Pages is free for public repos.
4. Don't tick any of the "Initialize" boxes. Click **Create repository**.
5. On your computer, open a terminal in the `geloina` folder (the one with `index.html` in it).
6. Run these, replacing `YOUR-USERNAME` with your GitHub username:
   ```
   git remote add origin https://github.com/YOUR-USERNAME/geloina.git
   git branch -M main
   git push -u origin main
   ```
7. On GitHub, open the repo and click **Settings** (top bar), then **Pages** (left sidebar).
8. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
9. Set **Branch** to `main` and the folder to `/ (root)`, then click **Save**.
10. Wait about a minute and refresh the page. The site's address appears at the top, for example `https://YOUR-USERNAME.github.io/geloina/`.
11. Open it and play one prompt to check it works. The leaderboard link stays hidden until step B is done.

## B. Add the leaderboard (Firebase Firestore)

### Create the project

1. Go to https://console.firebase.google.com and click **Create a project** (or **Add project**).
2. Name it `geloina` and click **Continue**.
3. Turn **Google Analytics** off, since it isn't needed. Click **Create project**, then **Continue** when it finishes.

### Create the database

4. In the left sidebar, open **Build**, then **Firestore Database**.
5. Click **Create database**.
6. For **Location**, choose `northamerica-northeast2 (Toronto)`. You can't change this later. Click **Next**.
7. Choose **Start in production mode** and click **Create**.

### Paste in the security rules

8. Still in Firestore Database, click the **Rules** tab.
9. Delete everything in the editor.
10. Open `firestore.rules` from this repo, copy all of it, and paste it into the editor.
11. Click **Publish**.

These rules let anyone read the leaderboard and add one score at a time. Scores have to be 0 to 700 points, nicknames 1 to 16 characters, and the optional friend code (used by the Friends tab) exactly 6 letters and numbers. Nobody can edit or delete a score. The all-time record can only ever go up. If you set up Firebase before friend codes existed, paste the rules again so scores with a friend code are accepted.

### Connect the site to the database

12. Click the gear icon next to **Project Overview** (top left), then **Project settings**.
13. Scroll to **Your apps** and click the web icon `</>`.
14. For **App nickname**, type `geloina-web`. Leave **Firebase Hosting** unticked, then click **Register app**.
15. Firebase shows a block of code that contains `const firebaseConfig = { ... };`. Copy just the `{ ... }` part, braces included.
16. Open `js/firebase-config.js` in this repo and replace `null` with what you copied. It should look like this, with your own values:
    ```js
    export const firebaseConfig = {
      apiKey: "AIza...",
      authDomain: "geloina-xxxx.firebaseapp.com",
      projectId: "geloina-xxxx",
      storageBucket: "geloina-xxxx.appspot.com",
      messagingSenderId: "1234567890",
      appId: "1:1234567890:web:abc123"
    };
    ```
    These values are meant to be public. The security rules from steps 8 to 11 are what protect the data.
17. Save the file, then commit and push it:
    ```
    git add js/firebase-config.js
    git commit -m "Connect leaderboard"
    git push
    ```

### Test it

18. Wait about a minute for GitHub Pages to update, then open your site and refresh.
19. **Today's leaderboard** should now show on the home screen.
20. Play a Daily, enter a nickname, and click **Post score**. Your row should appear in the leaderboard.
21. In the Firebase console, open **Firestore Database**, then **Data**. You should see `daily`, then today's date, then `scores`, with your score in it.
22. Optional: check the rules. On the **Rules** tab, open **Rules Playground**, choose **create**, and set the path to `daily/2026-12-02/scores/test`. Use a document with `points: 701` and it should be **denied**. Change it to `points: 300` (plus `nickname`, `timeMs` and `createdAt` set to `request.time`) and it should be **allowed**.

The free Spark plan covers 50,000 reads and 20,000 writes a day, which is far more than a friend group will use.

---

## Adding more prompts

Prompts live in `data/genres/`, one file per genre. `data/index.json` lists which genre files get loaded.

### Add prompts to an existing genre

1. Open the genre's seed file, for example `data/seed/sport.json` (hand-written prompts live in `data/seed/`; `data/genres/` is built output).
2. Add a new object to the list:
   ```json
   {
    "id": "sport-cfl-team",
    "text": "Name a CFL team",
    "when": "current",
    "generic": ["the"],
    "reject": ["Toronto Raptors"],
    "answers": [
     { "name": "Toronto Argonauts", "aliases": ["Argos", "Argonauts"], "tier": "alex" },
     { "name": "Hamilton Tiger-Cats", "aliases": ["Ticats", "Tiger Cats"], "tier": "meelad" },
     { "name": "Ottawa Redblacks", "aliases": ["Redblacks"], "tier": "gelo" }
    ]
   }
   ```
   - `when` (required) is the time span the answers come from. It shows as a yellow tag above the prompt. Use one of:
     - `all-time`: anyone or anything, ever.
     - `current`: only what is true right now (current teams, today's countries).
     - `since 2000`, or `before 1990`, for an open-ended span.
     - `2010-2019`, for a closed range.
     - `1994 or 2026`, for two specific years.
     - `timeless`, when time does not matter (colours, bones); no tag is shown.
   - `id` must be unique across every file. Never rename or delete the id of a prompt people have played, or their saved progress for that dive is dropped.
   - `tier` is one of `gelo`, `ryan`, `niall`, `meelad`, `triston` or `alex`:
     - `alex` is for the first things most people say.
     - `gelo` is for deep cuts.
     - `triston` is for the famous "clever" pick.
   - `aliases` are other names that should count as the same answer.
   - `reject` (optional) lists near-misses that must not be accepted through typo correction.
   - `generic` (optional) lists words that are optional on both sides, like "lake" in "Lake Huron" or "desert" in "Gobi Desert".
   - Each prompt needs at least 20 answers. List them roughly from most to least obvious; the build re-ranks tiers so there is exactly one One in a Gelo.
3. Build and check:
   ```
   node tools/build-lists.mjs
   node tools/validate-bank.mjs
   ```
   `build-lists.mjs` turns every seed genre into the files the game loads, fills prompts that have a data recipe with every answer the data knows (cities, countries, languages, Pokemon, songs, comic characters, board games and more), and adds the big data-only prompts. Tiers are re-ranked so each prompt has exactly one One in a Gelo.
   It prints `OK` or lists exactly what to fix.
4. Commit and push. The site updates on its own.

### Add a whole new genre

1. Create `data/genres/<name>.json` containing a list of prompts, as above.
2. Add a line for it to `data/index.json`, for example `{ "id": "cfl", "name": "Canadian Football", "file": "genres/cfl.json" }`.
3. Run `node tools/validate-bank.mjs`, then commit and push.

The Daily picks 7 prompts from the whole bank using the Toronto date, so everyone gets the same set. Adding prompts reshuffles the pick, including today's for anyone who hasn't started yet, so push new prompts late at night. Anyone mid-dive or finished keeps their own set.

---

### Generate thousands more prompts from Wikidata

`tools/build-nba.mjs`, `tools/build-nfl.mjs` and `tools/build-ufc.mjs` build the every-player genres (NBA from Basketball Reference, NFL from nflverse, UFC from UFCStats). `tools/build-nba.mjs` builds the NBA genre from Basketball Reference data (a public GitHub copy): every player in league history, every team's full all-time roster, current players, decades, positions, colleges, All-Stars and career milestones. Rarity comes from fame: career points, All-Star and All-NBA picks, MVPs, the Hall of Fame and how recently someone played. Run `node tools/build-nba.mjs` from the repo root to refresh it (it downloads the data the first time).

`tools/generate-wikidata.mjs` builds prompts from Wikidata, a free public database. It covers full all-time rosters for every NFL team and for every club in 13 soccer leagues (Premier League, Championship, La Liga, Serie A, Bundesliga, Ligue 1, Eredivisie, Primeira Liga, Belgian Pro League, Süper Lig, MLS, Brazil Série A, Saudi Pro League). It also makes oddly specific prompts: players who played for two named clubs, clubs by colour, trophy winners, players of a nationality in a league, stadiums by country, NBA and NFL players by college, NBA players by country, games in a series, dishes by country and animals by group. Every prompt also gets name-pattern versions (starting or ending with a letter, a Z in it, a double letter and so on). It ranks each answer's rarity by how many Wikipedia language editions have a page on it. You run it on your own computer because it needs internet access.

1. Run `node tools/generate-wikidata.mjs --list` to see the templates.
2. Preview one prompt with `node tools/generate-wikidata.mjs --template nfl-rosters --dry-run`. Check that it looks right.
3. Generate everything with `node tools/generate-wikidata.mjs --all`. This takes a few minutes, since it waits between requests to be polite to Wikidata.
4. Run `node tools/validate-bank.mjs`, then commit and push.

Generated prompts are saved in small chunk files with a manifest. Players only download the prompts they actually get, so the site stays fast even with tens of thousands of prompts. Genres take turns when prompts are picked, so the huge roster genres can't crowd out the rest. Letter variants ("Name a ___ starting with B") are made automatically from any prompt with enough answers.

If the generator prints `league not found` for a league, Wikidata uses a different name for it. Send me the line and I'll fix the label.

## Running it locally

Any static server works:
```
python3 -m http.server 8000
```
Then open http://localhost:8000. Add `?lb=memory` to the address to try the leaderboard without Firebase (scores reset when you reload).

### Tests

```
npm install
npm test                                       # unit tests
python3 -m http.server 8765 & python3 tests/e2e_smoke.py   # browser smoke test (needs Playwright)
node tools/build-single.mjs                    # rebuild the single-file Claude-hosted copy into dist/
```
