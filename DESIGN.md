---
name: Practice Desk
description: A quiet, data-dense study desk drawn in impeccable.style's instrument language.
colors:
  paper: "oklch(97.8% 0 0)"
  paper-raised: "oklch(99.5% 0 0)"
  paper-deep: "oklch(95% 0 0)"
  track: "oklch(92% 0 0)"
  rule: "oklch(13% 0 0 / 0.08)"
  rule-strong: "oklch(13% 0 0 / 0.16)"
  edge: "oklch(13% 0 0 / 0.45)"
  ink: "oklch(20% 0 0)"
  text: "oklch(22% 0 0)"
  text-secondary: "oklch(38% 0 0)"
  text-muted: "oklch(46% 0 0)"
  patina: "oklch(70% 0.12 188)"
  patina-deep: "oklch(43% 0.074 188)"
  kinpaku: "oklch(84% 0.19 80.46)"
  kinpaku-rich: "oklch(77% 0.13 82)"
  on-kinpaku: "oklch(14% 0.018 95)"
  danger: "oklch(52% 0.17 27)"
  instrument: "oklch(15% 0 0)"
  instrument-raised: "oklch(24% 0 0)"
  instrument-text: "oklch(93% 0 0)"
  chart-logged: "oklch(58% 0.105 188)"
typography:
  display:
    fontFamily: "PD Display, Alumni Sans, PD Sans, Arial, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 300
    lineHeight: 1.02
    letterSpacing: "0em"
  wordmark:
    fontFamily: "PD Display, Alumni Sans, Arial, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 500
    letterSpacing: "0.16em"
  title:
    fontFamily: "PD Sans, Albert Sans, Avenir Next, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "PD Sans, Avenir Next, Helvetica Neue, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  label:
    fontFamily: "PD Sans, Avenir Next, Helvetica Neue, Arial, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
  mono:
    fontFamily: "PD Mono, JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    letterSpacing: "-0.01em"
rounded:
  xs: "2px"
  sm: "3px"
  md: "8px"
  pill: "999px"
spacing:
  row-gap: "10px"
  panel: "20px"
  section: "24px"
components:
  button:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    height: "30px"
    padding: "0 12px"
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper-raised}"
    rounded: "{rounded.sm}"
    height: "30px"
    padding: "0 12px"
  gold-chip:
    backgroundColor: "{colors.kinpaku}"
    textColor: "{colors.on-kinpaku}"
    typography: "{typography.mono}"
    rounded: "{rounded.xs}"
    padding: "2px 6px"
  tag:
    backgroundColor: "{colors.track}"
    textColor: "{colors.text-secondary}"
    typography: "{typography.mono}"
    rounded: "{rounded.xs}"
  segmented-track:
    backgroundColor: "{colors.track}"
    rounded: "{rounded.pill}"
    padding: "3px"
  segmented-tab-selected:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    typography: "{typography.mono}"
    rounded: "{rounded.pill}"
  task-row:
    backgroundColor: "{colors.paper-raised}"
    rounded: "{rounded.md}"
    padding: "14px 16px"
  instrument-panel:
    backgroundColor: "{colors.instrument}"
    textColor: "{colors.instrument-text}"
    rounded: "{rounded.md}"
    padding: "16px"
  field:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    height: "32px"
---

# Design System: Practice Desk

## Overview

**Creative North Star: "The Lit Instrument"**

Practice Desk follows impeccable.style's own design system, by the user's instruction to follow it entirely. The page is grey paper with near-black ink, drawn like a well-made instrument: recessed tracks, keycap controls, a terminal-black panel, and a few lit indicators. Colour is never decoration. Selection is shown by fill: a selected chip turns solid ink, and a selected tab rises as a white keycap. A kinpaku-gold chip says "look here": today, next up, a review that is due. Everything else is achromatic.

Display lines are set thin and condensed in Alumni Sans, as in the site's headlines. Text is Albert Sans, and labels, tabs, ranges and the timer are JetBrains Mono. The dark theme is the site's instrument palette: neutral charcoal, never navy.

**Key Characteristics:**
- Achromatic paper (oklch 97.8%) with white raised panels and grey recessed tracks.
- Solid-ink primary buttons; white buttons with a dark 1px edge at a 3px radius.
- No dot indicators: selected states are solid fills or raised pills, and status uses an icon with a word.
- Teal marks keyboard focus and timer activity. Gold highlights today, the next task, reviews and the dial pointer.
- Thin Alumni Sans page titles and a tracked uppercase wordmark.
- Mono metadata beneath headings, never above them.

## Colors

A restrained, achromatic palette with two lit accents, each with one job.

### Primary
- **Ink** (oklch 20% 0 0): primary buttons, checked checkboxes, selected cards, completed calendar cells and meter fills.

### Secondary
- **Patina** (oklch 70% 0.12 188): the focus halo and the timer scale. **Patina Deep** (43%) is the focus ring and state text.
- **Kinpaku** (oklch 84% 0.19 80.46): highlight chips (Today, Next up, Retry, Demo mode), the Revisit status and the timer pointer. It is never used as a button. Text on gold is **On Kinpaku** (14%).

### Neutral
- **Paper** (97.8%) is the page. **Paper Raised** (99.5%) is used for rows, panels and fields. **Paper Deep** (95%) is for inset groups such as filter bars and empty states. **Track** (92%) is for recessed pill tracks, meters, inline code and tags.
- **Text** (22%) for body copy, **Text Secondary** (38%) and **Text Muted** (46%).
- **Instrument** (15%) with **Instrument Text** (93%): the timer panel and undo toasts.
- Dark theme: paper 17%, raised 21.5%, deep 14.5%, track 12.5%, ink and text 93% / 91%, rules white at 9%. Patina and kinpaku are unchanged.

### Named Rules
**The No Dots Rule.** Never mark selection or status with a coloured dot. Use a solid fill, a raised pill or an icon with a word. (User preference, 20 Dec 2026.)

**The Gold Means Look Rule.** Kinpaku marks the one thing to look at in a region: today, next up, due. Never two gold chips competing in one row.

**The No Blue Dark Rule.** The dark theme is neutral charcoal from the instrument palette. Do not tint it blue or navy.

## Typography

**Display:** PD Display (Alumni Sans, weight 300) for page titles, dialog titles and the streak figures, with word spacing tightened to -0.14em. At weight 500 with 0.16em tracking and uppercase, it sets the wordmark.
**Text:** PD Sans, which is Albert Sans with digits from Figtree, so every number is tabular.
**Mono:** PD Mono (JetBrains Mono) for metadata lines, tabs, tags, chips, ranges, the timer and the scratchpad.

### Hierarchy
- **Display** (300, 2–2.25rem, 1.02): page titles and the Today date.
- **Title** (600, 15px, -0.01em): task headings; section heads use 13.5–15px at 600.
- **Body** (400, 14px root, 1.5): descriptions and notes; dense text uses 12.5–13px.
- **Label** (600, 0.8125rem): field labels in ink.
- **Mono** (500, 0.6875–0.75rem): metadata, chips, tags and tabs, in sentence case.

## Layout

- Structure follows threeui.com's simplicity: a paper sidebar with Quick find above a list of destinations. The footer holds Settings, the profile with sign-out, then the save status and the theme switch, a 1200px content cap and 32px padding at `lg`.
- Today places the week above a list of task rows. The timer heads the rail, with plain sections split by hairlines below.
- Today uses a flexible checklist and a 278–324px rail. On phones the timer sits between the week and checklist. Reviews and streaks follow the tasks.
- Below 1024px there is a sticky paper/92% blurred header with the wordmark and avatar menu, plus a five-item bottom bar with an LED above the active icon.
- Rhythm: 10px between rows, 20px panel padding, 24px between sections, with more space above a heading than below it.

## Elevation & Depth

The page is flat paper. Depth belongs to controls, as on the site.

**Shadow Vocabulary**
- `cap-lift`: `inset 0 1px 0 oklch(100% 0 0/.9), 0 1px 0 oklch(13% 0 0/.14), 0 2px 3px oklch(13% 0 0/.08)`. Keycaps: unchecked checkboxes, the selected tab and the active nav item.
- `track-recess`: `inset 0 1px 3px oklch(13% 0 0/.16), inset 0 -1px 0 oklch(100% 0 0/.7)`. Pill tracks, meters and streak cells.
- `lift-1`: the next-up row, the review panel and the current week.
- `lift-2`: dialogs, menus and toasts.

**The Flat Paper Rule.** Panels sit on paper with a 1px rule; only controls and the one focal row get shadow.

## Shapes

Controls and inline code use 3px corners, and chips and tags 2px. Rows, panels and insets use 8px. Tracks, tabs, chips and status pills are full pills. Borders are always full 1px rules.

## Components

**Buttons, one meaning each:**
- **Primary:** solid ink, one per region.
- **Secondary:** white with a dark edge (ink at 45%), 30px tall, 3px radius.
- **Tertiary:** text links (underline on hover) for Details, Skip, "All reviews".
- **Toggles:** pills with an LED. **View switchers:** pill tracks.

Hover darkens the edge to ink; press scales to 0.97. Disabled is 45% opacity. Focus is a 2px patina-deep ring offset by 2px.

**Segmented control:** a recessed grey pill track holding mono pills. The selected pill rises white on cap-lift in semibold ink.

**Chips:** outlined pills; pressed chips fill solid ink with white text (gold fill for assisted outcomes).

**Task row (signature):** a bordered row in the daily checklist, containing the keycap checkbox, the heading (with an inline gold "Next up" chip), source lines, a mono metadata line, topic and pattern, the resource action plus a grey mono range chip (`8:55:51 to 9:05:29`), and the requirement line. An LED status pill sits at the right. The next row gets the dark edge and lift-1, and its resource button is solid ink.

**Instrument panel (signature):** the timer, set in terminal black with a knurled ring, mono readout and preset keys. The centre toggles timing. The ring sets a goal before starting and shows progress while timing.

**Status pill:** a pill with an icon and a word: To do (outline, circle), Started (edge, dashed circle), Revisit (gold fill, retry icon), Done (ink fill, check).

**Inputs:** white, with a 1px rule edge that darkens on hover. Focus gives an ink edge plus a 3px teal halo; invalid inputs get a danger edge and an inline message.

## Do's and Don'ts

### Do:
- **Do** keep the page achromatic: paper (oklch 97.8%), ink (20%) and greys.
- **Do** keep teal to the focus ring and the timer, and gold to highlight chips and review states.
- **Do** set page titles in thin Alumni Sans and metadata in JetBrains Mono beneath the heading.
- **Do** use solid ink for the one primary action in a region, bordered buttons for secondary actions and text links for tertiary ones.
- **Do** use 3D for the adjustable focus dial. Keep keyboard and pointer controls usable with the SVG fallback and reduced motion.
- **Do** build the dark theme from the instrument palette (17 / 21.5 / 14.5% neutral).

### Don't:
- **Don't** tint the dark theme blue or navy.
- **Don't** fill large areas with teal or gold; no coloured washes behind panels.
- **Don't** put a label row or kicker above a heading.
- **Don't** introduce new button styles; gold is a highlight, never a button.
- **Don't** use coloured dots to show selection or status.
- **Don't** use gradients, glows beyond the LED halo, or soft-shadowed card grids.
- **Don't** use Unicode glyphs or emoji as icons; use the lucide line set at stroke 1.75.
