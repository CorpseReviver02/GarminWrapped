// components/MonthlyBars.tsx — Monthly bar chart in plain HTML (no chart dependency).
// Bars stack by sport (one series = one colour). Fixed height so it never balloons on wide
// screens; each bar scales on transform so a sport switch resizes it in place.

import type { SportKey } from '../lib/trends';
import { SPORTS } from './sports';

type MonthlyBarsProps = {
  series: Array<{ key: SportKey; values: number[] }>; // 12 values each (Jan..Dec), stacked bottom-up
  unitLabel: string;  // e.g. 'mi' / 'km' / 'm', shown on the peak bar
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const H = 176; // px of bar travel

export default function MonthlyBars({ series, unitLabel }: MonthlyBarsProps) {
  const totals = Array.from({ length: 12 }, (_, i) => series.reduce((s, x) => s + Math.max(0, x.values[i] ?? 0), 0));
  const max = Math.max(1, ...totals);
  const peakIdx = totals.reduce((best, v, i) => (v > (totals[best] ?? 0) ? i : best), 0);
  const summary = totals.map((v, i) => `${MONTHS[i]} ${Math.round(v).toLocaleString()}`).join(', ');

  return (
    <div role="img" aria-label={`By month, ${unitLabel}: ${summary}`} className="grid grid-cols-12 gap-1 sm:gap-2">
      {totals.map((v, i) => {
        const frac = v / max;
        const isPeak = i === peakIdx && v > 0;
        return (
          <div key={i} className="flex flex-col items-center gap-2">
            <div className="relative w-full" style={{ height: H + 20 }}>
              {v > 0 && (
                <span
                  className={`absolute inset-x-0 bottom-0 text-center text-[11px] sm:text-xs leading-4 transition-transform duration-300 ease-[var(--ease-in-out)] motion-reduce:transition-none ${
                    isPeak ? 'text-ink font-semibold' : 'text-ink-3'
                  }`}
                  style={{ transform: `translateY(${-Math.max(frac * H, 2) - 4}px)` }}
                >
                  {Math.round(v).toLocaleString()}
                  {isPeak && <span className="hidden sm:inline"> {unitLabel}</span>}
                </span>
              )}
              <div
                className="absolute bottom-0 left-1/2 w-3/5 -translate-x-1/2 flex flex-col-reverse gap-px overflow-hidden rounded-[3px] origin-bottom transition-transform duration-300 ease-[var(--ease-in-out)] motion-reduce:transition-none"
                style={{ height: H, transform: `scaleY(${v > 0 ? Math.max(frac, 2 / H) : 0})` }}
              >
                {series.map((s) => {
                  const part = Math.max(0, s.values[i] ?? 0);
                  return part > 0 ? <div key={s.key} className={SPORTS[s.key].bg} style={{ flexGrow: part, flexBasis: 0 }} /> : null;
                })}
              </div>
            </div>
            <span className={`text-[11px] sm:text-xs ${isPeak ? 'text-ink font-medium' : 'text-ink-3'}`}>
              <span className="sm:hidden">{MONTHS[i]![0]}</span>
              <span className="hidden sm:inline">{MONTHS[i]}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
