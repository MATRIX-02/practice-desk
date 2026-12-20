# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React, TypeScript, Vite, React Router, Tailwind CSS, Firebase Authentication and Cloud Firestore (pinned by Website-Prompt.md §11). No live Firebase project yet: development runs on the Firebase Emulator Suite plus a clearly labelled local demo mode.

## Users

One learner (the owner) who works with React and is moving toward backend-focused full-stack roles and SDE interviews. About 2.5 hours a day, six days a week, studying alone at a desk, usually with the lesson video or LeetCode open in another tab.

## Product Purpose

Practice Desk is a personal study workspace. On sign-in it answers: what to open, where to stop, what to build and what still needs practice. Success means the learner follows the 40-week plan (or a custom plan) without losing their place, logs honest outcomes, and can see where they stand from real evidence.

## Positioning

It runs on the learner's actual curriculum: exact video timestamps, exact LeetCode problems and one continuous project (a purchase approval system). Its recommendations are explainable and come from recorded attempts, not invented courses.

## Operating Context

- The source curriculum is Study-Plan.json (template `engineering-40w-v1`, starts Monday 21 December 2026, Asia/Kolkata, Mon–Sat).
- Each study day has three blocks: practice (60 min), lesson (30 min) and build (60 min).
- External resources (YouTube, LeetCode, docs) open in a new tab while the study page stays open.
- Workbook statuses: To do, Started, Revisit, Done.

## Capabilities and Constraints

- Today checklist, Roadmap with project milestones, Practice library and sessions, Reviews queue, Reports.
- Explainable recommendation engine in pure TypeScript. No paid AI API is required.
- Never fabricate lessons, timestamps, completed sessions, reports, streaks or course links.
- A link click or timer expiry never counts as completion. LeetCode submissions are never claimed as verified.
- All private data is scoped to users/{uid}. The bundled curriculum template is read-only.

## Brand Commitments

- Name: Practice Desk.
- Binding visual reference (user, 20 Dec 2026): "Follow the https://impeccable.style/ design entirely." The look follows impeccable.style's own system: achromatic paper and near-black ink, Alumni Sans display, Albert Sans text, JetBrains Mono labels, patina-teal LED indicators, kinpaku-gold highlights, recessed pill tracks, keycap controls and dark instrument panels. This replaces the brief's original warm/navy palette. The user rejected the first build's style and its navy dark mode.
- Kept from the brief: a quiet, data-dense workspace, a dark theme, tabular numerals for durations, small line icons, and no hero banner, decorative gradients or oversized counters.

## Evidence on Hand

- Study-Plan.json: 40 weeks, 240 days, 720 blocks, 480 URLs and 120 distinct LeetCode problems across 197 attempts.
- Project examples use fictional purchase data only.
- There are no real users, testimonials or analytics. A new account starts at zero.

## Product Principles

1. Show the next thing to do before anything else.
2. Completion, time and proficiency are separate measurements, each with a stated denominator.
3. History is immutable: schedule edits change the future only.
4. Every recommendation carries its reason.
5. Never invent data to fill a gap. Say that the content is missing.

## Accessibility & Inclusion

Visible keyboard focus, labelled controls, adequate contrast, large touch targets, reduced-motion support and text equivalents for charts. Status is never shown by colour alone. Primary actions stay visible at 1366 × 768, and the layout works at 390 px.
