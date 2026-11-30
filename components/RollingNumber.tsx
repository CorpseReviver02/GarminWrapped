// components/RollingNumber.tsx — Per-digit roll: when the value changes, only the
// characters that differ (compared from the right) remount and play a short roll,
// upward when the number grew, downward when it shrank. Screen readers get the plain text.

import { useState } from 'react';

type Roll = { fromText: string; dir: 'roll-up' | 'roll-down'; id: number };

export default function RollingNumber({ text, value }: { text: string; value: number }) {
  const [last, setLast] = useState({ text, value });
  const [roll, setRoll] = useState<Roll | null>(null);

  // React's "adjust state while rendering" pattern: compare with the previous props.
  if (value !== last.value || text !== last.text) {
    setRoll(value === last.value ? null : { fromText: last.text, dir: value > last.value ? 'roll-up' : 'roll-down', id: (roll?.id ?? 0) + 1 });
    setLast({ text, value });
  }

  const chars = text.split('');
  const oldChars = roll ? roll.fromText.split('') : [];
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {chars.map((c, i) => {
          const fromRight = chars.length - 1 - i;
          const changed = roll != null && oldChars[oldChars.length - 1 - fromRight] !== c;
          return (
            <span key={changed ? `${fromRight}-${c}-${roll.id}` : `${fromRight}-${c}`} className={`inline-block ${changed ? roll.dir : ''}`}>
              {c === ' ' ? ' ' : c}
            </span>
          );
        })}
      </span>
    </>
  );
}
