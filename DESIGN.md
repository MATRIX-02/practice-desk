---
name: Practice Desk
description: The key art of an anime game laid over a study plan. A painting opens each page; the work is done on plain ground below it.
colors:
  night-paper: "#08081a"
  night-raised: "#101230"
  night-ink: "#f6f5ff"
  night-ink-2: "#cbceec"
  night-primary: "#55d4ff"
  day-paper: "#2448cf"
  day-raised: "#1d3bb2"
  day-ink: "#ffffff"
  day-ink-2: "#e2e9ff"
  day-primary: "#8beaff"
  amber: "#ffc857"
  danger: "#ff9aa6"
typography:
  display:
    fontFamily: "Bloom Wide, Bloom Sans, system-ui, sans-serif"
    fontWeight: 800
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Bloom Sans, Avenir Next, Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
  mono:
    fontFamily: "PD Mono, ui-monospace, Menlo, monospace"
rounded:
  sm: "10px"
  control: "12px"
  surface: "16px"
---

# Design System: Practice Desk

## Overview

**Creative North Star: "The poster is the page"**

The plan is a tower. A week is a floor, a task is a gate, a project milestone is a boss. Every page opens like the key visual of an anime game: ink lines, flat shadow, a violet and pink sky, one cyan light. The painting is alive, melts into plain indigo ground, and the work sits there, easy to read. The interface around it is modern and quiet: broad heavy titles, solid shapes, no ornament.

Rejected, and anti-references: anything built or lit in 3D, including cel-shaded models; a small character standing beside generic panels; corner brackets, double outlines, light streaks and blade-shaped buttons (they looked old); medieval lettering; soft or enlarged pictures of the hunter; full-page paintings under the text; painted bands and lotus flowers.

## Colors

- **Cyan** is the interface light: the main action, the open page, a cleared gate. It is always a solid fill. Violet joins it only in the XP bar and the rank mark.
- **Fire** belongs to the learner. Only the streak burns (`[data-aura]`).
- **Gates** have one colour for each kind of work: red for practice, blue for lessons, violet for builds. The kind is always written too.
- **Amber** says "look here": due, Revisit.
- **Night** is indigo ink. **Day** is clear azure with white text. Neither is ever a pale white page.

### Named Rules
**The Real Numbers Rule.** Every XP, stat, rank and streak is worked out from saved history. If there is nothing to count, say so.

**The Drawn Rule.** Pictures are inked illustration: line art, flat colour, hard shadow, glow only from magic. No 3D render, no photograph, no smooth airbrush.

**The One Painting Rule.** A page has one large painting, at its top. Below it, pictures appear only inside the thing they stand for: a gate in its quest, a boss in its card.

**The No Dots Rule.** Never mark selection or status with a coloured dot. Use a fill, an underline or an icon with a word.

## Typography

**Bloom Wide** (Mona Sans at its broadest, extra bold) sets titles, task names and big numbers. **Bloom Sans**, the same family at normal width, sets everything else. JetBrains Mono is for code only. Changing numbers in running text are tabular.

## Layout

- **The menu** is a rail down the left edge on wide screens, on the painting itself, with a lit tile that slides to the open page. Phones have a bar above and a floating dock below.
- **Quests** is a lobby. The hunter's painting fills the first screen; the day and its gates stand on its dark side, the level card at the hunter's feet. Stats, streak and reviews follow on plain ground.
- **Other pages** open with their own painting, title at the lower left, then the work.
- **The Tower** starts at the floor the learner is on. Floors below fold away.
- On phones the painting is a banner, the day's title lies over its foot, and the gates follow. Five links sit in the dock.
- Setup asks one question per step.
- The code workspace has no painting, so the editor gets the space.
- The next gate and its main action are visible at 1366 × 768.

## Components

- **Scene** (`src/art/Scene.tsx`): the painting at the top of a page. A task's own page shows its gate instead.
- **Living picture** (`src/art/LivingPicture.tsx`, `living.ts`): a painting that moves. One fragment shader reads the painting and a small map and moves only what the artist would have: fire in an eye, hair, cloth, sky, fire. It draws at most about 60 frames a second and stops when it is out of view. The still painting lies underneath.
- **Hunter** (`src/hunter/Hunter.tsx`): one living painting for each outfit, with the streak's fire behind it. One eye is wholly ablaze: an inked flame in three flat tones fills it and is swept back past the temple, over a hard shadow on that side of the face. The other is a clear, lit iris. The iris follows the mouse behind its lids. The head, the shadow, the flame and the picture do not follow it. Without a mouse the hunter looks ahead. When something is finished both eyes erupt and the hunter smiles for about three seconds. No banner.
- **Embers** (`src/art/Embers.tsx`): sparks in the colour of the streak's fire.
- **Quest** (`.quest`): the next gate is the feature, its painting filling a wide card with the one main action. The others stand two to a row beneath it, and an opened one takes the full width.
- **Panel** (`.panel`) and **window** (`.win`): one step lighter than the ground, 16px corners, no outline. A window floats over a painting, so it has a shadow.
- **Main action** (`.btn-primary`): a solid cyan block, 12px corners. A sheen crosses it under the pointer.
- **Fire tiers** (`src/domain/power.ts`): Spark 1 day, Flame 3, Gold 7, Blue 14, Storm 30. The number is always written beside the fire.
- **Ranks, stats and weapons** (`src/domain/game.ts`).

## Motion

- The paintings move by themselves, slowly, and the pause button stops them. Everything else answers something the learner did.
- Between pages the painting changes with a slow push in and the words follow (View Transitions). The menu stays put.
- Clearing a gate: the seal is struck, light crosses the card, the XP counts up, both the hunter's eyes erupt and they smile.
- Interface moves take 150 to 480 ms and ease out.
- Reduced motion shows the finished picture and stops.

## Do's and Don'ts

### Do:
- **Do** let the next gate be the strongest thing on Quests.
- **Do** say what a game word means where it first appears (Rematches are reviews).
- **Do** keep text on ink. Where it crosses a painting, darken the painting under it with `--shade`.
- **Do** make pictures of the hunter at least as large as they are shown on a 2560 px screen.

### Don't:
- **Don't** draw power as a soft beam or lens flare from the pupil. It is flame, with hard edges.
- **Don't** lay a banner over the picture when a task is finished; the hunter's face answers.
- **Don't** add a timer.
- **Don't** use coloured dots, emoji or Unicode glyphs as icons; use lucide.
- **Don't** use JetBrains Mono for anything but code, file names and keys.
- **Don't** use art, names or likenesses from any published anime. The hunter is original: black hair with one white streak.
