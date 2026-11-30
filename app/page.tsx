// File: app/page.tsx — Fitness Wrapped: dashboard (the analytical surface) + story mode launcher.

'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as htmlToImage from 'html-to-image';
import { Check, Play, Upload } from 'lucide-react';

import type { UnitSystem, Metrics, SleepMetrics, StepsMetrics, RawRow, Raw2D, CsvRow, UnitHint } from '../lib/types';
import { parseCsvFile, PAPA_ROWS_CONFIG } from '../lib/parse';
import { detectCsvKind } from '../lib/detect';
import { formatSecondsHuman, formatDurationMinutesToHuman, formatPacePerUnit, formatSwimPacePer100m } from '../lib/format';
import { getLongestTypeLabel, getHighestEffortLabel } from '../lib/copy';
import { buildActivityIndexMap, unitHintFromHeaderDistance, unitHintFromHeaderElev, mapActivityRowsByIndex, canonicalizeActivityType } from '../lib/activity-columns';
import { computeMetrics } from '../lib/metrics';
import { mapSleepRowsByIndex, computeSleepMetrics, mapStepsRowsByIndex, computeStepsMetrics } from '../lib/wellness';
import { MARATHON_MI, EVEREST_FT, FEET_PER_STEP } from '../lib/constants';
import { compareYears, partitionByYear, yearsPresent } from '../lib/compare';
import type { YearComparison, MetricDelta } from '../lib/compare';
import { computeTrends } from '../lib/trends';
import type { TrendMetrics, SportKey } from '../lib/trends';
import { SPORTS, sportOfType } from '../components/sports';
import MonthlyBars from '../components/MonthlyBars';
import YearStrip from '../components/YearStrip';
import RollingNumber from '../components/RollingNumber';
import StoryMode from '../components/StoryMode';
import type { StoryScene, MotifKey, StoryStat } from '../components/StoryMode';

/** Default recap year: the newest year present, unless that's the in-progress
 *  current calendar year (before December), in which case use the latest complete year. */
function pickDefaultFocusYear(years: number[]): number | null {
  if (!years.length) return null;
  const sorted = [...years].sort((a, b) => a - b);
  const latest = sorted[sorted.length - 1]!;
  const now = new Date();
  if (latest === now.getFullYear() && now.getMonth() < 11 && sorted.length >= 2) {
    return sorted[sorted.length - 2]!;
  }
  return latest;
}

/** "+23% vs 2024", coloured only when it's an improvement. */
function Delta({ delta, priorYear, lowerIsBetter = false, text }: { delta: MetricDelta; priorYear: number; lowerIsBetter?: boolean; text?: string }) {
  const improved = lowerIsBetter ? delta.abs < 0 : delta.abs > 0;
  const label = text ?? (delta.pct == null ? 'new' : `${delta.pct >= 0 ? '+' : '−'}${Math.abs(Math.round(delta.pct))}%`);
  return (
    <span className="text-sm text-ink-3">
      <span className={improved ? 'text-good' : 'text-ink-2'}>{label}</span> vs {priorYear}
    </span>
  );
}

const RECAP_STORAGE_KEY = 'fw_recap_stat_ids_v1';
const DEFAULT_RECAP_IDS = ['distance', 'time', 'sessions', 'calories', 'maxHr', 'elevation', 'steps', 'sleep'];
const MONTH_LABELS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
type Sport = 'all' | 'run' | 'bike' | 'swim' | 'other';

const BTN = 'press inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg text-sm font-medium whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-2 focus-visible:ring-offset-2 focus-visible:ring-offset-page disabled:opacity-50 disabled:cursor-not-allowed';
const BTN_PRIMARY = `${BTN} bg-ink text-page hover:bg-ink-2`;
const BTN_SECONDARY = `${BTN} bg-raised text-ink border border-line hover:bg-[oklch(0.32_0.045_262)]`;
const SEG = 'inline-flex items-center rounded-lg bg-card border border-line p-1';
const SEG_ITEM = 'h-8 px-3 rounded-md text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-2';
const SEG_ON = 'bg-ink text-page';
const SEG_OFF = 'text-ink-3 hover:text-ink';

export default function Home() {
  const [unitSystem, setUnitSystem] = useState<UnitSystem | null>(null);
  const [activityRows, setActivityRows] = useState<CsvRow[] | null>(null);
  const [activityUnitHints, setActivityUnitHints] = useState<{ distance: UnitHint; ascent: UnitHint; elevation: UnitHint } | null>(null);
  const [activityFile, setActivityFile] = useState<string | null>(null);
  const [focusYear, setFocusYear] = useState<number | null>(null);
  const [trendSport, setTrendSport] = useState<Sport>('all');
  const [storyOpen, setStoryOpen] = useState(false);
  const [showRecapCustomize, setShowRecapCustomize] = useState(false);
  const [recapStatIds, setRecapStatIds] = useState<string[]>(DEFAULT_RECAP_IDS);
  const [recapHydrated, setRecapHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sleepMetrics, setSleepMetrics] = useState<SleepMetrics | null>(null);
  const [sleepError, setSleepError] = useState<string | null>(null);
  const [stepsMetrics, setStepsMetrics] = useState<StepsMetrics | null>(null);
  const [stepsError, setStepsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const pageRef = useRef<HTMLDivElement | null>(null);

  // Default units from the browser locale (client only, so SSR markup stays stable). Still changeable.
  useEffect(() => {
    const lang = navigator.language || '';
    setUnitSystem((u) => u ?? (/^(en-US|en-LR|my)/i.test(lang) ? 'imperial' : 'metric'));
  }, []);

  /* -------- Activities (headerless + indices) -------- */
  const handleActivitiesFile = async (file: File) => {
    try {
      if (!unitSystem) throw new Error('Select units before uploading.');

      const results = await parseCsvFile<RawRow>(file, PAPA_ROWS_CONFIG);
      const raw2D = (results.data as Raw2D).filter(r => Array.isArray(r) && r.length > 0);
      if (!raw2D.length) throw new Error('No activity rows found.');

      const kind = detectCsvKind(raw2D);
      if (kind === 'sleep' || kind === 'steps') {
        setActivityRows(null);
        setActivityUnitHints(null);
        setActivityFile(null);
        setFocusYear(null);
        setError(
          kind === 'sleep'
            ? 'That’s your Sleep export. Add it in the Sleep slot.'
            : 'That’s your Steps export. Add it in the Steps slot.',
        );
        return;
      }

      const header = raw2D[0] as unknown[] as string[];
      const idx = buildActivityIndexMap(header);
      const unitHints = {
        distance:  unitHintFromHeaderDistance(header[idx.Distance] ?? ''),
        ascent:    unitHintFromHeaderElev(header[idx.TotalAscent] ?? ''),
        elevation: unitHintFromHeaderElev(header[idx.MaxElevation] ?? ''),
      };

      const rows = mapActivityRowsByIndex(raw2D);
      const years = yearsPresent(rows);
      if (!years.length) throw new Error('No dated activities found.');

      setActivityRows(rows);
      setActivityUnitHints(unitHints);
      setActivityFile(file.name);
      setFocusYear(pickDefaultFocusYear(years));
      setError(null);
    } catch (e) {
      console.error(e);
      setActivityRows(null);
      setActivityUnitHints(null);
      setActivityFile(null);
      setFocusYear(null);
      setError('Couldn’t read that file as a Garmin Activities CSV.');
    }
  };

  /* -------- Sleep (headerless + heuristics) -------- */
  const handleSleepFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setSleepError(null);
    try {
      const results = await parseCsvFile<RawRow>(file, PAPA_ROWS_CONFIG);
      const raw2D = (results.data as Raw2D).filter(r => r && r.length > 0);
      if (!raw2D.length) throw new Error('No sleep rows found.');

      const kind = detectCsvKind(raw2D);
      if (kind === 'activities' || kind === 'steps') {
        setSleepMetrics(null);
        setSleepError(
          kind === 'activities'
            ? 'That’s your Activities export. Add it in the Activities slot.'
            : 'That’s your Steps export. Add it in the Steps slot.',
        );
        return;
      }
      setSleepMetrics(computeSleepMetrics(mapSleepRowsByIndex(raw2D)));
    } catch (e) {
      console.error(e);
      setSleepMetrics(null);
      setSleepError('Couldn’t read that file as a Garmin Sleep CSV.');
    }
  };

  /* -------- Steps (headerless + heuristics) -------- */
  const handleStepsFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setStepsError(null);
    try {
      const results = await parseCsvFile<RawRow>(file, PAPA_ROWS_CONFIG);
      const raw2D = (results.data as Raw2D).filter(r => r && r.length > 0);
      if (!raw2D.length) throw new Error('No steps rows found.');

      const kind = detectCsvKind(raw2D);
      if (kind === 'activities' || kind === 'sleep') {
        setStepsMetrics(null);
        setStepsError(
          kind === 'activities'
            ? 'That’s your Activities export. Add it in the Activities slot.'
            : 'That’s your Sleep export. Add it in the Sleep slot.',
        );
        return;
      }
      setStepsMetrics(computeStepsMetrics(mapStepsRowsByIndex(raw2D)));
    } catch (e) {
      console.error(e);
      setStepsMetrics(null);
      setStepsError('Couldn’t read that file as a Garmin Steps CSV.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (!unitSystem) {
      setError('Pick Imperial or Metric first.');
      e.currentTarget.value = '';
      return;
    }
    setError(null);
    await handleActivitiesFile(file);
  };

  const handleDownloadImage = async () => {
    if (!pageRef.current || saving) return;
    const node = pageRef.current;
    setSaving(true);
    try {
      const dataUrl = await htmlToImage.toPng(node, {
        cacheBust: true, width: node.scrollWidth, height: node.scrollHeight,
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        filter: (el) => !(el instanceof HTMLElement && el.dataset.noCapture === 'true'),
      });
      const link = document.createElement('a');
      link.href = dataUrl; link.download = `FitnessWrapped_${focusYear ?? 'year'}.png`;
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
    } catch (err) {
      console.error('Failed to generate image', err);
      setError('Couldn’t save the image. Try again, or take a screenshot.');
    } finally {
      setSaving(false);
    }
  };

  /* -------- Derived focus-year data -------- */
  const availableYears = useMemo(() => (activityRows ? yearsPresent(activityRows) : []), [activityRows]);

  const m = useMemo<Metrics | null>(() => {
    if (!activityRows || !activityUnitHints || !unitSystem || focusYear == null) return null;
    return computeMetrics(partitionByYear(activityRows).get(focusYear) ?? [], unitSystem, activityUnitHints);
  }, [activityRows, activityUnitHints, unitSystem, focusYear]);

  const comparison = useMemo<YearComparison | null>(() => {
    if (!activityRows || !activityUnitHints || !unitSystem || focusYear == null) return null;
    return compareYears(activityRows, unitSystem, activityUnitHints, focusYear);
  }, [activityRows, activityUnitHints, unitSystem, focusYear]);

  const trends = useMemo<TrendMetrics | null>(() => {
    if (!activityRows || !activityUnitHints || !unitSystem || focusYear == null) return null;
    return computeTrends(partitionByYear(activityRows).get(focusYear) ?? [], unitSystem, activityUnitHints);
  }, [activityRows, activityUnitHints, unitSystem, focusYear]);

  // Reset the chart's sport filter when switching years.
  useEffect(() => { setTrendSport('all'); }, [focusYear]);

  // Load the saved recap selection once on mount (client only), then persist changes.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECAP_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) setRecapStatIds(parsed as string[]);
      }
    } catch { /* ignore unavailable/blocked storage */ }
    setRecapHydrated(true);
  }, []);

  useEffect(() => {
    if (!recapHydrated) return; // don't overwrite storage before the initial load
    try { localStorage.setItem(RECAP_STORAGE_KEY, JSON.stringify(recapStatIds)); } catch { /* ignore */ }
  }, [recapHydrated, recapStatIds]);

  /* -------- Formatting: one number format, one duration format -------- */
  const isMetric = unitSystem === 'metric';
  const distUnit = isMetric ? 'km' : 'mi';
  const elevUnit = isMetric ? 'm' : 'ft';
  const toDist = (mi: number) => (isMetric ? mi * 1.60934 : mi);
  const toElev = (ft: number) => (isMetric ? ft * 0.3048 : ft);
  const num = (n: number, digits = 0) => n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const dist = (mi: number, digits = 0) => `${num(toDist(mi), digits)} ${distUnit}`;
  const elev = (ft: number) => `${num(toElev(ft))} ${elevUnit}`;
  const hours = (sec: number) => `${num(Math.round(sec / 3600))} h`;
  const paceFromSecPerMi = (secPerMi: number): string => {
    const s = Math.round(isMetric ? secPerMi / 1.60934 : secPerMi);
    return s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}/${distUnit}` : '—';
  };

  const step = stepsMetrics;
  const yr = focusYear ?? new Date().getFullYear();
  const runPaceStr = m && m.runDistanceMi && m.runSeconds ? formatPacePerUnit(m.runSeconds, m.runDistanceMi, unitSystem) : null;
  const totalAscent = m?.totalAscent;

  /* -------- Chart -------- */
  const trendTotals = trends
    ? {
        run: trends.monthly.reduce((s, p) => s + p.runMi, 0),
        bike: trends.monthly.reduce((s, p) => s + p.bikeMi, 0),
        swim: trends.monthly.reduce((s, p) => s + p.swimMeters, 0),
        other: trends.monthly.reduce((s, p) => s + p.otherMi, 0),
      }
    : null;

  const trendSportOptions: Array<{ key: Sport; label: string }> = [
    { key: 'all', label: 'All' },
    ...(trendTotals && trendTotals.run > 0 ? [{ key: 'run' as const, label: 'Run' }] : []),
    ...(trendTotals && trendTotals.bike > 0 ? [{ key: 'bike' as const, label: 'Bike' }] : []),
    ...(trendTotals && trendTotals.swim > 0 ? [{ key: 'swim' as const, label: 'Swim' }] : []),
    ...(trendTotals && trendTotals.other > 0 ? [{ key: 'other' as const, label: 'Other' }] : []),
  ];
  // Fall back to "All" if the selected sport has no data for this year.
  const effectiveTrendSport: Sport = trendSportOptions.some((o) => o.key === trendSport) ? trendSport : 'all';

  // Swim distance in miles is whatever the all-sport total has beyond run, bike and other.
  const swimMiByMonth = trends ? trends.monthly.map((p) => Math.max(0, p.distanceMi - p.runMi - p.bikeMi - p.otherMi)) : [];

  const trendChart = trends
    ? (() => {
        const mo = trends.monthly;
        const one = (key: SportKey, values: number[]) => [{ key, values }];
        switch (effectiveTrendSport) {
          case 'run':   return { series: one('run', mo.map((p) => toDist(p.runMi))),     unit: distUnit, title: 'Running by month' };
          case 'bike':  return { series: one('bike', mo.map((p) => toDist(p.bikeMi))),   unit: distUnit, title: 'Cycling by month' };
          case 'swim':  return { series: one('swim', mo.map((p) => p.swimMeters)),       unit: 'm',      title: 'Swimming by month' };
          case 'other': return { series: one('other', mo.map((p) => toDist(p.otherMi))), unit: distUnit, title: 'Everything else by month' };
          default:      return {
            series: [
              { key: 'run' as const,   values: mo.map((p) => toDist(p.runMi)) },
              { key: 'bike' as const,  values: mo.map((p) => toDist(p.bikeMi)) },
              { key: 'swim' as const,  values: swimMiByMonth.map(toDist) },
              { key: 'other' as const, values: mo.map((p) => toDist(p.otherMi)) },
            ],
            unit: distUnit, title: 'Distance by month',
          };
        }
      })()
    : null;

  /* -------- Distance split by sport (hero bar + legend) -------- */
  const sportSplit = trendTotals
    ? ([
        { key: 'run', mi: trendTotals.run },
        { key: 'bike', mi: trendTotals.bike },
        { key: 'swim', mi: swimMiByMonth.reduce((a, b) => a + b, 0) },
        { key: 'other', mi: trendTotals.other },
      ] as Array<{ key: SportKey; mi: number }>).filter((x) => x.mi > 0.05)
    : [];
  const splitTotal = sportSplit.reduce((a, b) => a + b.mi, 0);

  /* -------- By-sport table: run/bike/swim, then other top types -------- */
  const sportRows = m
    ? [
        m.runSessions ? { name: 'Running', sessions: m.runSessions, distance: dist(m.runDistanceMi ?? 0, 1), time: formatSecondsHuman(m.runSeconds ?? 0), rate: runPaceStr ?? '—', longest: m.runLongest ? `${m.runLongest.title}, ${dist(m.runLongest.distanceMi, 1)}` : null } : null,
        m.bikeSessions ? { name: 'Cycling', sessions: m.bikeSessions, distance: dist(m.bikeDistanceMi ?? 0, 1), time: formatSecondsHuman(m.bikeSeconds ?? 0), rate: m.bikeDistanceMi && m.bikeSeconds ? `${num(toDist(m.bikeDistanceMi / (m.bikeSeconds / 3600)), 1)} ${isMetric ? 'km/h' : 'mph'}` : '—', longest: m.bikeLongest ? `${m.bikeLongest.title}, ${dist(m.bikeLongest.distanceMi, 1)}` : null } : null,
        m.swimSessions ? { name: 'Swimming', sessions: m.swimSessions, distance: `${num(m.swimMeters ?? 0)} m`, time: formatSecondsHuman(m.swimSeconds ?? 0), rate: m.swimSeconds && m.swimMeters ? formatSwimPacePer100m(m.swimSeconds, m.swimMeters) : '—', longest: m.swimLongest ? `${m.swimLongest.title}, ${num(m.swimLongest.distanceM)} m` : null } : null,
        ...(m.topActivityTypes ?? [])
          .filter((t) => t.name !== 'Running' && t.name !== 'Cycling' && t.name !== 'Swimming')
          .map((t) => ({ name: t.name, sessions: t.count, distance: t.totalDistanceMi > 0 ? dist(t.totalDistanceMi, 1) : '—', time: formatSecondsHuman(t.totalSeconds), rate: '—', longest: null })),
      ]
        .filter((r): r is NonNullable<typeof r> => r != null)
        .sort((a, b) => b.sessions - a.sessions)
    : [];

  /* -------- Recap card catalog (story mode's last scene) -------- */
  const recapCatalog: { id: string; label: string; value: string | null }[] = m
    ? [
        { id: 'distance', label: 'Distance', value: dist(m.totalDistanceMi) },
        { id: 'time', label: 'Time', value: hours(m.totalActivitySeconds) },
        { id: 'sessions', label: 'Sessions', value: num(m.sessions) },
        { id: 'calories', label: 'Calories', value: m.totalCalories ? `${num(m.totalCalories)} kcal` : null },
        { id: 'maxHr', label: 'Max HR', value: m.maxHr ? `${Math.round(m.maxHr)} bpm` : null },
        { id: 'avgHr', label: 'Avg HR', value: m.avgHr ? `${Math.round(m.avgHr)} bpm` : null },
        { id: 'elevation', label: 'Highest point', value: m.maxElevation != null ? elev(m.maxElevation) : null },
        { id: 'ascent', label: 'Total climb', value: totalAscent != null ? elev(totalAscent) : null },
        { id: 'steps', label: 'Steps', value: step ? num(step.totalSteps) : null },
        { id: 'sleep', label: 'Sleep score', value: sleepMetrics ? `${sleepMetrics.avgScore.toFixed(0)} avg` : null },
        { id: 'streak', label: 'Best streak', value: m.longestStreak && m.longestStreak.lengthDays > 0 ? `${m.longestStreak.lengthDays} days` : null },
        { id: 'runPace', label: 'Run pace', value: runPaceStr },
        { id: 'activeMonth', label: 'Top month', value: m.mostActiveMonth ? m.mostActiveMonth.name : null },
        { id: 'favorite', label: 'Top sport', value: m.favoriteActivity ? m.favoriteActivity.name : null },
      ]
    : [];

  const recapAvailable = recapCatalog.filter((c) => c.value != null);
  const recapPicked = recapAvailable.filter((c) => recapStatIds.includes(c.id));
  const recapStats: StoryStat[] = (recapPicked.length ? recapPicked : recapAvailable.slice(0, 8))
    .slice(0, 9)
    .map((c) => ({ label: c.label, value: c.value as string }));

  const toggleRecapStat = (id: string) => {
    setRecapStatIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const pickedAvail = prev.filter((p) => recapAvailable.some((a) => a.id === p));
      if (pickedAvail.length >= 9) return prev; // recap holds at most 9
      return [...prev, id];
    });
  };

  /* -------- Story mode scenes (only scenes with content) -------- */
  const storyScenes: StoryScene[] = m
    ? (() => {
        const motifForType = (type: string): MotifKey => {
          const t = type.toLowerCase();
          if (t.includes('cycl') || t.includes('bike')) return 'bike';
          if (t.includes('swim')) return 'swim';
          if (t.includes('row') || t.includes('ski')) return 'rower';
          if (t.includes('strength') || t.includes('weight') || t.includes('hiit')) return 'strength';
          if (t.includes('run')) return 'run';
          if (t.includes('hik') || t.includes('walk')) return 'hike';
          return 'trophy';
        };
        const list: StoryScene[] = [];
        list.push({ key: 'intro', palette: 'dusk', motif: 'flag', eyebrow: `Fitness Wrapped ${yr}`, headline: `${num(m.sessions)} sessions.`, caption: 'Here’s the year they add up to.' });
        list.push({ key: 'distance', palette: 'tide', motif: 'route', eyebrow: 'Distance covered', headline: dist(m.totalDistanceMi), caption: `${m.earthPercent.toFixed(1)}% of the way around Earth.` });
        list.push({ key: 'time', palette: 'ember', motif: 'timer', eyebrow: 'Time moving', headline: `${num(Math.round(m.totalActivitySeconds / 3600))} hours`, caption: `About ${num(m.totalActivitySeconds / 86400, 1)} days, start to finish.` });
        if (comparison) {
          const dp = comparison.deltas.totalDistanceMi.pct;
          list.push({
            key: 'yoy', palette: 'moss', motif: 'trending',
            eyebrow: `Compared with ${comparison.priorYear}`,
            headline: dp == null ? 'A fresh start' : `${dp >= 0 ? '+' : '−'}${Math.abs(Math.round(dp))}%`,
            caption: dp == null ? 'Your first tracked year.' : `${dp >= 0 ? 'More' : 'Less'} distance than ${comparison.priorYear}: ${dist(comparison.prior.totalDistanceMi)} then, ${dist(m.totalDistanceMi)} now.`,
          });
        }
        const rp = trends?.runningPace;
        if (rp && rp.firstHalfSecPerMi != null && rp.secondHalfSecPerMi != null && rp.improvedSecPerMi != null && rp.improvedSecPerMi > 0) {
          list.push({ key: 'pace', palette: 'dusk', motif: 'gauge', eyebrow: 'You got faster', headline: `${paceFromSecPerMi(rp.firstHalfSecPerMi)} → ${paceFromSecPerMi(rp.secondHalfSecPerMi)}`, caption: 'Average running pace, January–June against July–December.' });
        }
        if (m.longestActivity) {
          list.push({ key: 'longest', palette: 'gold', motif: motifForType(m.longestActivity.type), eyebrow: 'Longest activity', headline: m.longestActivity.title, caption: `${formatSecondsHuman(m.longestActivity.durationSeconds)} on ${m.longestActivity.date}`, footnote: getLongestTypeLabel(m.longestActivity) });
        }
        if (m.highestCalorie) {
          list.push({ key: 'calories', palette: 'rose', motif: 'flame', eyebrow: 'Biggest burn', headline: `${num(m.highestCalorie.calories)} kcal`, caption: `${m.highestCalorie.title}, ${m.highestCalorie.date}`, footnote: getHighestEffortLabel(m.highestCalorie) });
        }
        if (m.maxElevation != null) {
          list.push({ key: 'elevation', palette: 'tide', motif: 'mountain', eyebrow: 'Highest point', headline: elev(m.maxElevation), caption: totalAscent != null ? `${elev(totalAscent)} climbed all year, ${(totalAscent / EVEREST_FT).toFixed(1)}× Everest.` : undefined });
        }
        if (step) {
          list.push({ key: 'steps', palette: 'moss', motif: 'footprints', eyebrow: 'Steps', headline: num(step.totalSteps), caption: `${num(Math.round(step.avgStepsPerDay))} a day on average.` });
        }
        if (sleepMetrics) {
          list.push({ key: 'sleep', palette: 'dusk', motif: 'moon', eyebrow: 'Sleep', headline: `${sleepMetrics.avgScore.toFixed(0)} average score`, caption: `${formatDurationMinutesToHuman(sleepMetrics.avgDurationMinutes)} a night across ${sleepMetrics.weeks} weeks.` });
        }
        list.push({
          key: 'summary', kind: 'summary', palette: 'night', motif: 'receipt',
          eyebrow: `${yr}, the receipt`,
          headline: 'That’s a wrap.',
          stats: recapStats,
          footnote: m.favoriteActivity ? `Most logged: ${m.favoriteActivity.name}. See you out there.` : 'See you out there.',
        });
        return list;
      })()
    : [];

  /* -------- Pieces -------- */
  const slots: Array<{ key: string; name: string; need: string; how: React.ReactNode; status: string | null; error: string | null; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }> = [
    {
      key: 'activities', name: 'Activities', need: 'Required',
      how: <>In <a className="underline decoration-ink-3 underline-offset-2 hover:text-ink" href="https://connect.garmin.com/modern/activities" target="_blank" rel="noreferrer">Garmin Connect, Activities</a>, scroll down to the oldest activity you want, then Export CSV. Two or more years in one file adds year-over-year comparisons.</>,
      status: activityFile && activityRows ? `${activityFile}, ${num(activityRows.length)} activities` : null,
      error, onChange: handleFileChange,
    },
    {
      key: 'steps', name: 'Steps', need: 'Optional',
      how: <>Open the <a className="underline decoration-ink-3 underline-offset-2 hover:text-ink" href="https://connect.garmin.com/modern/report/29/wellness/last_year" target="_blank" rel="noreferrer">Steps report</a>, choose 1 Year, then Export.</>,
      status: step ? `${step.weeks} weeks` : null,
      error: stepsError, onChange: handleStepsFileChange,
    },
    {
      key: 'sleep', name: 'Sleep', need: 'Optional',
      how: <>Open <a className="underline decoration-ink-3 underline-offset-2 hover:text-ink" href="https://connect.garmin.com/modern/sleep" target="_blank" rel="noreferrer">Sleep</a>, choose 1 Year, then the ⋯ menu, Export CSV.</>,
      status: sleepMetrics ? `${sleepMetrics.weeks} weeks` : null,
      error: sleepError, onChange: handleSleepFileChange,
    },
  ];

  const unitsControl = (
    <div className={SEG} role="radiogroup" aria-label="Units">
      {(['imperial', 'metric'] as const).map((u) => (
        <button
          key={u} type="button" role="radio" aria-checked={unitSystem === u}
          onClick={() => setUnitSystem(u)}
          className={`${SEG_ITEM} ${unitSystem === u ? SEG_ON : SEG_OFF}`}
        >
          {u === 'imperial' ? 'mi, ft' : 'km, m'}
        </button>
      ))}
    </div>
  );

  const fileSlots = (
    <ol className="divide-y divide-line">
      {slots.map((s) => (
        <li key={s.key} className="grid gap-3 py-5 first:pt-0 last:pb-0 sm:grid-cols-[1fr_auto] sm:items-start">
          <div>
            <p className="text-base font-medium text-ink">
              {s.name} <span className="text-sm font-normal text-ink-3">{s.need}</span>
            </p>
            <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-ink-2 [text-wrap:pretty]">{s.how}</p>
            {s.error && <p role="alert" className="mt-2 text-sm text-bad">{s.error}</p>}
          </div>
          <div className="flex flex-col gap-1.5 sm:items-end">
            <label className={`${s.key === 'activities' && !s.status ? BTN_PRIMARY : BTN_SECONDARY} cursor-pointer focus-within:ring-2 focus-within:ring-ink-2`}>
              {s.status ? <Check className="w-4 h-4" strokeWidth={2} /> : <Upload className="w-4 h-4" strokeWidth={2} />}
              {s.status ? 'Replace' : 'Choose CSV'}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={s.onChange} />
            </label>
            {s.status && <span className="text-xs text-ink-3 max-w-[16rem] truncate sm:text-right">{s.status}</span>}
          </div>
        </li>
      ))}
    </ol>
  );

  const cardCls = 'rounded-2xl bg-card border border-line p-5 sm:p-6';
  const sportDot = (type: string) => <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${SPORTS[sportOfType(canonicalizeActivityType(type))].bg}`} aria-hidden />;
  const h2Cls = 'text-lg font-medium text-ink';

  return (
    <>
      <div ref={pageRef} className="min-h-dvh bg-page text-ink">
        <main className="mx-auto max-w-6xl px-4 sm:px-8 py-6 sm:py-10">
          {/* Header */}
          <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
            <div className="flex items-baseline gap-3">
              <h1 className="text-lg font-semibold tracking-tight">Fitness Wrapped</h1>
              {m?.startDateDisplay && <p className="hidden sm:block text-sm text-ink-3">{m.startDateDisplay} – {m.endDateDisplay}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2" data-no-capture="true">
              {availableYears.length >= 2 && focusYear != null && (
                <div className={SEG} role="radiogroup" aria-label="Year">
                  {availableYears.map((y) => (
                    <button
                      key={y} type="button" role="radio" aria-checked={y === focusYear}
                      onClick={() => setFocusYear(y)}
                      className={`${SEG_ITEM} tabular-nums ${y === focusYear ? SEG_ON : SEG_OFF}`}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              )}
              {unitsControl}
              {m && (
                <>
                  <button type="button" onClick={handleDownloadImage} disabled={saving} className={BTN_SECONDARY}>
                    {saving ? 'Saving…' : 'Save image'}
                  </button>
                  <button type="button" onClick={() => setStoryOpen(true)} className={BTN_PRIMARY}>
                    <Play className="w-4 h-4" strokeWidth={2} fill="currentColor" /> Play your year
                  </button>
                </>
              )}
            </div>
          </header>

          {/* First run: the upload slots are the steps */}
          {!m && (
            <section className="mt-12 sm:mt-20 grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
              <div>
                <h2 className="display text-[clamp(3rem,9vw,6rem)] [text-wrap:balance]">Your training year, on one page.</h2>
                <p className="mt-5 max-w-[42ch] text-lg leading-relaxed text-ink-2">
                  Add your Garmin Connect exports. They’re read in this browser tab and never uploaded anywhere.
                </p>
              </div>
              <div className={cardCls}>{fileSlots}</div>
            </section>
          )}

          {m && (
            <div className="mt-10 sm:mt-14 space-y-12 sm:space-y-16">
              {/* Finish line: the one big number */}
              <section className="grid gap-8 lg:grid-cols-12 lg:gap-10 lg:items-end">
                <div className="lg:col-span-7">
                  <p className="text-base text-ink-2">{isMetric ? 'Kilometres' : 'Miles'} in {yr}</p>
                  <p className="display mt-2 text-[clamp(5rem,20vw,11rem)] text-ink">
                    <RollingNumber text={num(toDist(m.totalDistanceMi))} value={m.totalDistanceMi} />
                  </p>
                  <p className="mt-4 text-base text-ink-2">
                    {m.earthPercent.toFixed(1)}% of the way around Earth
                    {comparison && <>. <Delta delta={comparison.deltas.totalDistanceMi} priorYear={comparison.priorYear} /></>}
                  </p>
                  {splitTotal > 0 && (
                    <div className="mt-6 max-w-xl">
                      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                        {sportSplit.map((x) => (
                          <div key={x.key} className={`${SPORTS[x.key].bg} transition-[flex-grow] duration-300 ease-[var(--ease-in-out)] motion-reduce:transition-none`} style={{ flexGrow: x.mi, flexBasis: 0 }} />
                        ))}
                      </div>
                      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                        {sportSplit.map((x) => (
                          <li key={x.key} className="flex items-center gap-2">
                            <span className={`h-2.5 w-2.5 rounded-full ${SPORTS[x.key].bg}`} aria-hidden />
                            <span className="text-ink">{SPORTS[x.key].label}</span>
                            <span className="text-ink-3">{dist(x.mi)}, {x.mi / splitTotal < 0.005 ? '<1' : Math.round((x.mi / splitTotal) * 100)}%</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                <dl className="lg:col-span-5 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-2">
                  {[
                    { label: 'Time moving', value: hours(m.totalActivitySeconds), raw: m.totalActivitySeconds, delta: comparison && <Delta delta={comparison.deltas.totalActivitySeconds} priorYear={comparison.priorYear} /> },
                    { label: 'Sessions', value: num(m.sessions), raw: m.sessions, delta: comparison && <Delta delta={comparison.deltas.sessions} priorYear={comparison.priorYear} /> },
                    ...(runPaceStr ? [{
                      label: 'Run pace', value: runPaceStr, raw: m.runSeconds ?? 0,
                      delta: comparison && comparison.deltas.runPaceSecPerMi.prior > 0 && comparison.deltas.runPaceSecPerMi.current > 0 ? (() => {
                        const d = comparison.deltas.runPaceSecPerMi;
                        const secs = Math.round(Math.abs(isMetric ? d.abs / 1.60934 : d.abs));
                        return <Delta delta={d} priorYear={comparison.priorYear} lowerIsBetter text={d.abs === 0 ? 'same' : `${secs} s ${d.abs < 0 ? 'faster' : 'slower'}`} />;
                      })() : null,
                    }] : []),
                    { label: 'Calories', value: m.totalCalories ? num(m.totalCalories) : '—', raw: m.totalCalories ?? 0, delta: comparison && comparison.deltas.totalCalories.prior > 0 ? <Delta delta={comparison.deltas.totalCalories} priorYear={comparison.priorYear} /> : null },
                  ].map((f) => (
                    <div key={f.label}>
                      <dt className="text-sm text-ink-3">{f.label}</dt>
                      <dd className="mt-1 text-[1.75rem] leading-8 font-medium tracking-tight"><RollingNumber text={f.value} value={f.raw} /></dd>
                      {f.delta && <dd className="mt-1">{f.delta}</dd>}
                    </div>
                  ))}
                </dl>
              </section>

              {/* Timing strip: every day of the year */}
              {trends && (
                <section>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                    <h2 className={h2Cls}>Every day of {yr}</h2>
                    <p className="text-sm text-ink-2">
                      {trends.daily.filter((s) => s > 0).length} active days
                      {m.longestStreak && m.longestStreak.lengthDays > 1 && (
                        <>. Best streak <span className="text-ink font-semibold">{m.longestStreak.lengthDays} days</span>, {m.longestStreak.start} – {m.longestStreak.end}</>
                      )}
                    </p>
                  </div>
                  <YearStrip daily={trends.daily} dailySport={trends.dailySport} streak={trends.bestStreak} />
                </section>
              )}

              {/* Month chart */}
              {trends && trendChart && (
                <section className={cardCls}>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                    <h2 className={h2Cls}>{trendChart.title} <span className="text-ink-3 font-normal">({trendChart.unit})</span></h2>
                    {trendSportOptions.length > 1 && (
                      <div className={SEG} role="radiogroup" aria-label="Sport">
                        {trendSportOptions.map((o) => (
                          <button
                            key={o.key} type="button" role="radio" aria-checked={o.key === effectiveTrendSport}
                            onClick={() => setTrendSport(o.key)}
                            className={`${SEG_ITEM} ${o.key === effectiveTrendSport ? (o.key === 'all' ? SEG_ON : `${SPORTS[o.key].bg} text-page`) : SEG_OFF}`}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <MonthlyBars series={trendChart.series} unitLabel={trendChart.unit} />
                  <dl className="mt-8 grid gap-6 sm:grid-cols-3">
                    <div>
                      <dt className="text-sm text-ink-3">Run pace, first half to second</dt>
                      <dd className="mt-1 text-lg font-medium">
                        {trends.runningPace.firstHalfSecPerMi != null && trends.runningPace.secondHalfSecPerMi != null
                          ? `${paceFromSecPerMi(trends.runningPace.firstHalfSecPerMi)} → ${paceFromSecPerMi(trends.runningPace.secondHalfSecPerMi)}`
                          : 'Not enough runs'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-ink-3">Longest run</dt>
                      <dd className="mt-1 text-lg font-medium">
                        {trends.longestRun.peakMi > 0
                          ? trends.longestRun.grewBy != null && trends.longestRun.earliestMi != null
                            ? `${num(toDist(trends.longestRun.earliestMi), 1)} → ${dist(trends.longestRun.peakMi, 1)}`
                            : dist(trends.longestRun.peakMi, 1)
                          : 'No runs logged'}
                        {trends.longestRun.peakMonthIdx != null && <span className="text-ink-3 font-normal text-base">, {MONTH_LABELS[trends.longestRun.peakMonthIdx]}</span>}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-sm text-ink-3">Biggest month by distance</dt>
                      <dd className="mt-1 text-lg font-medium">
                        {trends.busiestMonth ? <>{MONTH_LABELS[trends.busiestMonth.monthIdx]} <span className="text-ink-3 font-normal text-base">{dist(trends.busiestMonth.distanceMi)}</span></> : '—'}
                      </dd>
                    </div>
                  </dl>
                </section>
              )}

              {/* By sport */}
              {sportRows.length > 0 && (
                <section>
                  <h2 className={`${h2Cls} mb-4`}>By sport</h2>
                  <div className="overflow-hidden rounded-2xl border border-line">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-card text-ink-3">
                        <tr>
                          <th scope="col" className="px-4 sm:px-5 py-3 font-normal">Sport</th>
                          <th scope="col" className="px-3 py-3 font-normal text-right">Sessions</th>
                          <th scope="col" className="px-3 py-3 font-normal text-right">Distance</th>
                          <th scope="col" className="hidden sm:table-cell px-3 py-3 font-normal text-right">Time</th>
                          <th scope="col" className="hidden md:table-cell px-4 sm:px-5 py-3 font-normal text-right">Pace or speed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {sportRows.map((r) => (
                          <tr key={r.name} className="align-top">
                            <th scope="row" className="px-4 sm:px-5 py-4 font-medium text-ink">
                              <span className="flex items-center gap-2.5"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${SPORTS[sportOfType(r.name)].bg}`} aria-hidden />{r.name}</span>
                              {r.longest && <span className="mt-1 block pl-5 text-xs font-normal text-ink-3 [text-wrap:pretty]">Longest: {r.longest}</span>}
                            </th>
                            <td className="px-3 py-4 text-right">{num(r.sessions)}</td>
                            <td className="px-3 py-4 text-right whitespace-nowrap">{r.distance}</td>
                            <td className="hidden sm:table-cell px-3 py-4 text-right whitespace-nowrap">{r.time}</td>
                            <td className="hidden md:table-cell px-4 sm:px-5 py-4 text-right whitespace-nowrap">{r.rate}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Big days */}
              <section>
                <h2 className={`${h2Cls} mb-4`}>Big days</h2>
                <div className="grid gap-4 md:grid-cols-3">
                  {m.longestActivity && (
                    <article className={cardCls}>
                      <p className="flex items-center gap-2 text-sm text-ink-3">{sportDot(m.longestActivity.type)}Longest activity, {m.longestActivity.date}</p>
                      <p className="mt-3 text-[1.75rem] leading-8 font-medium tracking-tight">{formatSecondsHuman(m.longestActivity.durationSeconds)}</p>
                      <p className="mt-2 text-sm text-ink-2 [text-wrap:pretty]">{m.longestActivity.title}{m.longestActivity.calories ? `, ${num(m.longestActivity.calories)} kcal` : ''}</p>
                    </article>
                  )}
                  {m.highestCalorie && (
                    <article className={cardCls}>
                      <p className="flex items-center gap-2 text-sm text-ink-3">{sportDot(m.highestCalorie.type)}Biggest burn, {m.highestCalorie.date}</p>
                      <p className="mt-3 text-[1.75rem] leading-8 font-medium tracking-tight">{num(m.highestCalorie.calories)} kcal</p>
                      <p className="mt-2 text-sm text-ink-2 [text-wrap:pretty]">{m.highestCalorie.title}{m.highestCalorie.durationSeconds ? `, ${formatSecondsHuman(m.highestCalorie.durationSeconds)}` : ''}</p>
                    </article>
                  )}
                  {m.maxElevation != null && (
                    <article className={cardCls}>
                      <p className="text-sm text-ink-3">Highest point</p>
                      <p className="mt-3 text-[1.75rem] leading-8 font-medium tracking-tight">{elev(m.maxElevation)}</p>
                      {totalAscent != null && (
                        <p className="mt-2 text-sm text-ink-2">{elev(totalAscent)} climbed in total, {(totalAscent / EVEREST_FT).toFixed(1)}× Everest</p>
                      )}
                    </article>
                  )}
                </div>
              </section>

              {/* Details: numbers only */}
              <section>
                <h2 className={`${h2Cls} mb-4`}>The details</h2>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { label: 'Max heart rate', value: m.maxHr ? `${Math.round(m.maxHr)} bpm` : '—' },
                    { label: 'Avg heart rate', value: m.avgHr ? `${Math.round(m.avgHr)} bpm` : '—' },
                    { label: 'Avg session', value: m.avgDurationSeconds != null ? formatSecondsHuman(m.avgDurationSeconds) : '—', sub: m.avgDistanceMi != null ? dist(m.avgDistanceMi, 1) : undefined },
                    { label: 'Most active month', value: m.mostActiveMonth?.name ?? '—', sub: m.mostActiveMonth ? `${num(m.mostActiveMonth.totalHours, 1)} h` : undefined },
                    { label: 'Busiest weekday', value: m.grindDay?.name ?? '—', sub: m.grindDay ? `${m.grindDay.activities} sessions` : undefined },
                    { label: 'Sports logged', value: num(m.activityTypesCount), sub: m.favoriteActivity ? `Mostly ${m.favoriteActivity.name.toLowerCase()}` : undefined },
                  ].map((f) => (
                    <div key={f.label}>
                      <dt className="text-sm text-ink-3">{f.label}</dt>
                      <dd className="mt-1 text-xl font-medium">{f.value}</dd>
                      {f.sub && <dd className="text-sm text-ink-2">{f.sub}</dd>}
                    </div>
                  ))}
                </dl>
              </section>

              {/* Wellness: one-year weekly summaries, not split by focus year */}
              {(step || sleepMetrics) && (
                <section className="grid gap-4 md:grid-cols-2">
                  {step && (
                    <article className={cardCls}>
                      <h2 className={h2Cls}>Steps <span className="text-sm font-normal text-ink-3">{step.weeks} weeks</span></h2>
                      <p className="mt-4 text-[1.75rem] leading-8 font-medium tracking-tight">{num(step.totalSteps)}</p>
                      <p className="mt-1 text-sm text-ink-2">
                        {num(Math.round(step.avgStepsPerDay))} a day, about {num((step.totalSteps * FEET_PER_STEP) / 5280 / MARATHON_MI)} marathons
                      </p>
                      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                        {step.bestWeek && <div><dt className="text-ink-3">Best week</dt><dd className="mt-1 text-ink">{num(step.bestWeek.steps)} <span className="text-ink-3">{step.bestWeek.label}</span></dd></div>}
                        {step.worstWeek && <div><dt className="text-ink-3">Quietest week</dt><dd className="mt-1 text-ink">{num(step.worstWeek.steps)} <span className="text-ink-3">{step.worstWeek.label}</span></dd></div>}
                      </dl>
                    </article>
                  )}
                  {sleepMetrics && (
                    <article className={cardCls}>
                      <h2 className={h2Cls}>Sleep <span className="text-sm font-normal text-ink-3">{sleepMetrics.weeks} weeks</span></h2>
                      <p className="mt-4 text-[1.75rem] leading-8 font-medium tracking-tight">{sleepMetrics.avgScore.toFixed(1)} <span className="text-base font-normal text-ink-2">average score</span></p>
                      <p className="mt-1 text-sm text-ink-2">{formatDurationMinutesToHuman(sleepMetrics.avgDurationMinutes)} a night</p>
                      <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                        {sleepMetrics.bestScoreWeek && <div><dt className="text-ink-3">Best week</dt><dd className="mt-1 text-ink"><span className="text-good">{Math.round(sleepMetrics.bestScoreWeek.score)}</span> {sleepMetrics.bestScoreWeek.label}</dd></div>}
                        {sleepMetrics.worstScoreWeek && <div><dt className="text-ink-3">Worst week</dt><dd className="mt-1 text-ink"><span className="text-bad">{Math.round(sleepMetrics.worstScoreWeek.score)}</span> {sleepMetrics.worstScoreWeek.label}</dd></div>}
                      </dl>
                    </article>
                  )}
                </section>
              )}

              {/* Recap card picker (feeds the story's last scene) */}
              <section data-no-capture="true">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <h2 className={h2Cls}>Your recap card</h2>
                    <p className="mt-1 text-sm text-ink-2">The last scene of Play your year. Pick up to 9 stats.</p>
                  </div>
                  <button
                    type="button" aria-expanded={showRecapCustomize} aria-controls="recap-picker"
                    onClick={() => setShowRecapCustomize((v) => !v)} className={BTN_SECONDARY}
                  >
                    {showRecapCustomize ? 'Done' : 'Choose stats'}
                  </button>
                </div>
                {showRecapCustomize && (
                  <div id="recap-picker" className="mt-4">
                    <div className="flex flex-wrap gap-2">
                      {recapAvailable.map((c) => {
                        const on = recapStatIds.includes(c.id);
                        const atMax = !on && recapPicked.length >= 9;
                        return (
                          <button
                            key={c.id} type="button" aria-pressed={on} disabled={atMax}
                            onClick={() => toggleRecapStat(c.id)}
                            className={`press inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm border focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-2 disabled:opacity-40 disabled:cursor-not-allowed ${
                              on ? 'bg-ink text-page border-ink' : 'bg-card text-ink-2 border-line hover:text-ink'
                            }`}
                          >
                            {on && <Check className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden />}
                            {c.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-3 text-sm text-ink-3">{recapPicked.length} of 9 picked</p>
                  </div>
                )}
              </section>

              {/* Files + how to export, once data is loaded */}
              <section data-no-capture="true">
                <h2 className={`${h2Cls} mb-4`}>Your files</h2>
                <div className={cardCls}>{fileSlots}</div>
              </section>
            </div>
          )}

          <footer className="mt-16 text-sm text-ink-3">
            <p>© 2025–2026 Jordan Lindsay. Not affiliated with Garmin Ltd.</p>
          </footer>
        </main>
      </div>
      {storyOpen && m && <StoryMode scenes={storyScenes} fileBase={`FitnessWrapped_${yr}`} onClose={() => setStoryOpen(false)} />}
    </>
  );
}
