---
version: 1
slug: "design-week-html"
primary_target: "design/week.html"
related_targets: []
---

# Week view (reference surface)

Mode: Operate. Desktop weekly planning plus phone "what now, what next" glances. Dark theme pinned by the owner.

Task: see the week, place and pin blocks, press Plan week, review the preview (new blocks, removed blocks, didn't-fit), accept. On phone: current block, next blocks, today's load.

States to cover: normal week, preview after Plan week (ghosts added, struck ghosts removed), didn't-fit list, empty week, Proton feed stale, phone now/next.

## Direction contract

THESIS: Each day is a tide. Its moon fills as the day fills, so load reads before blocks do. Refuses the category default of a grey grid with pastel chips and one blue accent.

OWN-WORLD: Night-navy chart ground (#0D1B2A family), almanac cream text, kinds in teal (body), lilac (mind), amber (care); Work containers as dotted chart fields, Proton busy as hatched soundings. Figtree, tabular figures, strict step scale, rank by weight and case before size. Moon-phase glyphs and one tide curve are the only drawn ornament.

STORY: The owner sees how full each day is, scans blocks by kind colour, presses Plan week, sees exactly what will change (added, cancelled, didn't fit), and accepts with confidence.

FIRST VIEWPORT: Left rail nav (Week, Rules, Block types, Goals, Settings). Header: week range, prev/today/next, primary Plan week (teal). Seven day columns, each headed by moon glyph plus planned/awake hours. Right panel: Didn't fit, then today's tide curve with a now marker. Now-line in amber across today.

FORM: Moon & Tide Almanac, candidate 6 of my ordered list, seed:3e77d48eccd526b9. Raises kept: cancelled blocks shown struck not removed; block jumps to its placing rule; strict type step scale; rank by weight and case.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
