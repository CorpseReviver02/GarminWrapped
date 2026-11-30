// components/YearStrip.tsx — The year as a timing strip: one tick per calendar day,
// tick height by time moving that day, coloured by that day's main sport. A bracket
// under the ticks marks the best streak.

import type { SportKey } from '../lib/trends';
import { SPORTS } from './sports';

type YearStripProps = {
  daily: number[];                                  // seconds per day, index 0 = Jan 1
  dailySport: (SportKey | null)[];                  // main sport per day
  streak: { start: number; end: number } | null;    // inclusive day indices
};

const MONTH_STARTS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export default function YearStrip({ daily, dailySport, streak }: YearStripProps) {
  const n = daily.length;
  // Cap at the 95th percentile so one 9-hour day doesn't flatten every other tick.
  const sorted = daily.filter((s) => s > 0).sort((a, b) => a - b);
  const cap = Math.max(1, sorted[Math.floor(sorted.length * 0.95)] ?? 1);
  const leap = n === 366 ? 1 : 0;
  const monthStart = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334].map((d, i) => (i >= 2 ? d + leap : d));
  const active = sorted.length;

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${n * 3} 48`}
        preserveAspectRatio="none"
        className="block w-full h-14 sm:h-16"
        role="img"
        aria-label={`${active} active days out of ${n}${streak ? `, best streak ${streak.end - streak.start + 1} days` : ''}`}
      >
        {daily.map((s, i) => {
          if (s <= 0) return <rect key={i} x={i * 3} y={38} width={2} height={2} fill="rgb(255 255 255 / 0.14)" />;
          const h = 6 + Math.min(1, s / cap) * 34;
          const sport = dailySport[i];
          return <rect key={i} x={i * 3} y={40 - h} width={2} height={h} className={sport ? SPORTS[sport].fill : 'fill-ink-3'} />;
        })}
        {streak && <rect x={streak.start * 3} y={44} width={(streak.end - streak.start) * 3 + 2} height={3} className="fill-ink" />}
      </svg>
      <div className="relative mt-2 h-4 text-[11px] text-ink-3" aria-hidden>
        {monthStart.map((d, i) => (
          <span key={i} className="absolute" style={{ left: `${(d / n) * 100}%` }}>{MONTH_STARTS[i]}</span>
        ))}
      </div>
    </figure>
  );
}
