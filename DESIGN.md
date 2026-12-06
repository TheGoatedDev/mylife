---
name: MyLife²
description: A rule-driven week planner drawn as a night almanac; each day's load reads as a moon before its blocks do.
colors:
  night-950: "#071019"
  night-900: "#091521"
  night-850: "#0D1B2A"
  night-800: "#122335"
  night-700: "#1B2D40"
  night-600: "#24384D"
  night-500: "#3A5068"
  cream-100: "#F3EEE1"
  cream-200: "#E8E1CF"
  cream-400: "#B9C3CC"
  cream-500: "#8FA3B5"
  cream-600: "#8296AA"
  tide: "#3FB8AF"
  tide-ink: "#062421"
  tide-soft: "rgba(63,184,175,.16)"
  lilac: "#A9A3E0"
  lilac-ink: "#17143A"
  amber: "#F2A541"
  amber-ink: "#2E1A02"
  amber-soft: "rgba(242,165,65,.14)"
  danger: "#F07A6E"
typography:
  headline:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  title:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.4
    fontFeature: "tnum"
  title-sm:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
    fontFeature: "tnum"
  body:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "tnum"
  body-sm:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "tnum"
  label:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0.08em"
    fontFeature: "tnum"
  block:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.25
    fontFeature: "tnum"
rounded:
  r-1: "4px"
  r-2: "6px"
  r-3: "10px"
spacing:
  s-1: "4px"
  s-2: "8px"
  s-3: "12px"
  s-4: "16px"
  s-5: "24px"
  s-6: "32px"
  hour: "44px"
components:
  button-primary:
    backgroundColor: "{colors.tide}"
    textColor: "{colors.tide-ink}"
    rounded: "{rounded.r-2}"
    padding: "0 14px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "#56C7BF"
  button-secondary:
    backgroundColor: "{colors.night-800}"
    textColor: "{colors.cream-100}"
    rounded: "{rounded.r-2}"
    padding: "0 14px"
    height: "36px"
  button-secondary-hover:
    backgroundColor: "{colors.night-700}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.cream-500}"
    rounded: "{rounded.r-2}"
    padding: "0 14px"
    height: "36px"
  button-icon:
    backgroundColor: "{colors.night-800}"
    textColor: "{colors.cream-100}"
    rounded: "{rounded.r-2}"
    size: "36px"
  nav-item:
    textColor: "{colors.cream-500}"
    rounded: "{rounded.r-2}"
    padding: "9px 12px"
  nav-item-active:
    backgroundColor: "{colors.night-800}"
    textColor: "{colors.cream-100}"
  block-body:
    backgroundColor: "{colors.tide}"
    textColor: "{colors.tide-ink}"
    typography: "{typography.block}"
    rounded: "{rounded.r-1}"
    padding: "3px 6px"
  block-mind:
    backgroundColor: "{colors.lilac}"
    textColor: "{colors.lilac-ink}"
    typography: "{typography.block}"
    rounded: "{rounded.r-1}"
    padding: "3px 6px"
  block-care:
    backgroundColor: "{colors.amber}"
    textColor: "{colors.amber-ink}"
    typography: "{typography.block}"
    rounded: "{rounded.r-1}"
    padding: "3px 6px"
  block-work:
    backgroundColor: "{colors.night-800}"
    textColor: "{colors.cream-500}"
    typography: "{typography.block}"
    rounded: "{rounded.r-1}"
    padding: "3px 6px"
  block-busy:
    backgroundColor: "{colors.night-600}"
    textColor: "{colors.cream-400}"
    typography: "{typography.block}"
    rounded: "{rounded.r-1}"
    padding: "3px 6px"
  block-added:
    backgroundColor: "{colors.tide-soft}"
    textColor: "{colors.cream-100}"
    rounded: "{rounded.r-1}"
  preview-bar:
    backgroundColor: "{colors.tide-soft}"
    textColor: "{colors.cream-100}"
    rounded: "{rounded.r-3}"
    padding: "10px 16px"
  unfit-item:
    backgroundColor: "{colors.amber-soft}"
    textColor: "{colors.cream-100}"
    rounded: "{rounded.r-2}"
    padding: "10px 12px"
  rule-popover:
    backgroundColor: "{colors.night-800}"
    textColor: "{colors.cream-200}"
    rounded: "{rounded.r-3}"
    padding: "16px"
    width: "260px"
  now-card:
    backgroundColor: "{colors.tide}"
    textColor: "{colors.tide-ink}"
    rounded: "{rounded.r-3}"
    padding: "16px"
  tab-bar:
    backgroundColor: "{colors.night-900}"
    textColor: "{colors.cream-500}"
    padding: "8px"
---

# Design System: MyLife²

## Overview

**Creative North Star: "The Moon & Tide Almanac"**

MyLife² is drawn as a night chart: a deep navy ground, cream almanac ink, and three kind colours that sit on the ground like lit markings. Each day is read as a tide. A moon glyph at the head of every day column fills with the share of awake time that is planned, so the week's load is legible before a single block is read. The today panel repeats the idea as one smoothed tide curve of the day's load.

The surface is dense and calm. Hour rows are 44px, blocks carry 11px labels, and nothing is decorated beyond the moons and the tide curve. Fixed time is drawn as chart texture rather than colour: the Work container is a dotted chart field, Proton busy time is hatched like soundings, and cancelled blocks in a preview take the same hatch. Rank comes from weight, case and colour before size; the type scale has six steps and stops at 26px.

Dark is a brand commitment from the owner, not a mode. There is no light theme to keep in step.

**Key Characteristics:**
- Night-navy ground with tonal layering, not shadows.
- Three kind colours (teal body, lilac mind, amber care) on solid fills with dark ink.
- Fixed time as texture: dotted Work fields, hatched busy and cancelled.
- Moon glyphs and one tide curve as the only drawn ornament.
- Figtree with tabular figures everywhere; a strict six-step size scale.
- Teal is the action colour; amber marks now and anything needing attention.

## Colors

A cold night ground lit by warm cream ink and three saturated kind colours that each carry their own dark ink.

### Primary
- **Tide Teal** (tide): Body kind (Walking pad, Workout, Bike, Stretch), the primary button (Plan week, Accept plan, Plan), the current nav icon and phone tab, today's day-head, preview deltas that add time, the tide curve stroke, and the phone now card. Always carries Tide Ink text when used as a fill.
- **Tide Ink** (tide-ink): Text and the progress fill on teal surfaces.
- **Tide Wash** (tide-soft): The preview bar ground, the fill under the tide curve, and the ground of added ghost blocks.

### Secondary
- **Almanac Lilac** (lilac) with **Lilac Ink** (lilac-ink): Mind kind (Project work). Used only as a block fill and kind dot.

### Tertiary
- **Lamp Amber** (amber) with **Amber Ink** (amber-ink): Care kind (Lunch, Shower) as a fill; as a line or mark it means now and attention: the now-line and its dot, the now tick on the tide curve, the Didn't fit count and warning icons, negative preview deltas, and the stale-feed dot.
- **Amber Wash** (amber-soft): Ground of each Didn't fit item.
- **Danger** (danger): Defined for destructive and error states; unused on the reference surface.

### Neutral
- **Chart Navy** (night-850): Page ground (`--bg`); also the nav hover ground and the feed card ground.
- **Deep Navy** (night-900): Rail, side panel and phone tab bar (`--surface`).
- **Raised Navy** (night-800): Buttons, active nav item, popover, Work container ground (`--raised`).
- **Rule Navy** (night-700): Hairlines, hour lines, Work dots, button hover (`--line`).
- **Strong Rule Navy** (night-600): Button borders, Work and popover outlines, the dark half of every moon, hatch strokes, scrollbar thumb (`--line-strong`).
- **Slate** (night-500): Button border on hover.
- **Night Floor** (night-950): Darkest step of the ramp; reserved.
- **Almanac Cream** (cream-200): Body text and the lit part of every moon (`--text`).
- **Bright Cream** (cream-100): Headings, emphasised text, and the focus ring (`--text-strong`, `--focus`).
- **Mist** (cream-400): Day-head names, secondary copy in panels and legends, text on hatched busy and cancelled blocks.
- **Muted Slate Blue** (cream-500): Muted text, nav items, section labels, Work block text (`--text-muted`).
- **Faint Slate Blue** (cream-600): Hour gutter, axis labels, empty-day note (`--text-faint`); still 5.7:1 on the ground.

### Named Rules
**The Ink-On-Kind Rule.** Every kind fill carries its own dark ink (tide-ink, lilac-ink, amber-ink), never cream. Each pair clears 6.7:1.

**The Two-Meanings-Of-Amber Rule.** Amber as a fill is the care kind; amber as a line, dot, count or icon is now or attention. Never use amber for a call to action.

**The Teal-Acts Rule.** The only filled button colour is teal. Secondary actions sit on Raised Navy; dismissals are ghost.

## Typography

**Display Font:** none; the system tops out at headline.
**Body Font:** Figtree (self-hosted variable woff2, weights 400 to 700), with system-ui, sans-serif fallback.

**Character:** One humanist sans with tabular figures throughout, so times, hour counts and deltas align column to column. Hierarchy is carried by weight (400/500/600/700), uppercase tracking and cream brightness before size.

### Hierarchy
- **Headline** (600, 26px, -0.01em): Week range in the header. At 700 / line-height 1.1 it is the current block name on the phone now card.
- **Title** (600, 20px): Phone header date; the brand wordmark uses it at 700.
- **Title Small** (600, 16px): Popover heading. At 400 in Muted Slate Blue it is the week number beside the headline.
- **Body** (400, 14px, 1.4): Default text, buttons (at 600), nav items (at 500), popover values, Up next rows.
- **Body Small** (400, 12px): Panel secondary copy, legends, feed status, Up next times, phone sub-heading.
- **Label** (700, 12px, 0.08em, uppercase): Side-panel and phone section headings (Didn't fit, Up next, Next, Load). The popover's term labels use the same treatment at 11px.
- **Block** (600 name / 400 time, 11px, 1.25): Block labels, day-head sub-lines (planned / awake hours, deltas), hour gutter, tide axis, phone tab labels.

### Named Rules
**The Six-Step Rule.** Sizes come only from the scale: 11, 12, 14, 16, 20, 26px. A new level is made with weight, case or colour first.

**The Tabular Rule.** `font-variant-numeric: tabular-nums` is set on body and never turned off; every time and duration in the product is a column.

## Layout

Desktop is a three-column app grid: a 208px left rail, a fluid main column, and a 280px right panel, full viewport height. Main has 24px side padding. The header is a single wrapping row: headline pushed left, then previous, Today, next and Plan week, all 36px tall with 8px gaps.

The week is an eight-column grid: a 44px hour gutter plus seven equal day columns with 6px gaps. Day heads are 52px tall: a 30px moon, the day name, and a sub-line of planned / awake hours. Time runs vertically from 07:00 to 22:00 at 44px per hour (`--hour`); hour lines are 1px Rule Navy hairlines drawn as a repeating gradient. Blocks are absolutely placed by start and duration, with a 2px gap at the bottom of each.

The right panel stacks three sections 32px apart: Didn't fit, today's load (tide curve with a four-tick axis and a one-line total), and Up next (time, kind dot, name, hairline separators).

Spacing follows a 4px base: 4, 8, 12, 16, 24, 32px. Small internal gaps of 2px, 6px and 10px recur inside rows and icon-label pairs.

At 760px and below the desktop app is replaced by a phone Today view: a single column with 24px top padding and 16px sides, sections 24px apart, a header with a 32px moon, date and a Plan button, the now card, Next, and Load. A fixed bottom tab bar respects the safe-area inset; the view reserves 96px of bottom padding for it.

## Elevation & Depth

The system is flat and tonal. Depth comes from four navy steps: Deep Navy rails and panels, Chart Navy ground, Raised Navy controls, and Rule Navy hairlines. Borders on the rail and panel are 1px Rule Navy. There is exactly one cast shadow, on the floating placing-rule popover.

### Shadow Vocabulary
- **Popover lift** (`box-shadow: 0 12px 32px rgba(3,8,14,.55)`): Only the placing-rule popover, the one surface that floats over the week.
- **Stack knockout** (`box-shadow: -3px 0 0 var(--bg)`): Not elevation. A ground-coloured 3px edge that cuts a stacked block away from the block beneath it.
- **Inset outline** (`box-shadow: inset 0 0 0 1px var(--line-strong)`): Edges the Work container field.

### Named Rules
**The Tonal Stack Rule.** Surfaces separate by navy step and hairline. Cast shadows are only for content that floats above the week.

## Shapes

Small, quiet radii: 4px on blocks and the focus ring, 6px on buttons, nav items, list items and the feed card, 10px on the larger panels (preview bar, popover, phone now card). Dots are circles: 7px status dots, 8px now-line head, 10px kind dots. Legend swatches are 14x10 at 2px. The moon is the system's signature form: a cream waxing crescent or gibbous drawn over a Strong Rule Navy disc, lit fraction equal to planned / awake time. Icons are 16px line drawings, 1.75 stroke, round caps and joins, in currentColor.

Texture carries meaning and is limited to three patterns: an 8px dot grid (Work container), a 135deg 3px/4px hatch in night-600/night-700 (Proton busy), and a 135deg 2px/4px hatch in night-600/night-800 (cancelled in preview).

## Components

### Buttons
Compact, steady controls on the navy ground.
- **Shape:** 6px radius, 36px tall, 14px side padding, 1px border, 600 weight, 6px icon gap.
- **Primary:** Tide Teal fill and border with Tide Ink text; hover brightens to #56C7BF.
- **Secondary:** Raised Navy with a Strong Rule Navy border and Bright Cream text; hover moves to Rule Navy with a Slate border.
- **Icon:** Secondary at 36x36 with a centred 16px icon and an aria-label.
- **Ghost:** No fill or border, Muted Slate Blue text; hover gives Raised Navy and Bright Cream.
- **Disabled:** 45% opacity, not-allowed cursor.
- **Focus:** 2px Bright Cream outline at 2px offset, 4px radius (global).
- **Motion:** background and border-colour transition over 200ms on the ease-out curve.

### Navigation
- **Rail:** Brand row (22px moon plus wordmark), then nav items: 16px icon, 10px gap, 9px x 12px padding, Muted Slate Blue at 500. Hover: Bright Cream on Chart Navy. Current page: Raised Navy fill, Bright Cream at 600, teal icon.
- **Feed card:** Pinned to the rail bottom on Chart Navy: a 7px status dot (teal when fresh, amber when stale), a bold source name and a one-line status.
- **Phone tabs:** Fixed bottom bar on Deep Navy with a hairline top border; four equal tabs, icon over an 11px label in Muted Slate Blue; current tab is teal.

### Day head
Moon (30px) beside the day name in Mist at 600 and an 11px sub-line of planned / awake hours ("10:15 / 16 h"). Today's name turns teal. The moon has a role=img label giving the percent of awake time planned. In preview the moon swaps to the previewed fill and a delta line appears under the hours: teal "+1:15" when time is added, amber "−0:15" when removed. Days with no change keep an empty line so baselines stay aligned.

### Blocks
- **By kind:** Body teal, Mind lilac, Care amber, each a solid fill with its ink, 4px radius, 3px x 6px padding, name at 600 over time at 400 (85% opacity). Kind blocks are buttons that open the placing-rule popover.
- **Work container:** Raised Navy with a night-700 8px dot grid and a Strong Rule Navy inset edge; Muted Slate Blue text. Not interactive.
- **Proton busy:** Night-600/night-700 hatch with Mist text. Not interactive.
- **Short-block layouts:** under 30 minutes the block is a bare bar with no text; 30 to 45 minutes is one line, name then start time; 1 hour shows name over start–end; 90 minutes and longer lets name and time wrap.
- **Stacked:** A block allowed to overlap (Walking pad inside Work, Bike on Project work) starts at 44% of the column, uses 2px x 4px padding and tighter 1.15 leading, shows only its start time, and is cut from the block beneath by the stack knockout. The block underneath keeps its text in the left 44%.
- **Pinned:** A 10px pin icon after the name.
- **Added (preview ghost):** Tide Wash ground, a 1.5px dashed teal outline inset into the block, Bright Cream text; enters with a 4px rise and fade over 500ms.
- **Cancelled (preview):** The cancel hatch with Mist text and the name struck through.
- **Hover:** brightness 1.08, 200ms.

### Now-line
A 2px amber rule across today's column, overhanging 3px each side, with an 8px amber dot at its left end, above all blocks.

### Preview bar
Appears under the header only in preview: Tide Wash ground, 10px radius, a one-sentence summary that leads with a bold "Preview." and ends "Nothing is saved yet.", a legend of the added and cancelled swatches in 12px Mist, a ghost Discard and a primary Accept plan. It is a role=status region.

### Didn't fit
A label heading with an amber count at the right. Each item is an Amber Wash card (6px radius) with an amber warning icon spanning two rows, the block name in Bright Cream at 600, and a 12px Mist reason that names the constraint that blocked it.

### Placing-rule popover
A native popover, 260px wide, Raised Navy with a Strong Rule Navy border, 10px radius, 16px padding and the popover lift. Heading at 16px/600, a 12px muted when-line, then a term list: 11px uppercase tracked labels over 14px Bright Cream values ("Placed by", "Rule"), and a teal "Open in Rules" link that receives focus on open. Placed beside the block and clamped to the viewport.

### Tide curve
An 84px-tall smoothed load curve for one day: 2px teal stroke over a Tide Wash fill, a 1.5px amber now tick, and an axis of four 11px faint hour labels. One stacked layer reads as double height. It has a role=img label with the planned total.

### Now card (phone)
Tide Teal card, 10px radius, 16px padding: the current block name at 26px/700, a row with time range and remaining minutes on the left and its container on the right, and a 4px progress bar in Tide Ink on a 25% ink track. A role=status region.

## Do's and Don'ts

### Do:
- **Do** read load from the moon first: every day head and the phone header carry a moon whose lit fraction is planned / awake time.
- **Do** put text on kind fills in that kind's ink (tide-ink, lilac-ink, amber-ink).
- **Do** draw fixed time as texture: dotted Work fields, hatched busy, hatched-and-struck cancelled.
- **Do** keep every size on the 11 / 12 / 14 / 16 / 20 / 26px scale and every number tabular.
- **Do** use the 2px Bright Cream focus outline at 2px offset on every interactive element.
- **Do** honour `prefers-reduced-motion: reduce` by switching off all animation and transition.
- **Do** keep muted and faint text at or above 4.5:1 on its ground; the faintest token (cream-600) measures 5.7:1 on Chart Navy.

### Don't:
- **Don't** add a light theme or light surfaces; dark is the owner's brand commitment.
- **Don't** use amber for an action; amber is the care kind and the attention signal.
- **Don't** fill a button with any colour but teal.
- **Don't** add drawn ornament beyond the moon glyphs and the tide curve. The dot grid and hatches are allowed because each marks a kind of time, never as decoration.
- **Don't** give in-flow surfaces a blurred cast shadow; only floating content gets the popover lift. The stack knockout and Work inset edge are separators, not elevation.
- **Don't** put cream text on a kind fill.
