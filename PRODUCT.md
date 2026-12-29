# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React, TypeScript, Vite, React Router, Tailwind CSS, Firebase Authentication and Cloud Firestore (pinned by Website-Prompt.md §11). No live Firebase project yet: development runs on the Firebase Emulator Suite plus a clearly labelled local demo mode.

## Users

One learner (the owner) who works with React and is moving toward backend-focused full-stack roles and SDE interviews. About 2.5 hours a day, six days a week, studying alone at a desk, usually with the lesson video or LeetCode open in another tab.

## Product Purpose

Practice Desk is a personal study workspace. On sign-in it answers: what to open, where to stop, what to build and what still needs practice. Success means the learner follows a plan built from their answers without losing their place, logs honest outcomes, and can see where they stand from real evidence.

## Positioning

It runs on the learner's actual curriculum: exact video timestamps, exact LeetCode problems and one continuous project (a purchase approval system). Its recommendations are explainable and come from recorded attempts, not invented courses.

## Operating Context

- The source curriculum is Study-Plan.json (template `engineering-40w-v1`, starts Monday 21 December 2026, Asia/Kolkata, Mon–Sat).
- Each study day has three blocks: practice (60 min), lesson (30 min) and build (60 min).
- External resources (YouTube, LeetCode, docs) open in a new tab while the study page stays open.
- Workbook statuses: To do, Started, Revisit, Done.

## Capabilities and Constraints

- Quests (today's tasks), Tower (roadmap with project milestones as bosses), Training (practice library and sessions), Rematches (reviews), Status (reports, stats and rank) and Log (journal).
- XP, levels, ranks, stats, weapons and streak fire are worked out from saved history. None of them is stored or made up.
- No focus timer. (User, 28 Dec 2026: "i dont need focus timer, absolute waste".) Minutes are typed in.
- Explainable recommendation engine in pure TypeScript. No paid AI API is required.
- Never fabricate lessons, timestamps, completed sessions, reports, streaks or course links.
- A link click or timer expiry never counts as completion. LeetCode submissions are never claimed as verified.
- All private data is scoped to users/{uid}. The bundled curriculum template is read-only.

## Brand Commitments

- Name: Practice Desk.
- Visual direction (user, 28 and 29 Dec 2026): a tower-climbing game, "tower of hell type or solo leveling so we level up and game type", drawn as anime. On 29 Dec the user supplied two Solo Leveling key visuals and asked for "the type of artwork i attached" on all pages, "instead of a 3d bad looking UI", and with no three.js. So: painted manhwa-style key art, an original hunter, indigo night with cyan, violet and pink light. The streak is fire around the hunter. Still standing: no pale white light mode, no coloured dots, and pages that do not distract from the work.
- Setup asks one question at a time (focus, level, time, days, start) and builds the plan from the answers. It never asks the learner to choose between a "40-week" and a "custom" plan. (User, 28 Dec 2026.)
- Kept from the brief: a data-dense workspace, a dark theme, tabular numerals for durations and small line icons.

## Evidence on Hand

- Study-Plan.json: 40 weeks, 240 days, 720 blocks, 480 URLs and 120 distinct LeetCode problems across 197 attempts.
- Project examples use fictional purchase data only.
- There are no real users, testimonials or analytics. A new account starts at zero.

## Product Principles

1. Show the next thing to do before anything else. The game dresses the plan; it never hides it.
2. Completion, time and proficiency are separate measurements, each with a stated denominator.
3. History is immutable: schedule edits change the future only.
4. Every recommendation carries its reason.
5. Never invent data to fill a gap. Say that the content is missing.

## Accessibility & Inclusion

Visible keyboard focus, labelled controls, adequate contrast, large touch targets, reduced-motion support and text equivalents for charts. Status is never shown by colour alone. Primary actions stay visible at 1366 × 768, and the layout works at 390 px.
