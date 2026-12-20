# Practice Desk

A personal study workspace for a 40-week software-engineering plan: what to open, where to stop, what to build and what still needs practice. Built with React, TypeScript, Vite, React Router, Tailwind CSS, Firebase Authentication and Cloud Firestore.

The curriculum is the bundled, read-only template `public/curriculum/engineering-40w-v1.json` (copied from `Study-Plan.json`). It is validated on load, and user changes are stored separately under `users/{uid}`.

![Today: the Day 4 checklist with exact LeetCode, video-range and build steps](docs/screenshots/today.png)

| Study Terrain (3D roadmap) | Dark theme | Phone |
| --- | --- | --- |
| ![3D terrain of the 40-week plan](docs/screenshots/terrain.png) | ![Today in the dark theme](docs/screenshots/today-dark.png) | ![Today at 390 px](docs/screenshots/mobile.png) |

Screenshots are from the development demo mode with sample progress.

## Quick start

```bash
npm install
npx playwright install chromium        # only for end-to-end tests
npm run dev                            # http://localhost:5173
```

With no Firebase config, `npm run dev` starts in **demo mode**. Demo mode is development-only and labelled with a banner on every screen. Accounts and progress live in this browser's localStorage under a `pd-demo:` prefix and never reach Firebase. Production builds never fall back to demo mode: without config they show a setup error.

To pin "today" while developing, add `?today=2026-12-24` to any URL (development builds only; clear it with `?today=clear`).

## Run against the Firebase Emulator Suite (no real project needed)

Requires Java 11+.

```bash
npm run dev:emulators                  # Auth :9099, Firestore :8080, UI :4000
VITE_USE_EMULATORS=true npm run dev    # app talks to the emulators
```

## Connect a real Firebase project

These steps need your project credentials. I could not do them for you.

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
- **History is immutable.** Before any plan change or move, every past date is frozen into `plans/{planId}/days/{date}`. Overdue work stays on its date until you move it explicitly, and a late completion never backdates a streak.
- **No duplicate credit.** Task status is one document per task ID (`d004-practice` and so on), so double-clicks, reloads and two tabs write the same doc. Attempt IDs are client operation IDs, and review IDs are deterministic (`problem--stage--date`), so a retry suggested twice on the same day is one review.
- **Data model** (all under `users/{uid}`): profile, `plans/{planId}`, `plans/{planId}/days/{date}`, `tasks/{taskId}`, `attempts/{id}`, `sessions/{id}`, `reviews/{id}`, `topics/{id}`, `resources/{id}`, and `activity/{date}` (rules only: the app recomputes summaries from attempts, completions and sessions, which stay the source of truth).
- **Security rules** (`firestore.rules`) deny by default, check ownership on every nested path and validate every writable field. Attempts are append-only and require a server timestamp; resources need an HTTPS URL unless they are labelled offline exercises.

## Test results (run on 20 Dec 2026)

- `npm test`: **40 passed** across 4 files. Covers the curriculum counts (40/240/720/480/120/197), Day 1 JDK setup and Day 240 mock review, ID and URL preservation, near-midnight Asia/Kolkata keys, workbook dates reproduced exactly at 150 min, 150→60 min after two completions, Day 4 2-of-3/Done/undo, the streak (Sat → rest Sun → Mon kept, missed Tue breaks after midnight), hint → independent, same-day retry merge, the four §8 scenarios, a 60-minute budget never exceeded, report denominators, and the workbook reader against `Study-Plan.xlsx`.
- `npm run test:rules`: **6 passed** on the Firestore emulator. Unauthenticated access is denied, user A is denied read/list/update/delete on all of user B's nested collections, owner access succeeds, and field validation holds.
- `npm run test:e2e`: **3 passed** on the Auth + Firestore emulators (Chromium):
  1. Register → 40-week plan → new account at zero → Day 4 → 2 of 3 → Done → Undo → 2 of 3 → reload → sign in from a second browser → hint → retry on Sat 26 Dec → independent retry → the report shows 3/720 blocks, 1/1 independent, 0/1 first-attempt, and 2 attempts for 1 unique problem.
  2. Keyboard-only sign-in, tab to a checkbox with a visible focus ring, check it, undo.
  3. Mobile at 390 px: the checklist comes before the rail, five bottom destinations, no horizontal scroll, settings in the avatar menu.
- `npm run validate:curriculum` and `convert:xlsx --verify`: the JSON matches the workbook on every source field (240 rows, 480 native hyperlinks).
- `npm run build`: passes.

**Not tested:** live Google sign-in against a real Firebase project, real password-reset email delivery, and any deployed environment. The emulator covers email/password. Google sign-in uses the standard Firebase popup and needs your project configured as described above.

## Known limitations

- The app subscribes to all of one user's tasks, attempts, reviews and sessions. That stays small for one learner (a few thousand documents at most) but is not paged by date range.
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

## Study Terrain (3D)

Roadmap → **Terrain** shows the plan as a contour landscape built with Three.js and GSAP, after threeui.com's Saltmere:

- **Rotate:** drag, pinch or scroll, or use the arrow keys on the focused map. Every column is one study day: ink columns are done, gold means Revisit, faint red means missed, and a teal beacon marks today.
- **Trace a week:** the slider glides the camera along the plan and shows that week's focus and its n / m.
- **Send a wave:** a ripple runs out from today; days with reviews due pulse gold as it passes.
- Click a column to open that day. Reduced motion skips the animation, and the Weeks view has the same information as a list. Three.js loads only when this view opens.

## Starting and clearing

- The 40-week plan can start **any day**: today, tomorrow, the original 21 December 2026, or a date you pick. Work begins on the first study weekday from that date.
- Settings → **Clear progress** deletes completions, statuses, notes, attempts, reviews, logged time and moved tasks (with a typed confirmation). Your plan, topics, resources and settings stay. You can keep the original dates or restart the plan from today.

## Design

The look follows [impeccable.style](https://impeccable.style/)'s own design system, by request: achromatic paper and ink, Alumni Sans display, Albert Sans text, JetBrains Mono labels, patina-teal LED indicators, kinpaku-gold highlights, recessed pill tracks, keycap controls and a terminal-black timer. The dark theme uses the site's neutral instrument palette. Tokens and rules are in `DESIGN.md` and `src/styles.css`.

Practice Desk uses its own name, logo and wordmark. It is not affiliated with impeccable.style.

## Fonts

Alumni Sans (display), Albert Sans (text), Figtree (digits only, for tabular figures) and JetBrains Mono, all self-hosted under the SIL Open Font License. The licence files are in `src/assets/fonts/`.
