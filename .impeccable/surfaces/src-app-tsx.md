---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

# Surface brief: Practice Desk app (Today, Roadmap, Practice, Reviews, Reports, Settings)

Mode: Operate. Redesign: the previous warm/navy/teal world is discarded. Audience and job unchanged (see PRODUCT.md).
Constraints: Website-Prompt.md §4 layout (sidebar, two-thirds checklist, mobile bottom bar), a11y, 1366×768 and 390 px.

## Direction contract

- THESIS: The study desk is drawn in impeccable.style's own instrument language: grey paper, near-black ink, and a few lit indicators. It refuses colour as decoration. Colour appears only as a teal LED or a gold highlight.
- OWN-WORLD: Achromatic paper (oklch 97.8% 0), white raised panels (99.5%), deep insets (95%) and recessed tracks (92%), with ink at 20–22%. Hairlines are ink at 8%; control edges are ink at 45%. Patina teal (70% .12 188) is used only for LED dots and the focus ring (43% .074 188). Kinpaku gold (84% .19 80) is used only for highlight chips and review state. Alumni Sans 200–300 sets page titles and the tracked-uppercase wordmark; Albert Sans sets text; JetBrains Mono sets metadata, tabs, ranges and the timer. White 3px buttons have dark hairlines, primary buttons are solid ink, segmented pills sit in recessed tracks with LEDs, keycap cards and terminal-dark instrument panels complete it. The dark theme is the instrument palette (17/24/31% neutral), never blue.
- STORY: The learner opens Today, sees three keycap-clean rows with exact mono ranges and a gold "Next up" chip, checks them off (an LED lights teal), logs an outcome, and sees the review queue and reports in the same quiet grey.
- FIRST VIEWPORT: On desktop, a docs-style sidebar (paper, hairline right edge, tracked uppercase wordmark, text nav with a teal LED on the active item). The header has a thin Alumni Sans date (about 2.75rem) with a mono metadata line and keycap controls. The checklist takes two thirds; a rail of white panels holds the next review (gold), the streak and the recommendation. The next row carries a gold mono "Next up" chip and a solid-ink primary resource button.
- FORM: seed: none (pinned). World: "Follow the https://impeccable.style/ design entirely" (user, this session). First surface: Website-Prompt.md §4, "On desktop, give roughly two thirds of the Today page to the checklist… Use a desktop sidebar with Today, Roadmap, Practice, Reviews and Reports."
- FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
