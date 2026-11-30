// scripts/validate.ts — check lib/ numbers against real Garmin exports in samples/ (gitignored).
// Run: npm run validate   (needs samples/GarminActivities24-25.csv, Sleep25.csv, Steps25.csv)

import { readFileSync, existsSync } from 'node:fs';
import Papa from 'papaparse';
import { buildActivityIndexMap, unitHintFromHeaderDistance, unitHintFromHeaderElev, mapActivityRowsByIndex, canonicalizeActivityType } from '../lib/activity-columns';
import { normalizeDistanceToMiles } from '../lib/normalize';
import { partitionByYear, compareYears } from '../lib/compare';
import { computeMetrics } from '../lib/metrics';
import { computeTrends } from '../lib/trends';
import { detectCsvKind } from '../lib/detect';
import { formatPacePerUnit } from '../lib/format';
import { parseDateWithLocale } from '../lib/parse';

const grid = (path: string): unknown[][] =>
  (Papa.parse<unknown[]>(readFileSync(path, 'utf8'), { header: false, skipEmptyLines: true }).data).filter((r) => r.length > 0);

const ACT = 'samples/GarminActivities24-25.csv';
if (!existsSync(ACT)) {
  console.log(`skip: ${ACT} not found (personal data, not in git)`);
  process.exit(0);
}

let failed = 0;
const check = (label: string, got: string | number, want: string | number) => {
  const ok = got === want;
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${got}${ok ? '' : `  (want ${want})`}`);
};

const raw = grid(ACT);
const header = (raw[0] ?? []).map(String);
const idx = buildActivityIndexMap(header);
const hints = {
  distance: unitHintFromHeaderDistance(header[idx.Distance] ?? ''),
  ascent: unitHintFromHeaderElev(header[idx.TotalAscent] ?? ''),
  elevation: unitHintFromHeaderElev(header[idx.MaxElevation] ?? ''),
};
const rows = mapActivityRowsByIndex(raw);
const byYear = partitionByYear(rows);
check('rows', rows.length, 883);

const expected: Record<number, Record<string, string | number>> = {
  2024: { distance: 1434, sessions: 398, hours: 260, pace: '11:30/mi', calories: 161239, run: '394.1', bike: '900.5', swim: 0, other: 139, high: 6123, streak: 24, sports: 'All/Run/Bike/Other' },
  2025: { distance: 1764, sessions: 485, hours: 436, pace: '10:55/mi', calories: 239214, run: '534.3', bike: '815.7', swim: 7015, other: 410, high: 9591, streak: 16, sports: 'All/Run/Bike/Swim/Other' },
};

for (const year of [2024, 2025]) {
  const want = expected[year]!;
  const yr = byYear.get(year) ?? [];
  const m = computeMetrics(yr, 'imperial', hints);
  const t = computeTrends(yr, 'imperial', hints);
  const sum = (k: 'runMi' | 'bikeMi' | 'swimMeters' | 'otherMi') => t.monthly.reduce((s, p) => s + p[k], 0);
  const sports = ['All', sum('runMi') > 0 && 'Run', sum('bikeMi') > 0 && 'Bike', sum('swimMeters') > 0 && 'Swim', sum('otherMi') > 0 && 'Other'].filter(Boolean).join('/');

  check(`${year} distance mi`, Math.round(m.totalDistanceMi), want.distance!);
  check(`${year} sessions`, m.sessions, want.sessions!);
  check(`${year} hours`, Math.round(m.totalActivitySeconds / 3600), want.hours!);
  check(`${year} run pace`, formatPacePerUnit(m.runSeconds ?? 0, m.runDistanceMi ?? 0, 'imperial'), want.pace!);
  check(`${year} calories`, m.totalCalories ?? 0, want.calories!);
  check(`${year} running mi`, (m.runDistanceMi ?? 0).toFixed(1), want.run!);
  check(`${year} cycling mi`, (m.bikeDistanceMi ?? 0).toFixed(1), want.bike!);
  check(`${year} swim m`, Math.round(m.swimMeters ?? 0), want.swim!);
  check(`${year} other mi (chart)`, Math.round(sum('otherMi')), want.other!);
  check(`${year} highest point ft`, Math.round(m.maxElevation ?? 0), want.high!);
  check(`${year} best streak`, m.longestStreak?.lengthDays ?? 0, want.streak!);
  check(`${year} sport toggle`, sports, want.sports!);
  check(`${year} strip streak = metrics streak`, t.bestStreak ? t.bestStreak.end - t.bestStreak.start + 1 : 0, want.streak!);
  check(`${year} strip active days = distinct dates`, t.daily.filter((s) => s > 0).length, new Set(yr.map((r) => parseDateWithLocale(r['Date'])?.toDateString())).size);
  check(`${year} every active day has a sport`, t.dailySport.filter((k) => k != null).length, t.daily.filter((s) => s > 0).length);
}

const cmp = compareYears(rows, 'imperial', hints, 2025);
check('compare 2025 prior year', cmp?.priorYear ?? 0, 2024);

check('detect activities', detectCsvKind(raw), 'activities');
if (existsSync('samples/Sleep25.csv')) check('detect sleep', detectCsvKind(grid('samples/Sleep25.csv')), 'sleep');
if (existsSync('samples/Steps25.csv')) check('detect steps', detectCsvKind(grid('samples/Steps25.csv')), 'steps');
check('OCR is a run', canonicalizeActivityType('Obstacle Course Racing'), 'Running');
check('SkiErg label', canonicalizeActivityType('Indoor Cross Country Skiing'), 'SkiErg');
check('SkiErg metres', normalizeDistanceToMiles('1,257', 'Indoor Cross Country Skiing', null, 'imperial').toFixed(2), '0.78');
for (const [f, kind] of [['Activities2026YTD', 'activities'], ['Sleep2026YTD', 'sleep'], ['Steps2026YTD', 'steps']] as const) {
  if (existsSync(`samples/${f}.csv`)) check(`detect ${f}`, detectCsvKind(grid(`samples/${f}.csv`)), kind);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
