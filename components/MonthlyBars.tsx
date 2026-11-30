// components/MonthlyBars.tsx — Monthly bar chart in plain HTML (no chart dependency).
// Fixed height so it never balloons on wide screens; bars scale on transform so a
// sport switch resizes them in place. Screenshots cleanly via html-to-image.

type MonthlyBarsProps = {
  values: number[];   // 12 monthly values (Jan..Dec)
  unitLabel: string;  // e.g. 'mi' / 'km' / 'm', shown on the peak bar
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const H = 176; // px of bar travel

export default function MonthlyBars({ values, unitLabel }: MonthlyBarsProps) {
  const data = Array.from({ length: 12 }, (_, i) => values[i] ?? 0);
  const max = Math.max(1, ...data);
  const peakIdx = data.reduce((best, v, i) => (v > (data[best] ?? 0) ? i : best), 0);
  const summary = data.map((v, i) => `${MONTHS[i]} ${Math.round(v).toLocaleString()}`).join(', ');

  return (
    <div role="img" aria-label={`By month, ${unitLabel}: ${summary}`} className="grid grid-cols-12 gap-1 sm:gap-2">
      {data.map((v, i) => {
        const frac = v / max;
        const isPeak = i === peakIdx && v > 0;
        return (
          <div key={i} className="flex flex-col items-center gap-2">
            <div className="relative w-full" style={{ height: H + 20 }}>
              {v > 0 && (
                <span
                  className={`absolute inset-x-0 bottom-0 text-center text-[11px] sm:text-xs leading-4 transition-transform duration-300 ease-[var(--ease-in-out)] motion-reduce:transition-none ${
                    isPeak ? 'text-accent font-semibold' : 'text-ink-3'
                  }`}
                  style={{ transform: `translateY(${-Math.max(frac * H, 2) - 4}px)` }}
                >
                  {Math.round(v).toLocaleString()}
                  {isPeak && <span className="hidden sm:inline"> {unitLabel}</span>}
                </span>
              )}
              <div
                className={`absolute bottom-0 left-1/2 w-3/5 -translate-x-1/2 rounded-[3px] origin-bottom transition-transform duration-300 ease-[var(--ease-in-out)] motion-reduce:transition-none ${
                  isPeak ? 'bg-accent' : 'bg-white/[0.14]'
                }`}
                style={{ height: H, transform: `scaleY(${v > 0 ? Math.max(frac, 2 / H) : 0})` }}
              />
            </div>
            <span className={`text-[11px] sm:text-xs ${isPeak ? 'text-ink' : 'text-ink-3'}`}>
              <span className="sm:hidden">{MONTHS[i]![0]}</span>
              <span className="hidden sm:inline">{MONTHS[i]}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
