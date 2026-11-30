# Fitness Wrapped — guide for Claude Code

Next.js app that turns Garmin Connect CSV exports into a Spotify-Wrapped-style year recap. Fully client-side: CSVs are parsed in the browser with Papa Parse, there is no backend, no accounts, no database. Live at garmin-wrapped.vercel.app; Vercel deploys on push to `main`.

## Commands

- `npm run dev` — dev server at http://localhost:3000
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint 9 flat config, zero warnings allowed (`--max-warnings=0`)
- `npm run build` — lint, then production build
- `npm run validate` — runs `scripts/validate.ts` (jiti) against `samples/`; prints "skip" and exits 0 if the samples are missing

A change is not done until type-check is clean, lint shows zero warnings, the build passes, and `validate` passes.

Windows note: if the checkout path contains `&` (e.g. `Health & Fitness`), npm scripts and postinstall hooks break in cmd.exe. Call the binaries with node instead: `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/eslint/bin/eslint.js . --max-warnings=0`, `node node_modules/next/dist/bin/next build` (or `dev`), `node node_modules/jiti/lib/jiti-cli.mjs scripts/validate.ts`.

## Stack

Next.js 16 (App Router), React 19, TypeScript 5.6, Tailwind 4, Papa Parse, html-to-image, lucide-react, Vercel Analytics + Speed Insights. Font: Archivo (next/font, `wdth` axis), its CSS variable set on `<html>`.

## Hard constraints (the build fails otherwise)

- Imports are relative (`../lib/...`, `../components/...`). There is no `@/` path alias.
- tsconfig has `strict`, `noUncheckedIndexedAccess`, and `useUnknownInCatchVariables` on. Indexed access returns `T | undefined`; handle it rather than asserting it away.
- No `any`. No unused imports or variables — lint fails on warnings, so remove an import in the same edit that removes its last use.
- `@typescript-eslint/no-unnecessary-condition` is intentionally off. Leave it off.
- Automatic JSX runtime: component files do not `import React`.
- `app/page.tsx` is a `'use client'` component. Anything touching `window`, `document`, or `localStorage` goes in `useEffect`, never in render or in initial state (SSR hydration).

## Layout

```
app/page.tsx            dashboard UI + controls; derives focus-year data with useMemo
app/globals.css         design tokens (@theme), .display, .press, roll + stage keyframes
components/
  MonthlyBars.tsx       HTML monthly bar chart, stacked by sport, fixed height, bars scale on transform
  YearStrip.tsx         365-tick "every day of the year" strip, ticks by sport, best streak underlined
  sports.ts             sport key → label and Tailwind colour classes
  RollingNumber.tsx     per-digit number roll on value change (year/unit switch)
  StoryMode.tsx         full-screen story overlay: palettes, motifs, scene rendering, image export
scripts/validate.ts     numbers check against samples/ (see Validation)
lib/                    pure logic only — no React
  types.ts              shared types
  constants.ts          shared constants (Earth circumference, marathon, Everest, …)
  parse.ts              CSV + number/date/time parsing
  activity-columns.ts   header aliases (EN/FR/DE/ES/NL), index map, canonicalizeActivityType, unit hints
  normalize.ts          distance/elevation unit normalization
  metrics.ts            computeMetrics for a set of activity rows
  wellness.ts           sleep + steps mapping and metrics
  compare.ts            partitionByYear, yearsPresent, compareYears
  trends.ts             computeTrends: monthly points, daily seconds + main sport + best streak, pace halves, longest-run growth
  detect.ts             detectCsvKind: activities / sleep / steps / unknown
  format.ts             duration, pace, distance formatting
  copy.ts               stable, seeded flavor text
```

New logic belongs in `lib/` as pure functions; `page.tsx` wires it to the UI.

## Data rules

- Activity columns are found by header name via `lib/activity-columns.ts`, falling back to fixed Garmin column indices.
- Activity types are canonicalized with `canonicalizeActivityType` (Running, Cycling, Swimming, Walking, Hiking, Strength Training, …). Compare canonical types with `===`.
- Internal units: distance in miles, elevation and ascent in feet. Convert only for display. Exception: swim distance stays in raw meters.
- "Other" = anything that isn't Running, Cycling, or Swimming. Intentional: it catches rowing, hiking, walking, disc golf.
- Steps and Sleep exports are one-year weekly summaries. They are not split by focus year.
- Days are local calendar days (getFullYear/getMonth/getDate), never `toISOString()`: UTC shifts evening sessions to the next day and invents streaks.
- Units default from the browser locale on mount (en-US gets imperial), then the user can switch.

## Year logic

- `page.tsx` keeps the raw `activityRows`; focus-year `Metrics`, `comparison`, and `trends` are derived with `useMemo`.
- `pickDefaultFocusYear`: the latest year present, unless that is the in-progress current calendar year (before December) and an earlier year exists — then the latest complete year.
- `compareYears` compares the focus year with the nearest earlier year that has data; it returns `null` with fewer than two years.
- The year toggle only renders with two or more years. The chart's sport toggle only offers sports with data in the focus year and falls back to "All".

## Design system — "spend boldness in one place"

Direction (Nov 2026): the year reads like a race result. One finish number, a timing strip, splits by month, a printed receipt. Style: Swiss grid on deep navy, with colour carried by the data: each sport keeps one colour everywhere.

- **Dashboard** is the analytical surface. Navy ramp in OKLCH (H 262) as Tailwind tokens: `page`, `card`, `raised`, `ink`, `ink-2`, `ink-3`, `line` (white at 10%). Sport colours are peers at about L 0.78, C 0.14: `run` (coral, H 32), `bike` (gold, H 85), `swim` (sky, H 232), `other` (mint, H 158). `components/sports.ts` maps a sport to its classes; use it, not new colours. They appear in the hero split bar, the day strip, the stacked monthly bars, the selected sport toggle, and the dots in the table and Big days. The primary button and selected toggles are `ink` on navy. Status hues: `good` (H 158), `bad` (H 25). No gradients, glows, icon tiles or uppercase eyebrows on the dashboard.
- Type: Archivo. Interface text 400–600, sentence case. `.display` (68% width, weight 800) only for the hero number, the empty-state headline and story headlines. Numbers are tabular everywhere.
- One number format (`toLocaleString`), one duration format (`formatSecondsHuman`, e.g. `97h 12m`; year totals `436 h`).
- One primary button per view: "Choose CSV" on Activities before data, "Play your year" after.
- **Story mode** is the bold surface: one single-hue field per scene, all from one OKLCH recipe (`field(h)` in StoryMode.tsx, same L/C stops, only the hue moves): ember, gold, moss, tide, dusk, rose, plus `night` (navy + gold) for the receipt. A giant lucide motif behind the type (centered on mobile, corner-bleed from `sm`), left-aligned `.display` headline with `clamp()` sizing. `page.tsx` supplies `StoryScene` data; `StoryMode.tsx` owns the look. No sparkle icons.
- Motion: `--ease-out` for enter/exit, `--ease-in-out` for on-screen resizes. Press is `.press` (scale 0.97, 150 ms). Chart bars resize on `transform`, 300 ms. Numbers roll only the changed digits. Story scenes stagger eyebrow, headline, caption 80 ms apart over 500 ms. Keyboard scene jumps are instant; rail clicks scroll smoothly unless reduced motion is on. Everything has a `prefers-reduced-motion` path.
- The two surfaces are separate design systems. Don't merge them or carry story-mode art into the dashboard grid.
- The `StoryMode` overlay renders outside the `pageRef` div so "Save image" never captures it. Keep it there. Elements with `data-no-capture="true"` (controls, recap picker, files) are left out of the page image.

## Features that must keep working

- **Recap card:** up to 9 of 14 stats, chosen under "Your recap card", "Choose stats". Saved to `localStorage` under `fw_recap_stat_ids_v1`; the write is gated on a `recapHydrated` flag. Bump the key version if catalog ids change.
- **Wrong-slot detection:** each upload handler calls `detectCsvKind` and shows a pointed message when a file is in the wrong slot. `unknown` falls through to normal parsing — never block on it.
- **First-run onboarding:** with no Activities loaded, the main area is the headline plus the three file slots, each with its export steps. Wrong-slot and parse errors show inside the slot that failed. Once data is loaded the same slots move to "Your files" at the bottom.
- **Story mode a11y:** `role="dialog"`, `aria-modal`, focus moves in on open, Arrow / PageUp / PageDown / Home / End navigate scenes, Escape closes, `prefers-reduced-motion` respected.
- **Scene image export:** "Save image" captures the active scene at 2× as `FitnessWrapped_{year}_{sceneKey}.png`.

## Validation against real data

There is no test suite. Real Garmin exports live in `samples/` (gitignored — personal data). After any change to `lib/` logic, check the numbers against the samples, not just the types.

Expected values from the combined 2024–2025 Activities export (883 rows: 398 in 2024, 485 in 2025), imperial. `npm run validate` asserts all of these, in any timezone:

| Stat | 2024 | 2025 |
|---|---|---|
| Total distance | 1,434 mi | 1,764 mi |
| Sessions | 398 | 485 |
| Total time | 260h | 436h |
| Avg run pace | 11:30/mi | 10:55/mi |
| Calories | 161,239 | 239,214 |
| Running | 394.1 mi | 534.3 mi |
| Cycling | 900.5 mi | 815.7 mi |
| Swimming | — | 7,015 m |
| Other (chart total) | 139 mi | 410 mi |
| Highest point | 6,123 ft | 9,591 ft |
| Best streak | 24 days | 16 days |

The 2025 streak read 28 before Nov 2026 because computeMetrics keyed days by UTC; in Denver, evening sessions bridged gaps. The true local streak is 16 (Oct 4–19). Sport toggle: 2024 offers All/Run/Bike/Other; 2025 offers All/Run/Bike/Swim/Other. `detectCsvKind` should return activities, sleep, and steps for the three export types (2025 and 2026YTD files). Garmin's "Indoor Cross Country Skiing" is a SkiErg, in metres: before Nov 2026 it was read as miles and added about 1,250 mi to Nov 2026. Sleep25: 52 weeks, 78.5 average. Steps25: 3,763,877 total.

## Working agreements

- Deliver complete, working changes; keep explanations short.
- Validate against the real CSVs before calling something done.
- Prefer small, focused diffs. For large removals, cut in one pass, then confirm nothing is orphaned (imports, helpers, stray braces).
- Ask before restructuring the architecture or changing the visual direction.
- Run the app and look at it (mobile width too) after UI changes.

## Backlog

- Custom SVG running-figure icon in lucide's stroke style for the Running card.
- Regional CSV hardening: test with real German and French exports; adjust header aliases and type canonicalization in `lib/activity-columns.ts`.
- Arrow-key navigation within the story-mode dot rail (global arrows already move scenes).
- README screenshots in `.github/assets/` use generated demo data; regenerate them if the layout changes.
