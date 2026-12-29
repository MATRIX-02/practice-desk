# Practice Desk

A personal study workspace that plays like a tower-climbing game. It builds a software-engineering study plan from your answers, and shows what to open, where to stop, what to build and what still needs practice. Every week of the plan is a floor, every task is a gate, and finished work levels up your hunter. Built with React, TypeScript, Vite, React Router, Tailwind CSS, Firebase Authentication and Cloud Firestore.

The curriculum is the bundled, read-only template `public/curriculum/engineering-40w-v1.json` (copied from `Study-Plan.json`). It is validated on load, and user changes are stored separately under `users/{uid}`.

![Quests at night: the day's gates with exact LeetCode, video-range and build steps, beside the hunter's painting](docs/screenshots/today-dark.png)

| Practice session | Day theme | Phone |
| --- | --- | --- |
| ![A practice session with notes and outcome](docs/screenshots/session.png) | ![Quests in the day theme](docs/screenshots/today.png) | ![Quests at 390 px](docs/screenshots/mobile.png) |

| Code workspace | Daily journal |
| --- | --- |
| ![Java draft beside the exercise and outcome tabs](docs/screenshots/code.png) | ![The daily log beside the month and plan progress](docs/screenshots/journal.png) |

Screenshots are from the development demo mode with sample progress.

## Code and GitHub

Choose **Code** on a task or **Code & GitHub** in a practice session. Use the file tabs to work on a solution while keeping the prompt, notes and outcome in view. The editor autosaves drafts in this browser per account and task. Download important drafts before clearing browser data. Run and test code on the exercise site or in your IDE.

1. In the workspace, choose **GitHub** and create a [fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) for just the intended repository. Grant **Contents → Read and write** to commit or **Read-only** to attach existing work. The token lives in tab memory until refresh, disconnect or sign-out. API requests go directly to GitHub.
2. Choose an initialized repository and an existing branch. Select up to 12 UTF-8 files of at most 100 KB each. Review the paths, message and diff for unintended edits or secrets before confirming. Preview uses read requests. Publishing rechecks the branch head and uses a non-forced update. **Confirmed commits are real even in demo mode.** Branch rules and repository workflows still apply.
3. To link previous work, choose **Existing commit** and select a recent commit or enter its SHA. Practice Desk saves the link and commit metadata in the journal. Removing the link leaves the repository untouched.

## Adaptive schedule and the Log

New plans default to adaptive scheduling. For an existing plan, go to **Settings → Customize plan → Adaptive schedule → Preview changes → Apply changes**. Leave it off for fixed dates.

- Complete extra tasks from the Tower to bring later work forward. Today's quests stay as they are. The projection recalculates around completed work, missed tasks, required retries, manual moves, rest days and pauses. Mark a task too hard to schedule optional extra practice in two days.
- Open **Log** and choose a date to see activity in the plan's timezone. The journal combines completions, topics, attempts, mistakes, time and linked commits. Use **Log video as watched** in a lesson to record viewing. The journal also shows the original and projected finish dates and a suggested next task.
- These features require no paid API or AI service. Hosted usage depends on [Firestore quotas](https://firebase.google.com/docs/firestore/quotas), [GitHub API limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) and the repository's own automation settings.

## Quick start

```bash
npm install
npx playwright install chromium        # only for end-to-end tests
npm run dev                            # http://localhost:5173
```

With no Firebase config, `npm run dev` starts in **demo mode**. Demo mode is development-only and labelled with a note on every screen. Accounts and progress live in this browser's localStorage under a `pd-demo:` prefix and never reach Firebase. Production builds never fall back to demo mode: without config they show a setup error.

To pin "today" while developing, add `?today=2026-12-24` to any URL (development builds only; clear it with `?today=clear`).

## Run against the Firebase Emulator Suite (no real project needed)

Requires Java 11+.

```bash
npm run dev:emulators                  # Auth :9099, Firestore :8080, UI :4000
VITE_USE_EMULATORS=true npm run dev    # app talks to the emulators
```

## Connect a real Firebase project

**Upgrading an existing installation?** Deploy the updated `firestore.rules` before the new frontend. Earlier rules deny access to the journal collection and new plan fields.

1. Create a project at https://console.firebase.google.com and add a **Web app**.
2. Copy `.env.example` to `.env.local` and fill in `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID`. These are public web identifiers, not secrets. Never put service-account JSON or AI keys in this file.
3. **Authentication → Sign-in method:** enable **Email/Password** and **Google**. For Google, choose a support email.
4. **Authentication → Settings → Authorised domains:** add every domain that will serve the app, for example `localhost` (present by default) and your hosting domain.
5. **Firestore Database:** create a database in production mode, then deploy the rules and indexes:
   ```bash
   npx firebase login
   npx firebase use --add               # pick your project
   npx firebase deploy --only firestore:rules,firestore:indexes
   ```
6. `npm run build` and serve `dist/` from any static host. `firebase.json` includes a Hosting config with an SPA rewrite if you choose `npx firebase deploy --only hosting`. No public deployment was done.

Password reset emails use Firebase's default template. Customise it under Authentication → Templates.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server (demo mode unless configured) |
| `npm run build` | Typecheck, then production build to `dist/` |
| `npm test` | Unit tests (Vitest): curriculum, dates, schedule, completion rules, streaks, reviews, recommendations, report denominators, workbook reader |
| `npm run test:rules` | Firestore security-rules tests on the emulator |
| `npm run test:e2e` | Playwright end-to-end tests on the Auth + Firestore emulators (ignores `.env.local`, so a real project is never touched) |
| `npm run validate:curriculum` | Validate the bundled template and print its counts |
| `npm run convert:xlsx -- ../Study-Plan.xlsx --verify public/curriculum/engineering-40w-v1.json` | Verify the JSON against the workbook (source fields, links and stop points) |
| `npm run convert:xlsx -- <Study-Plan.xlsx> <out.json> [--metadata ref.json]` | Convert the workbook when no JSON exists |

The converter reads the **Plan** sheet: the start date in D5, headers in row 7 and data in rows 8–247 (B day, C week, D date, E status, F practice, G lesson, H exact stop, I build/test). It takes the native hyperlink targets in F and G from the worksheet relationships, ignores blank C4, and derives week and date from the original Monday and day index when formula results are missing. It refuses to overwrite an existing JSON, so the plan is never imported twice. Topics, patterns and week focus are not in the workbook. Pass `--metadata` to copy them, or the output is marked `"metadataSource": "heuristic"`.

## How it works

- **Domain logic is pure TypeScript** in `src/domain/` with no React and no Firebase: `curriculum` (validation, boundaries), `dates` (timezone-aware date keys), `schedule` (packing, freezing history, previews), `status` (day status and toggles), `streak`, `reviews` (hint → Revisit → retry +2 days → recall +7/+21), `recommend` (explainable engine) and `reports` (metrics with denominators).
- **Persistence** goes through a tiny `DataStore` interface (`src/data/store.ts`). Domain actions produce write operations that are applied atomically: a Firestore `writeBatch`, or localStorage in demo mode. Writes are optimistic. A failed save rolls the screen back and offers Retry. Undo writes the previous state back.
- **Schedule history** is frozen in `plans/{planId}/days/{date}` before edits that affect past assignments. Adaptive plans carry misses forward. Fixed plans leave overdue work on its original date. A late completion never backdates a streak.
- **No duplicate credit.** Task status is one document per task ID (`d004-practice` and so on), so double-clicks, reloads and two tabs write the same doc. Attempt IDs are client operation IDs, and review IDs are deterministic (`problem--stage--date`), so a retry suggested twice on the same day is one review.
- **Data model** (all under `users/{uid}`): profile, `plans/{planId}`, `plans/{planId}/days/{date}`, `tasks/{taskId}`, `attempts/{id}`, `sessions/{id}`, `journal/{id}`, `reviews/{id}`, `topics/{id}`, `resources/{id}`, and `activity/{date}` (rules only: the app recomputes summaries from attempts, completions and sessions, which stay the source of truth).
- **Security rules** (`firestore.rules`) deny by default, check ownership on every nested path and validate every writable field. Attempts are append-only and require a server timestamp; resources need an HTTPS URL unless they are labelled offline exercises.

## Verification

Run `npm run test:all` for unit, Firestore rules and Chromium tests. Coverage includes schedule changes, pinned tasks, early completions, journal dates, account isolation, mobile navigation, editor draft recovery and GitHub previews and commits. The browser suite uses Firebase emulators and intercepts GitHub calls with simulated responses. It requires no real token and makes no live commits.

Live Google sign-in, password-reset email delivery and repository permissions depend on the configured services.

## Known limitations

- The app subscribes to all of one user's tasks, attempts, reviews, journal entries and sessions. That stays small for one learner (a few thousand documents at most) but is not paged by date range.
- Planned minutes come from the bundled block estimates. Video runtime is shown separately and never inferred.
- Recommendations never split a task, because the curriculum has no chapter-level boundaries to split on. When nothing fits, the shortest valid task and the extra minutes it needs are shown.
- Supplemental exercises (16 recall prompts, 2 system-design prompts, 1 project exercise and 1 offline coding exercise) are original and labelled "Supplemental". Their source links point to pages the workbook already uses.
- There is no optional AI expansion. Everything works without a model provider.

## Install on your phone (PWA)

Practice Desk is a Progressive Web App: it installs to the home screen and loads offline after the first visit.

- **Android (Chrome):** open the site, then use Settings → App and reminders → Install, or Chrome's menu → Install app.
- **iPhone/iPad (Safari):** Share → Add to Home Screen. Notifications on iOS need the installed app on iOS 16.4 or later.
- The service worker (`public/sw.js`) caches the app shell and the curriculum. Firebase traffic is never cached. The build writes `precache-manifest.json`. The worker runs only in production builds; set `VITE_SW_DEV=true` to try it under `npm run dev`.
- PWAs need HTTPS (or `localhost`) to install.

### Reminders (no server)

Settings → App and reminders sets a daily reminder time per device and whether to include reviews that are due. It also has "Send a test reminder".

- While the app is open, even in a background tab, the reminder fires at your time on days with unfinished tasks or due reviews. It never fires twice in one day.
- On Android Chrome with the app installed, Periodic Background Sync lets the browser wake the worker to check (best effort; the browser decides how often).
- No push server is used, as you chose, so reminders can't be relied on while the phone is idle and the app is fully closed. For that, add Firebase Cloud Messaging with a scheduled Cloud Function, which needs the Blaze plan.

## Playing a day

- **Quests** shows the day as gates: practice, lesson and build. Select a date in the week strip above them; the arrows go to the study day before or after. **Details** opens a gate's exact steps.
- Only a check or a saved outcome clears a gate. Opening a link never does. Undo takes the XP back.
- There is no timer. To record time, type it under **Log minutes** in a gate's details.
- **Tower** shows the weeks as floors. A project milestone is the boss of its floor.
- **Rematches** are problems that come back for another try, on the dates the review rules set.
- **Quick find** (Ctrl+K or ⌘K) searches tasks, topics, workbook days and pages. Use the arrow keys and Enter to open a result, or Escape to close.

### Levels, ranks and fire

Everything is worked out from your saved history. Nothing is stored twice and nothing is invented.

| Earned by | What you get |
| --- | --- |
| Finishing a task | 1 XP for each planned minute |
| Solving a problem alone, once per problem | 10 XP |
| Finishing every required task of a day | 20 XP |
| Levels 1, 10, 20, 30, 40, 50 | Ranks E, D, C, B, A, S |
| Levels 1, 10, 25, 50 | Outfits: Drifter, Runner, Vanguard, Ascendant |
| Levels 1, 10, 25, 40, 50 | Short blade, twin daggers, longsword, glaive, greatsword |
| Beating every boss | Rift scythe |
| Streaks of 1, 3, 7, 14 and 30 days | Fire: Spark, Flame, Gold, Blue, Storm |

**Status** shows six stats. Each counts one real thing: practice tasks finished, lessons finished, builds finished, problems solved without help, rematches won and the longest streak.

## Starting and clearing

- A plan can start **any day**: today, tomorrow, the original 21 December 2026, or a date you pick. Work begins on the first study weekday from that date.
- Settings → **Clear progress** deletes completions, statuses, notes, attempts, reviews, journal entries, logged time and moved tasks (with a typed confirmation). Your plan, topics, resources, local code drafts and settings stay. You can keep the original dates or restart the plan from today.

## GitHub connection

"Connect with GitHub" works like other sites' GitHub buttons: you approve on GitHub's page and you're connected. Firebase Authentication does the token exchange, so there is no server of ours and no cost (GitHub OAuth apps and Firebase's GitHub sign-in are free).

One-time setup, about 5 minutes:

1. **Firebase console** → Authentication → Sign-in method → Add provider → **GitHub**. Copy the callback URL it shows (for this project: `https://practice-desk-6dd6c.firebaseapp.com/__/auth/handler`).
2. **GitHub** → Settings → Developer settings → OAuth Apps → **New OAuth App**:
   - Application name: Practice Desk
   - Homepage URL: `https://matrix-02.github.io/practice-desk/`
   - Authorization callback URL: the URL from step 1
   - Register, then **Generate a new client secret**.
3. Back in Firebase, paste the GitHub **Client ID** and **Client secret** into the GitHub provider and save. The secret stays in Firebase, never in this app.
4. Firebase → Authentication → Settings → **Authorised domains**: make sure `localhost` and `matrix-02.github.io` are listed.

### Auto-save to GitHub

Settings → GitHub → **Auto-save to GitHub** is off until you turn it on:

1. Connect this device ("Connect with GitHub", or a personal access token).
2. Type a repository name. If it already exists you get a warning and must confirm. If it doesn't, Practice Desk creates it as a **public** repository.
3. Choose the layout: **By topic** (default; `dsa/hashing/contains-duplicate/Solution.java`, `java/day-004-…/`) or **By week and day** (`week-01/day-004-contains-duplicate/`).

From then on, **Save** (or Ctrl/Cmd+S) in the code workspace commits that task's files, plus a `README.md` with the task, link, latest outcome, approach and notes, and the root `README.md` index. Saves seconds apart become one commit. A save with no changes makes no commit. Each commit is linked to the task and shows in the Log. The code workspace appears only on tasks that involve code. Lessons, diagrams, write-ups and talks don't get one.

How the connection behaves:

- **Access:** pick **Public repos** (`public_repo` scope) or **Public and private** (`repo` scope). For access limited to a single repository, use "Use a personal access token instead" with a fine-grained token.
- **Linking:** GitHub is linked to your existing Practice Desk account; you still sign in the way you do now.
- **Remember on this device:** saves the token in this browser so a refresh doesn't disconnect you. It is never stored in Firestore. Disconnect or sign-out removes it. To revoke access completely, use GitHub → Settings → Applications → Authorized OAuth Apps.
- **Demo mode** has no Firebase, so it offers the token option only.

## Design

The app looks like the key art of an anime game. Each page opens with a painting that melts into plain ground, and the work is done on that ground. Night is indigo ink with cyan light; day is the bright azure of an open gate. Tokens and rules are in `DESIGN.md` and `src/styles.css`.

- **The hunter** is an original character with one painting for each outfit. The paintings move: one eye burns with blue flame, hair and cloth lift in the wind, and the streak's fire burns behind the figure. Finish a task and both eyes catch fire while the hunter smiles (`-smile` pictures hold the mouth). One small WebGL program does this (`src/art/living.ts`), with no 3D and no library. A `-map` picture beside each painting says where things move, and `src/art/eyes.json` says which eye burns, which way the flame is swept, and where the lit iris and its eyelids are, so the eyes can follow the mouse.
- **The scenes**, gates, bosses and weapons are single pictures in `src/assets/art/`, addressed through `src/art/files.ts`. Each is downloaded only when it is shown, and phones get the `-s` size.
- The pause button and the system's reduced-motion setting both stop everything that moves. The still painting shows then, and in any browser without WebGL.

### The art

The pictures are AI-generated. They were made for this project with [Animagine XL 4.0](https://huggingface.co/cagliostrolab/animagine-xl-4.0) (CreativeML Open RAIL++-M licence), an open model for anime illustration, running on a home graphics card at no cost. The prompts describe an original character and places, and name no artist, series or existing character. The figures were cut out with [anime-segmentation](https://github.com/SkyTNT/anime-segmentation). Each was then enlarged with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) and redrawn lightly at the larger size, with a second close-up pass on faces, so the lines stay sharp on a large screen.

To add or replace a picture, save a `.webp` under the same name in `src/assets/art/`. Delete its `-map` file unless you redraw that too: without a map the picture simply stays still. In a map, red is the figure, green is hair and cloth, blue is light, and alpha is the air around the figure. The model also runs free in the browser on [Hugging Face](https://huggingface.co/spaces/Asahina2K/animagine-xl-4.0).

## Fonts

One family, cut from Mona Sans: Bloom Wide for titles and Bloom Sans for everything else. JetBrains Mono is for code. All are self-hosted under the SIL Open Font License. The licence files are in `src/assets/fonts/`.
