<p align="center">
  <a href="https://garmin-wrapped.vercel.app">
    <img alt="Fitness Wrapped: a year of Garmin activities as one big number, a distance split by sport, and a 365-day strip coloured by sport" src=".github/assets/dashboard.jpg" width="760">
  </a>
</p>

# Fitness Wrapped

[![Live](https://img.shields.io/badge/live-garmin--wrapped.vercel.app-f5ae39)](https://garmin-wrapped.vercel.app)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-111?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![Runs in your browser](https://img.shields.io/badge/data-never%20leaves%20your%20browser-2f6f4f)](#privacy)

Your Garmin training year as a race result. Drop in your Garmin Connect CSV exports and get one page with the
distance you covered, every day you trained, how you compare with last year, and a full-screen story you can save
scene by scene and post. There's no account and no server: the files are read in your browser tab and nothing is
uploaded.

<p align="center">
<img src=".github/assets/story-distance.jpg" width="32%" alt="Story mode, distance scene: 3,110 mi on a blue field with a route motif">
<img src=".github/assets/story-yoy.jpg" width="32%" alt="Story mode, comparison scene: +13% compared with 2024, on a green field">
<img src=".github/assets/story-receipt.jpg" width="32%" alt="Story mode, the receipt: That's a wrap, with six picked stats">
</p>

<sub>Screenshots use generated sample data, not a real person's year.</sub>

## Use

1. Open **[garmin-wrapped.vercel.app](https://garmin-wrapped.vercel.app)** on a computer.
2. Export your data from Garmin Connect (below) and add each file to its slot.
3. Press **Play your year** for the story, or **Save image** for the whole page.

| Export | Where | Needed? |
| --- | --- | --- |
| Activities | [Garmin Connect, Activities](https://connect.garmin.com/modern/activities): scroll down to the oldest activity you want, then **Export CSV** | Yes |
| Steps | [Steps report](https://connect.garmin.com/modern/report/29/wellness/last_year): choose **1 Year**, then **Export** | Optional |
| Sleep | [Sleep](https://connect.garmin.com/modern/sleep): choose **1 Year**, then the ⋯ menu, **Export CSV** | Optional |

Scroll back further before exporting Activities and you get more years in one file. Two or more years turn on the
year switch and the year-over-year numbers.

## What's on the page

<p align="center">
<img src=".github/assets/chart.jpg" width="760" alt="Distance by month, each bar split into run, bike, swim and other">
</p>

Each sport keeps one colour everywhere: run is coral, bike is gold, swim is sky blue, and everything else is mint.

| Section | What it shows |
| --- | --- |
| The big number | Distance for the year, its share of a lap around Earth, the change against the year before, and a bar splitting it by sport |
| Every day of the year | A 365-tick strip, one tick per day, taller for longer sessions and coloured by that day's main sport, with your best streak underlined |
| By month | Distance per month, stacked by sport, or just Run, Bike, Swim or Other, plus pace, longest-run and busiest-month notes |
| By sport | Sessions, distance, time and pace or speed for each sport, with the longest of each |
| Big days and details | Longest activity, biggest calorie burn, highest point, heart rate, busiest weekday |
| Steps and sleep | Totals, averages and best and worst weeks, when you add those files |
| Story mode | One stat per scene on its own colour field; keyboard, swipe or scroll; **Save image** exports the scene at 2× |
| Recap card | The story's last scene. Pick up to 9 stats; the choice is remembered in this browser |

<details>
<summary>How years are picked and compared</summary>

<br>

- The page opens on the newest year in your file, unless that year is still in progress and you have an earlier
  one: then it opens on the last full year. The year switch changes everything on the page, story included.
- Comparisons are against the nearest earlier year that has data, so a gap year doesn't break them.
- Steps and Sleep exports are one-year weekly reports, so they cover the last twelve months rather than the year
  you picked.
- Streaks count calendar days in your own timezone.

</details>

## Privacy

Fitness Wrapped is a static page. CSVs are parsed in the browser with [Papa Parse](https://www.papaparse.com/); there
is no backend, account or database, and refreshing the page clears your data. The only thing kept between visits is
which stats you picked for the recap card, in this browser's local storage. Vercel Analytics counts page views.

## Develop

Needs Node 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

| Command | Does |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, zero warnings allowed |
| `npm run build` | Lint, then a production build |
| `npm run validate` | Checks `lib/` numbers against real exports in `samples/` (gitignored, so it skips without them) |

`app/page.tsx` is the dashboard, `components/StoryMode.tsx` is story mode, and everything that turns CSV rows into
numbers lives in `lib/` as plain functions. [CLAUDE.md](CLAUDE.md) has the full map, the data rules and the design
rules.

## Limits

- Activity types are recognised in English and in common French, German, Spanish and Dutch labels. Anything else
  still counts, under its own name or as Other.
- Swim, rowing and SkiErg distances are read as metres. Garmin calls a SkiErg session "Indoor Cross Country Skiing".
- Export from a desktop browser: Garmin's export buttons are hard to reach on a phone.

---

Not affiliated with, endorsed by or sponsored by Garmin Ltd. Garmin and Garmin Connect are trademarks of their owner.
© 2025–2026 Jordan Lindsay.
